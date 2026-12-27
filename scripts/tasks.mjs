import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const states = ['待领取','准备中','进行中','待验收','阻塞','已验收'];
const check = (ok, msg) => { if (!ok) throw new Error(msg); };
const dash = '—';

export function activeSeconds(runs) {
  const spans = runs.filter(r => r.end).map(r => [Date.parse(r.start), Date.parse(r.end)]);
  let total = 0, last = -Infinity;
  for (const [start,end] of spans.sort((a,b) => a[0]-b[0])) {
    total += Math.max(0, end - Math.max(start,last));
    last = Math.max(last,end);
  }
  return total / 1000;
}

function validateReport(root, evidence) {
  if (evidence === dash) return;
  const name = evidence.match(/^(?:通过|失败):(.+)$/)?.[1];
  check(name && !isAbsolute(name), `证据应使用相对路径：${evidence}`);
  const path = realpathSync(resolve(root,name));
  const rel = relative(root,path);
  check(!isAbsolute(rel) && !rel.startsWith('..') && statSync(path).isFile() && statSync(path).size > 0, `无效证据：${name}`);
}

export function parseLedger(text,root) {
  const tasks = new Map(), runs = [], coverage = new Set();
  let log = false;
  for (const line of text.split(/\r?\n/)) {
    if (line === '## 执行记录') log = true;
    if (!line.startsWith('|') || /^\|(?:-| ID | 任务 )/.test(line)) continue;
    const cells = line.trim().slice(1,-1).split('|').map(s=>s.trim());
    const id = cells[0];
    check(/^DS-\d{2,}$/.test(id) && cells.every(Boolean) && line.trimEnd().endsWith('|'), `无效表格行：${line}`);
    if (!log) {
      const [,status,owner,source,before,deliverable,unit,e2e] = cells;
      check(cells.length === 8 && !tasks.has(id) && states.includes(status), `${id} 状态、列数或唯一性错误`);
      check(/^(?:B|E|B\+E)：/.test(e2e), `${id} 未指定真实 E2E 环境`);
      const qs = source.split(',').map(q=>Number(q.slice(1)));
      check(/^Q\d+(,Q\d+)*$/.test(source) && qs.every(q=>q>=1 && q<=130), `${id} 需求编号错误`);
      qs.forEach(q=>coverage.add(q));
      const deps = before===dash ? [] : before.split(',').map(d=>`DS-${d}`);
      tasks.set(id,{id,status,owner,qs,deps,deliverable,unit,e2e,runs:[]});
    } else {
      const [,actor,start,end,unit,e2e,note] = cells;
      const task = tasks.get(id);
      check(cells.length === 7 && task, `${id} 执行记录无效`);
      for (const t of end===dash ? [start] : [start,end]) {
        check(Number.isFinite(Date.parse(t)) && new Date(t).toISOString().replace('.000Z','Z')===t, `${id} 时间无效：${t}`);
      }
      const prev = task.runs.at(-1);
      check(!prev || (prev.end && prev.end<=start), `${id} 同一工作包执行时间重叠`);
      check(end===dash || end>start, `${id} 结束须晚于开始`);
      for(const file of [unit,e2e]) validateReport(root,file);
      const run={id,actor,start,end:end===dash ? null : end,unit,e2e,note};
      task.runs.push(run); runs.push(run);
    }
  }
  check(coverage.size===130, 'Q1–Q130 需求未覆盖');
  const seen = new Set(), path = new Set();
  function visit(id) {
    if(seen.has(id)) return;
    const t = tasks.get(id);
    check(t && !path.has(id), `${id} 依赖缺失或成环`);
    path.add(id); t.deps.forEach(visit); path.delete(id); seen.add(id);
    const last=t.runs.at(-1);
    if(t.status==='已验收') {
      check(last?.end && [last.unit,last.e2e].every(s=>s.startsWith('通过:')), `${id} 缺少已完成的单元与 E2E 证据`);
      check(t.deps.every(d=>tasks.get(d).status==='已验收'), `${id} 依赖尚未验收`);
    }
    if(['进行中','待验收','阻塞'].includes(t.status)) check(last && last.note!==dash, `${id} 缺执行记录或说明`);
  }
  visit('DS-54');
  check(seen.size===tasks.size,'有任务未汇入 DS-54');
  return {tasks:[...tasks.values()],runs,coverage:coverage.size};
}

export function sync(root) {
  root=realpathSync(root);
  const {tasks,runs,coverage}=parseLedger(readFileSync(resolve(root,'TODO.md'),'utf8'),root);
  const db=new DatabaseSync(resolve(root,'docs/tasks.sqlite'));
  try {
    db.exec(`PRAGMA foreign_keys=ON; BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,status TEXT,owner TEXT,deliverable TEXT,unit_plan TEXT,e2e_plan TEXT,seconds REAL,per_hour REAL);
      CREATE TABLE IF NOT EXISTS requirements(task_id TEXT REFERENCES tasks(id),question INTEGER,PRIMARY KEY(task_id,question));
      CREATE TABLE IF NOT EXISTS dependencies(task_id TEXT REFERENCES tasks(id),requires TEXT REFERENCES tasks(id),PRIMARY KEY(task_id,requires));
      CREATE TABLE IF NOT EXISTS runs(task_id TEXT REFERENCES tasks(id),actor TEXT,start_utc TEXT,end_utc TEXT,unit_evidence TEXT,e2e_evidence TEXT,note TEXT,PRIMARY KEY(task_id,start_utc));
      DELETE FROM runs; DELETE FROM dependencies; DELETE FROM requirements; DELETE FROM tasks;`);
    const put=db.prepare('INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?)');
    for(const t of tasks){
      const seconds=activeSeconds(t.runs);
      put.run(t.id,t.status,t.owner,t.deliverable,t.unit,t.e2e,seconds,t.status==='已验收' && seconds ? 3600/seconds : null);
    }
    const q=db.prepare('INSERT INTO requirements VALUES(?,?)'),d=db.prepare('INSERT INTO dependencies VALUES(?,?)');
    for(const t of tasks){ t.qs.forEach(n=>q.run(t.id,n)); t.deps.forEach(id=>d.run(t.id,id)); }
    const save=db.prepare('INSERT INTO runs VALUES(?,?,?,?,?,?,?)');
    for (const r of runs) save.run(r.id,r.actor,r.start,r.end,r.unit,r.e2e,r.note);
    db.exec('COMMIT');
    const done=tasks.filter(t=>t.status==='已验收'), seconds=activeSeconds(runs);
    const ready=db.prepare(`SELECT id FROM tasks t WHERE t.status IN ('待领取','准备中') AND NOT EXISTS (SELECT 1 FROM dependencies d JOIN tasks p ON p.id=d.requires WHERE d.task_id=t.id AND p.status!='已验收') ORDER BY id`).all();
    return {total:tasks.length,coverage,done:done.length,seconds,rate:seconds ? done.length*3600/seconds : null,
      statuses:Object.fromEntries(states.map(s=>[s,tasks.filter(t=>t.status===s).length])),ready:ready.map(x=>x.id),
      blocked:tasks.filter(t=>t.status==='阻塞').map(t=>[t.id,t.runs.at(-1).note]),tasks};
  } finally { db.close(); }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const s=sync(resolve(dirname(fileURLToPath(import.meta.url)),'..'));
  const rate=v=>v==null?'暂无有效时段':`${v.toFixed(2)} 项/小时`;
  console.log(`已入库 ${s.total} 项，覆盖 ${s.coverage} 个需求编号。`,s.statuses);
  console.log(`已验收 ${s.done}/${s.total}；已结束时段并集 ${s.seconds}s；速度 ${rate(s.rate)}`);
  console.log('无未验收前置的待办：',s.ready.join('、')||'无');
  for(const [id,note] of s.blocked) console.log('阻塞',id,note);
  if(process.argv.includes('--detail')) for(const t of s.tasks){
    const seconds=activeSeconds(t.runs);
    console.log(t.id,t.owner,t.status,`${seconds}s`,t.status==='已验收' ? rate(3600/seconds) : '未验收',t.deliverable);
  }
}

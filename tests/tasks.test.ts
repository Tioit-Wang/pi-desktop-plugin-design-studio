import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const root = realpathSync(process.cwd());
const ledger = readFileSync(join(root, 'TODO.md'), 'utf8');
const modulePath = '../scripts/tasks.mjs';
test('并行工作时段取并集，停工间隔、未完成时段不计入', async () => {
  const {activeSeconds} = await import(modulePath);
  const span = (from: string, to?: string) => ({start:`2026-01-01T${from}:00Z`, end:to && `2026-01-01T${to}:00Z`});
  assert.equal(activeSeconds([]), 0);
  assert.equal(activeSeconds([span('09:30','11:00'),span('09:00','10:00'),span('09:15','09:45'),span('12:00','12:30'),span('13:00')]),9000);
});

test('拒绝漏需求、依赖成环和无证据的验收状态', async () => {
  const {parseLedger} = await import(modulePath);
  const baseline=ledger.split('## 执行记录')[0].replace(/^(\| DS-\d+ \| )[^|]+/gm,'$1待领取 ');
  assert.throws(()=>parseLedger(baseline.replace(/Q121,/g,''),root),/未覆盖/);
  assert.throws(()=>parseLedger(baseline.replace(/(\| DS-01 .*? \| )— \|/,'$154 |'),root),/成环/);
  assert.throws(()=>parseLedger(baseline.replace('| DS-16 | 待领取 |','| DS-16 | 已验收 |'),root),/证据/);
});

test('CLI 端到端：真实进程读取临时台账、二次同步 SQLite，错误更新不污染上次有效数据', t=>{
  const dir=mkdtempSync(join(process.env.PI_SCRATCH_DIR || tmpdir(),'design-ledger-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(join(dir,'docs')); mkdirSync(join(dir,'scripts'));
  copyFileSync(join(root,'scripts/tasks.mjs'),join(dir,'scripts/tasks.mjs'));
  const initial=ledger.split('## 执行记录')[0].replace(/^(\| DS-\d+ \| )[^|]+/gm,'$1待领取 ');
  const save=(s:string)=>writeFileSync(join(dir,'TODO.md'),s);
  const run=()=>execFileSync(process.execPath,['scripts/tasks.mjs','--detail'],{cwd:dir,encoding:'utf8',stdio:'pipe'});
  save(initial); assert.match(run(),/速度 暂无有效时段/);
  for(const kind of ['unit','e2e']) writeFileSync(join(dir,kind+'.txt'),'synthetic CLI test fixture');
  const next=initial.replace('| DS-16 | 待领取 |','| DS-16 | 已验收 |')+'## 执行记录\n| DS-16 | test | 2026-01-01T00:00:00Z | 2026-01-01T00:30:00Z | 通过:unit.txt | 通过:e2e.txt | 临时测试 |\n';
  save(next);assert.match(run(),/速度 2.00 项\/小时/);
  save(next.replace('通过:e2e.txt','失败:e2e.txt')); assert.throws(run);
  const db=new DatabaseSync(join(dir,'docs/tasks.sqlite'),{readOnly:true});
  try {
    assert.equal(db.prepare("SELECT per_hour FROM tasks WHERE id='DS-16'").get()?.per_hour,2);
    assert.equal(db.prepare('SELECT COUNT(DISTINCT question) AS n FROM requirements').get()?.n,130);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM runs').get()?.n,1);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  } finally { db.close(); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBoard, makeFrame, makeProject, type Item } from '../src/model';
import { align, arrange, bounds, box, contains, curve, fit, groupSection, intersects, moveObjects, removeSection, screen, snapRect, visibleObjects, visibleWorld, wheelView, world, zoomAt } from '../src/board/geometry';
import { activeAgents, adoptVariant, connect, dependencies, liveLimit, resident, resize, sampleStats, schedule, warmLimit } from '../src/board/schedule';

const fixture = (n: number) => Array.from({ length:n }, (_, i) => ({ ...makeFrame(`画布${i}`, '<main></main>',390,844,i%15*480,Math.floor(i/15)*920), id:`f${i}` }));
const close = (a: number, b: number) => assert.ok(Math.abs(a-b) < 1e-7, `${a} ≠ ${b}`);
test('DS-12 分区包含辅助对象，折叠和跨区移动保持原相对位置，解散不删源', () => {
  const b = makeBoard(); b.frames = fixture(2);
  const note: Item = { id:'note', kind:'note', text:'A', x:10,y:20,width:120,height:80 };
  b.items.push(note);
  const a: Item = { id:'a', kind:'section', text:'A', ...bounds([b.frames[0]],32) };
  const c: Item = { id:'c', kind:'section', text:'C', ...bounds([b.frames[1]],32) };
  groupSection(b,a); groupSection(b,c);
  assert.equal(b.frames[0].sectionId,'a'); assert.equal(note.targetId,'a');
  a.collapsed = true;
  assert.deepEqual(visibleObjects(b).frames.map(f=>f.id),['f1']);
  assert.ok(!visibleObjects(b).items.includes(note));
  moveObjects(b,['a'],{ x:-100,y:20 });
  assert.equal(b.frames[0].x,-100); assert.equal(note.x,-90); assert.equal(note.y,40);
  a.collapsed = false; moveObjects(b,['f0'],{ x:580,y:0 });
  assert.equal(b.frames[0].sectionId,'c'); removeSection(b,'c');
  assert.ok(b.frames.every(f=>!f.sectionId)); assert.equal(b.frames.length,2);
});
test('DS-12 DS-14 不等高画布避开锁定障碍；对齐、间距与负向框选', () => {
  const b = makeBoard(); b.frames = fixture(30);
  b.frames.forEach((f, i)=>{ f.x = 1; f.y = 1; f.width += 10*i; f.height += i%3*30; });
  b.frames[0].locked = true; arrange(b);
  assert.equal(b.frames[0].x,1); assert.equal(b.frames[0].y,1);
  b.frames.forEach((a,i)=>b.frames.slice(i+1).forEach(c=>assert.equal(intersects(a,c),false)));
  const row = b.frames.slice(1,4); align(row,'bottom'); align(row,'spaceX');
  assert.equal(row[0].y + row[0].height,row[2].y+row[2].height);
  close(row[1].x-row[0].x-row[0].width,row[2].x-row[1].x-row[1].width);
  assert.ok(contains(box({x:50,y:50},{x:-20,y:-20}),{x:0,y:0}));
});
test('DS-13 独立方案采用唯一，关联视口保留绑定，拖动尺寸有界', () => {
  const p = makeProject('方案'), fs = fixture(3); p.boards[0].frames = fs;
  fs[0].variantGroup = fs[1].variantGroup = 'v'; fs[0].adopted = true; fs[2].linkedTo = fs[0].id;
  fs[1].html = '<h1>B</h1>'; adoptVariant(p,fs[1]);
  assert.equal(fs[0].adopted,false); assert.equal(fs[1].adopted,true); assert.equal(fs[2].linkedTo,fs[0].id);
  assert.notEqual(fs[0].html,fs[1].html); assert.deepEqual(resize(fs[0],-5000,1e8),{width:16,height:100000});
});
test('DS-14 XYFlow 适应视口保留标题和底部工具区；连续缩放逆映射不漂移', () => {
  const frames = fixture(2), size = { width:960,height:880 }, v = fit(frames,size);
  assert.ok(v.y >= 59 && v.y+844*v.zoom <= 785);
  const anchor = { x:233.75,y:341.6 }, original = world(v,anchor);
  let next = v;
  for (const z of [.005,.55,2.8,8,.43,.777]) {
    next = zoomAt(next,z,anchor); const p = screen(next,original);
    close(p.x,anchor.x); close(p.y,anchor.y);
  }
  const offset = zoomAt(next,.7,anchor,{x:10,y:11}); close(screen(offset,original).x,10);
  assert.ok(frames.every(f=>intersects(f,visibleWorld(v,size))));
});
test('DS-14 触控板的像素、行、页增量与 6 屏幕像素吸附阈值', () => {
  const v = { x:0,y:0,zoom:2 }, e = { deltaX:0,deltaY:.5,deltaMode:0,shiftKey:false,ctrlKey:false,metaKey:false };
  assert.equal(wheelView(v,v,e,600).y,-.5); assert.equal(wheelView(v,v,{...e,deltaMode:1,shiftKey:true},600).x,-8);
  assert.equal(wheelView(v,v,{...e,deltaMode:2},600).y,-300); assert.ok(wheelView(v,v,{...e,ctrlKey:true},600).zoom < 2);
  const r = fixture(1)[0];
  assert.equal(snapRect(r,[],[{axis:'x',value:2.99}],2,false).delta.x,2.99);
  assert.equal(snapRect(r,[],[{axis:'x',value:3.01}],2,false).delta.x,0);
  assert.equal(snapRect(r,[{...r,x:394}],[],1,false).delta.x,4);
});
test('DS-15 DS-49 固定 10/50/100/300 画布预算、交互保活、滞回及远端回收', () => {
  for (const n of [10,50,100,300]) {
    const fs = fixture(n), all = bounds(fs), last = fs.at(-1)!;
    const levels = schedule(fs,all,.2,last.id,undefined,['f0']);
    assert.equal(levels.get(last.id),'Active'); assert.equal(levels.get('f0'),'Live');
    assert.ok([...levels.values()].filter(resident).length <= 1+liveLimit);
    assert.ok([...levels.values()].includes('Preview'));
    const next = schedule(fs,fs[0],1,'f0',levels,[],[last.id]);
    assert.equal(next.get(last.id),'Warm'); assert.ok([...next.values()].filter(v=>v==='Warm').length<=warmLimit);
    assert.equal(schedule(fs,fs[0],1,'f0',next).get(last.id),'Suspended');
    assert.equal(schedule(fs,fs[0],.15,undefined,levels).get('f0'),'Live');
    assert.equal(schedule(fs,fs[0],.15).get('f0'),'Preview');
  }
});
test('DS-15 DS-49 共享 token 递归依赖变化只使相关画布失效；统计连续帧区间和 P95', () => {
  const p = makeProject('依赖'), f = makeFrame('A','<p style="color:var(--brand)">A</p>');
  p.tokens = { brand:'var(--color)',color:'#123456',unused:'red' };
  const before = dependencies(f,p); p.tokens.unused = 'green'; assert.deepEqual(dependencies(f,p),before);
  p.tokens.color = 'var(--brand)'; assert.notDeepEqual(dependencies(f,p),before);
  assert.deepEqual(sampleStats([]),{count:0,fps:0,p95:0});
  const s = sampleStats([...Array.from({length:20},(_,i)=>i*16),404]);
  assert.equal(s.count,20); assert.equal(s.p95,16); close(s.fps,20000/404);
});
test('DS-30 项目独立、角色并发、乱序去重和过期清理', () => {
  const a = { projectId:'p',agent:'UI',frameId:'f0',action:'改字',time:9500 };
  const result = activeAgents([a,{...a,time:9400},{...a,agent:'UX',frameId:'f1',time:9700},{...a,agent:'old',time:100},{...a,agent:'system',projectId:'other'}],'p',10000);
  assert.deepEqual(result.map(e=>e.agent),['UX','UI']); assert.equal(result[1].time,9500);
});
test('DS-41 元素跨画板拖线，重连保留交互，拒绝断链且不混入说明箭头', () => {
  const p = makeProject('连线'), fs = fixture(3); p.boards[0].frames = [fs[0]]; p.boards.push({...makeBoard(),frames:fs.slice(1)});
  assert.equal(connect(p,'f0','f1','cta','l'),true);
  assert.deepEqual(p.links[0],{ id:'l',from:'f0',to:'f1',elementId:'cta',trigger:'click',action:'navigate',transition:'fade',duration:250 });
  assert.equal(connect(p,'f0','missing',undefined,'l2'),false); assert.equal(connect(p,'f0','f0',undefined,'l3'),false);
  p.links[0].trigger = 'hover'; connect(p,'f0','f2',undefined,'l4','l');
  assert.equal(p.links.length,1); assert.equal(p.links[0].trigger,'hover'); assert.equal(p.links[0].to,'f2');
  assert.equal(p.boards[0].items.length,0); assert.match(curve(fs[0],fs[1]).path,/^M390,422 C/);
});

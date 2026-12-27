import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChange, diffProjects } from '../src/core';
import { undoEntry } from '../src/core/history';
import { makeProject, makeFrame } from '../src/model';
import { planRestore, storageReport } from '../src/workspace/history/restore';

function setup() {
  const source = makeProject('示例');
  const board = source.boards[0];
  board.frames.push(makeFrame('登录', '<p data-ds-id="p">旧</p>'), makeFrame('主页'));
  source.tokens = { primary:'red' };
  const current = applyChange(source, p=>{
    p.boards[0].frames[0].html = '<p data-ds-id="p">新</p>';
    p.boards[0].frames[1].name = '新主页';
    p.tokens.primary = 'blue';
    p.style = 'new';
  });
  const target = { scope:'frame', id:board.frames[0].id, boardId:board.id } as const;
  return {source,current,target};
}

test('DS-09 单画布恢复保留无关编辑，恢复可撤销，检查后新写入拒绝覆盖', ()=>{
  const {source,current,target} = setup();
  const plan = planRestore(current,source,target);
  const next = applyChange(current,plan.apply);
  assert.match(next.boards[0].frames[0].html,/旧/);
  assert.equal(next.boards[0].frames[1].name,'新主页');
  assert.equal(next.tokens.primary,'blue');
  assert.deepEqual(diffProjects(current,undoEntry(next,{before:current,after:next,at:1,label:'恢复'})),[]);
  assert.throws(()=>applyChange(next,plan.apply),/版本已变化/);
});

test('DS-09 关联同步冲突阻断，独立方案分配新身份且不写原稿',()=>{
  const {source,current,target} = setup();
  const frames = current.boards[0].frames;
  frames[1].linkedTo = target.id;
  frames[1].html = frames[0].html;
  assert.throws(()=>planRestore(current,source,target),/关联画布/);
  const next = applyChange(current,planRestore(current,source,{...target,scope:'copy'}).apply);
  assert.deepEqual(next.boards[0].frames.slice(0,2),frames);
  assert.notEqual(next.boards[0].frames[2].id,target.id);
  assert.doesNotMatch(next.boards[0].frames[2].html,/data-ds-id="p"/);
});

test('DS-09 画板、变量、工程范围互不混淆，阻止锁定和悬空连线',()=>{
  const {source,current,target} = setup();
  const board = applyChange(current,planRestore(current,source,{...target,scope:'board',id:target.boardId}).apply);
  assert.equal(board.tokens.primary,'blue');
  assert.equal(board.boards[0].frames[1].name,'主页');
  const token = applyChange(current,planRestore(current,source,{...target,scope:'token',id:'primary'}).apply);
  assert.deepEqual(diffProjects(token,current),['tokens.primary']);
  const full = applyChange(current,planRestore(current,source,{...target,scope:'project'}).apply);
  assert.deepEqual(diffProjects(full,source),[]);
  current.boards[0].frames[0].locked = true;
  assert.throws(()=>planRestore(current,source,target),/锁定/);
  delete current.boards[0].frames[0].locked;
  current.links.push({id:'abc',from:target.id,to:target.id,elementId:'p',action:'navigate',trigger:'click',transition:'fade',duration:1});
  source.boards[0].frames[0].html = '<div>删除按钮</div>';
  assert.throws(()=>planRestore(current,source,target),/连线/);
});

test('DS-48 组件恢复更新引用实例，不更改交付快照',()=>{
  const {source,current,target} = setup();
  const def = {id:'card',library:'本地',name:'卡片',html:'<div>旧组件</div>',version:1};
  source.components.push(def);
  current.components.push({...def,html:'<div>新组件</div>',version:2});
  current.boards[0].frames[0].html = '<div data-ds-id="instance" data-ds-component="card">新组件</div>';
  const plan = planRestore(current,source,{...target,scope:'component',id:def.id});
  const next = applyChange(current,plan.apply);
  assert.match(next.boards[0].frames[0].html,/旧组件/);
  assert.equal(next.components[0].version,3);
  assert.equal(source.components[0].version,1);
  assert.ok(plan.notes.includes('画布 登录'));
});

test('DS-10 DS-48 30 天边界、素材复用、命名及交付保护',()=>{
  const {source,current} = setup();
  source.assets.push({id:'a',kind:'svg',name:'图',data:'中文'});
  const e = {before:source,after:source,label:'记录',at:0};
  const report = storageReport(current,[e,{...e,named:true},{...e,after:current},{...e,at:1}],current,30*86400000);
  assert.equal(report.expired,1);
  assert.equal(report.protectedCount,2);
  assert.deepEqual(report.assets,[{bytes:6,count:6}]);
  assert.ok(report.history > report.project);
});

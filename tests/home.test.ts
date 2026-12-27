import test from 'node:test'
import assert from 'node:assert/strict'
import {blankProject,copyProject,nameError,preferences,selectProjects} from '../src/workspace/home/projects'

test('DS-20 名称验证与首张空白画布',()=>{
  for(const value of ['  ','..','a/b','\\x','CON','aux.txt','a:','x'.repeat(101)]) assert.ok(nameError(value),value)
  assert.equal(nameError(' 海报 1 '),'')
  const p=blankProject(' 海报 1 ')
  assert.equal(p.name,'海报 1')
  assert.equal(p.boards.length,1)
  assert.equal(p.boards[0].frames.length,1)
  const frame=p.boards[0].frames[0]
  assert.deepEqual([frame.width,frame.height],[390,844])
  assert.match(frame.html,/data-ds-id="root"/)
  assert.equal(blankProject('桌面',1440,900).boards[0].frames[0].width,1440)
})

test('DS-20 DS-10 复制项目独立且保留内部引用、避开重名',()=>{
  const p=blankProject('新闻')
  p.revision=21; p.archived=true
  p.flows.push({id:'flow',name:'首页',start:p.boards[0].frames[0].id})
  const copy=copyProject(p,[p,blankProject('新闻 副本')])
  assert.notEqual(copy.id,p.id)
  assert.equal(copy.name,'新闻 副本 2')
  assert.equal(copy.revision,0)
  assert.ok(!copy.archived)
  assert.equal(copy.flows[0].start,copy.boards[0].frames[0].id)
  copy.boards[0].frames[0].html='改动'
  assert.notEqual(copy.boards[0].frames[0].html,p.boards[0].frames[0].html)
})

test('DS-20 DS-10 搜索、最近打开、排序和收藏排除归档，不改源列表',()=>{
  const [a,b,c]=['App 2','App 10','网页'].map(name=>blankProject(name))
  a.updatedAt=1;b.updatedAt=2;c.archived=true
  const projects=[b,c,a]
  const prefs={list:true,recent:[a.id],favorites:[a.id,c.id]}
  assert.deepEqual(selectProjects(projects,'recent','','recent',prefs),[a,b])
  assert.deepEqual(selectProjects(projects,'projects',' APP ','updated',prefs),[b,a])
  assert.deepEqual(selectProjects(projects,'projects','','name',prefs),[a,b])
  assert.deepEqual(selectProjects(projects,'favorites','','updated',prefs),[a])
  assert.deepEqual(selectProjects(projects,'archive','','updated',prefs),[c])
  assert.deepEqual(projects,[b,c,a])
})

test('DS-21 视图记忆对损坏的偏好安全降级',()=>{
  assert.deepEqual(preferences('{'),preferences(null))
  assert.deepEqual(preferences('{"list":true,"favorites":[1,"a"],"recent":false}'),{list:true,favorites:['a'],recent:[]})
})

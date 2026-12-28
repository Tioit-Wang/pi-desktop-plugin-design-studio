import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { createTools, toolDefinitions } from '../plugin/agent';
import { applyChange } from '../src/core';
import { normalizeHtml, patchElement } from '../src/document';
import { makeProject, makeFrame, getFrame, type Activity, type Project, type Selection } from '../src/model';
import expert from '../expert/manifest.json';

const ctx={sessionId:'s',turnId:'turn1'}, board={boardId:'mobile'}, home={...board,frameId:'home'}, cta={...home,elementId:'cta'};
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ioAAAAASUVORK5CYII=';
const patch=(text:string,elementId='cta',frameId='home')=>({action:'patch',frameId,elementId,text});
function setup() {
  const p=makeProject('测试'); p.id='project'; p.boards[0].id='mobile';
  p.boards[0].frames=[{...makeFrame('发现',normalizeHtml('<main><h1 data-ds-id="hero">发现山野</h1><button data-ds-id="cta">探索路线</button></main>')),id:'home'},
    {...makeFrame('详情',normalizeHtml('<p data-ds-id="other">私密详情</p>')),id:'detail'}];
  p.boards[0].items.push({id:'refImage',kind:'image',text:png,x:0,y:0,width:1,height:1});
  const state={p,authorized:true,fail:false,events:[] as Activity[],render:async(request:Record<string,unknown>):Promise<unknown>=>
    ({...request,source:'rerender',dataUrl:png,debug:'PRIVATE'}),wait:async()=>{}};
  const tools=createTools({list:()=>state.authorized?[state.p]:[],selection:()=>({...board,frameId:'detail',projectId:p.id}),
    save:async(next,label,event)=>{
      await state.wait(); if(state.fail) throw Error('C:/SECRET');
      assert.equal(next.revision,state.p.revision+1); assert.ok(label.includes('AI'));
      state.events.push(event); state.p=next;
    },render:req=>state.render(req)});
  const ref=(selection:Selection=cta,role='修改')=>tools.reference(state.p,selection,role,ctx);
  const run=(name:string,args:Record<string,unknown>,context:{sessionId:string;turnId:string;agentId?:string;agentRole?:string;signal?:AbortSignal}=ctx)=>
    tools.execute('design_'+name,args,context) as Promise<Record<string,unknown>>;
  const edit=(ref:string,operations:unknown[],requestId='edit',revision=0,role='ui')=>run('edit',{ref,operations,requestId,revision},role==='main'?ctx:{...ctx,agentId:role+'-instance',agentRole:role});
  const manual=(fn:(draft:Project)=>void)=>{state.p=applyChange(state.p,fn);};
  const html=(id='home')=>getFrame(state.p,id)!.html;
  return {state,tools,ref,run,edit,manual,html};
}

test('DS-27 单个专家、五角色权限及私有技能资源有效',()=>{
  const v=expert.versions['1']; assert.equal(v.subagents.local.length,5);
  const prompt=readFileSync(new URL('../'+v.promptFile,import.meta.url),'utf8');
  assert.match(prompt,/DESIGN.md/); assert.deepEqual(v.roles.main.skills,v.skills);
  for(const role of v.subagents.local) {
    const grants=v.roles[role.name as keyof typeof v.roles]; assert.equal(grants.skills.length,1);
    for(const path of grants.skills) {
      assert.ok(v.skills.includes(path)); const doc=readFileSync(new URL('../'+path,import.meta.url),'utf8');
      assert.match(doc,/^---\s+name: ds-[\w-]+\s+description: .+\s+---/);
    }
    for(const wire of role.builtinTools) {
      const def=toolDefinitions.find(t=>'plugin_pi_design_studio_'+t.name===wire);
      assert.ok(def); if(role.name==='review') assert.equal(def.risk,'low');
    }
  }
  assert.equal(toolDefinitions.find(t=>t.name==='design_undo')?.risk,'high');
});

test('DS-27/29 规范缺省和实时读取；角色权限与只读引用独立检查',async()=>{
  const {tools,ref,run,edit,manual}=setup(); tools.started(ctx);
  const r=ref(); assert.equal((await run('query',{ref:r,action:'design'})).available,false);
  manual(p=>{p.design='品牌蓝';}); assert.equal((await run('query',{ref:r,action:'design'})).text,'品牌蓝');
  for(const role of ['参考','约束','说明','未知']) await assert.rejects(edit(ref(cta,role),[patch('x')]),/授权/);
  for(const agent of ['review','ux','system','component','unknown']) await assert.rejects(edit(r,[patch('x')],'bad',1,agent),/授权/);
  const system=ref(board,'修改规范');
  await run('system',{ref:system,revision:1,requestId:'token',action:'token',key:'primary',value:'#112233'},{...ctx,agentId:'system-instance',agentRole:'system'});
  await assert.rejects(run('system',{ref:system,revision:2,requestId:'replace',action:'token',key:'primary',value:'#112244'}),/新增/);
  await run('system',{ref:system,revision:2,requestId:'docs',action:'append',text:'辅助色'});
  assert.match(String((await run('query',{ref:r,action:'design'})).text),/辅助色/);
  await assert.rejects(edit(ref(cta,'设计系统'),[patch('x')]),/授权/);
  await assert.rejects(run('system',{ref:system,revision:3,requestId:'blocked',action:'append',text:'冲突规范'}),/授权/);
});

test('DS-28/30 批建、最小编辑、改版保留原稿，重试幂等且活动可定位',async()=>{
  const {tools,ref,run,edit,state,html}=setup(); tools.started(ctx);
  const r=ref(board), original=html();
  const batch={ref:r,revision:0,requestId:'add',frames:[{name:'A',html:'<main>壹</main>'},{name:'B'}]};
  const [a,b]=await Promise.all([run('frames',batch),run('frames',batch)]);
  assert.deepEqual(a,b); assert.equal(state.events.length,1); assert.equal(state.p.boards[0].frames.length,4);
  await assert.rejects(run('frames',{...batch,frames:[{name:'C'}]}),/requestId/);
  const copy=await run('redesign',{ref:r,revision:1,requestId:'copy',frameId:'home',name:'改版',html:'<h2>新稿</h2>'});
  assert.equal(html(),original); assert.match(html(String(copy.frameId)),/新稿/);
  await edit(r,[{...patch('查看'),style:{color:'red'},attrs:{'aria-label':'详情'}}],'button',2);
  assert.equal(state.p.components.length,0); assert.equal(state.p.libraries.length,0);
  assert.match(html(),/查看/); assert.match(html(),/发现山野/); assert.match(html('detail'),/私密详情/);
  assert.deepEqual(state.events.map(e=>e.agent),['main','main','ui']);
  assert.equal(state.events[2].elementId,'cta'); assert.equal(state.events[2].frameId,'home');
  assert.ok(state.events[2].time>state.events[1].time);
});

test('DS-28 组件提取、实例插入与原型入口和跳转在同一工程生效',async()=>{
  const {tools,ref,run,state,html}=setup(); tools.started(ctx); const r=ref(board);
  const a=await run('component',{ref:r,revision:0,requestId:'extract',action:'extract',frameId:'home',elementId:'cta',name:'操作按钮'},{...ctx,agentId:'component-instance',agentRole:'component'});
  await run('component',{ref:r,revision:1,requestId:'reuse',action:'insert',frameId:'detail',componentId:(a.created as string[])[0]});
  assert.match(html('detail'),/data-ds-component/);
  await run('prototype',{ref:r,revision:2,requestId:'link',action:'link',frameId:'home',elementId:'cta',to:'detail'},{...ctx,agentId:'ux-instance',agentRole:'ux'});
  await run('prototype',{ref:r,revision:3,requestId:'flow',action:'flow',frameId:'home',name:'查看路线'});
  assert.equal(state.p.links[0].to,'detail'); assert.equal(state.p.flows[0].start,'home');
  assert.equal((await run('query',{ref:r,action:'prototype'})).total,2);
});

test('DS-28/29 禁止脚本外链、危险属性、未知字段、越界目标；批次失败原子回滚',async()=>{
  const {tools,ref,run,edit,state}=setup(); tools.started(ctx); const r=ref(), full=ref(board);
  await assert.rejects(edit(r,[patch('x'),patch('y','hero')]),/授权/);
  await assert.rejects(edit(r,[patch('x','other','detail')]),/授权/);
  await assert.rejects(edit(r,[{...patch('x'),attrs:{onclick:'alert()'}}]),/静态/);
  await assert.rejects(edit(r,[{...patch('x'),style:{background:'url(https://example.invalid)'}}]),/静态/);
  await assert.rejects(edit(r,[{...patch('x'),confirmed:true}]),/参数/);
  for(const html of ['<script>alert(1)</script>','<img src="file:///x">','<iframe></iframe>','<p style="background:u&#114;l(x)">x</p>','<svg onload="x"></svg>']) {
    await assert.rejects(run('frames',{ref:full,revision:0,requestId:'unsafe',frames:[{name:'X',html}]}),/静态/);
  }
  await assert.rejects(run('query',{ref:r,action:'source',path:'../x'}),/参数/);
  await assert.rejects(run('delete',{ref:r}),/参数/);
  await assert.rejects(edit(r,[patch('x')],'bad',10),/冲突/);
  assert.equal(state.events.length,0); assert.equal(state.p.revision,0);
});

test('DS-29 绑定会话、发送引用集合及轮次；旧版本、跨会话、撤权后拒绝',async()=>{
  const {tools,ref,run,state,manual}=setup(); const r=ref(), another=ref(home);
  const foreign={...ctx,sessionId:'other'}; tools.started(foreign);
  await assert.rejects(run('query',{ref:r,action:'scope'},foreign),/失效/);
  tools.started({...ctx,references:[r]});
  await assert.rejects(run('query',{ref:another,action:'scope'}),/失效/);
  const result=await run('query',{ref:r,action:'scope'}); assert.deepEqual(result.elementIds,['cta']);
  (result.elementIds as string[]).push('hero');
  await assert.rejects(run('query',{ref:r,action:'source',elementId:'hero'}),/授权/);
  state.authorized=false; await assert.rejects(run('query',{ref:r,action:'scope'}),/失效/);
  state.authorized=true; tools.ended(ctx); tools.started({...ctx,turnId:'turn2'});
  await assert.rejects(run('query',{ref:r,action:'scope'},{...ctx,turnId:'turn2'}),/失效/);
  manual(p=>{p.name='手动';});
  await assert.rejects(run('query',{ref:another,action:'scope'},{...ctx,turnId:'turn2'}),/失效/);
});

test('DS-29 结构与源码限域、移除表单值/脚本/资源；局部图核实来源、大小与边界',async()=>{
  const {tools,ref,run,state,manual}=setup();
  manual(p=>{getFrame(p,'home')!.html+='<script>PRIVATE</script><input value="PRIVATE"><img src="https://PRIVATE">';});
  tools.started(ctx); const r=ref(), f=ref(home), image=ref({...board,itemId:'refImage'},'参考');
  const source=await run('query',{ref:r,action:'source'}); assert.doesNotMatch(JSON.stringify(source),/发现山野|PRIVATE/);
  assert.doesNotMatch(JSON.stringify(await run('query',{ref:f,action:'source'})),/PRIVATE/);
  assert.equal((await run('query',{ref:r,action:'elements'})).total,1);
  assert.equal((await run('query',{ref:f,action:'check'})).total,1);
  assert.deepEqual(await run('render',{ref:r}),{revision:1,dataUrl:png,source:'rerender'});
  assert.equal((await run('render',{ref:image})).source,'reference');
  await assert.rejects(run('render',{ref:f,crop:{x:300,y:0,width:100,height:1}}),/限制/);
  state.render=async()=>({source:'live',dataUrl:png}); await assert.rejects(run('render',{ref:r}),/限制/);
  state.render=async()=>({source:'cached',dataUrl:png+'x'.repeat(2800000)}); await assert.rejects(run('render',{ref:f}),/限制/);
});

test('DS-30/31 并行不同目标合并、同字段冲突保留先写；手工改动前后穿插，整轮只撤 AI',async()=>{
  const {tools,ref,run,edit,state,manual,html}=setup(); const r=ref(home); tools.started({...ctx,references:[r]});
  const [first,second]=await Promise.all([edit(r,[patch('新按钮')],'a'),edit(r,[patch('新标题','hero')],'b',0,'main')]);
  assert.equal(first.groupId,second.groupId); assert.equal(state.p.revision,2);
  await assert.rejects(edit(r,[patch('冲突')],'conflict'),/冲突/);
  manual(p=>{getFrame(p,'detail')!.html=patchElement(html('detail'),'other',{text:'用户详情'});});
  await edit(r,[{action:'patch',frameId:'home',elementId:'cta',style:{color:'blue'}}],'color',2);
  tools.ended({...ctx,reason:'cancelled'}); assert.match(html(),/新按钮/);
  await assert.rejects(edit(r,[patch('迟到')],'late',4),/停止/);
  manual(p=>{getFrame(p,'home')!.html=patchElement(html(),'hero',{attrs:{title:'用户提示'}});});
  const next={...ctx,turnId:'undo'}, target=ref(home); tools.started(next);
  assert.equal((await run('query',{ref:target,action:'history'},next)).total,1);
  await run('undo',{ref:target,revision:5,groupId:first.groupId,requestId:'undo'},next);
  assert.equal(state.p.revision,6); assert.match(html(),/用户提示/); assert.match(html('detail'),/用户详情/);
  assert.match(html(),/探索路线/); assert.match(html(),/发现山野/); assert.doesNotMatch(html(),/blue|新按钮/);
  assert.equal((await run('query',{ref:target,action:'history'},next)).total,0);
});

test('DS-31 已锁定、动态、关联画布、逆向冲突均不覆盖用户数据',async()=>{
  for(const freeze of ['locked','dynamic','linked']) {
    const {tools,ref,manual,edit,state}=setup();
    manual(p=>{const f=getFrame(p,'home')!;
      if(freeze==='linked') getFrame(p,'detail')!.linkedTo='home';
      else f.html=f.html.replace('<main ',`<main data-ds-${freeze}="true" `);
    });
    tools.started(ctx); await assert.rejects(edit(ref(),[patch('x')],'bad',1)); assert.equal(state.events.length,0);
  }
  const {tools,ref,manual,html,edit,run}=setup(); tools.started(ctx);
  const first=await edit(ref(),[patch('AI')]); tools.ended(ctx);
  manual(p=>{getFrame(p,'home')!.html=patchElement(html(),'cta',{text:'用户最后编辑'});});
  const next={...ctx,turnId:'undo'}; tools.started(next);
  await assert.rejects(run('undo',{ref:ref(),revision:2,requestId:'undo',groupId:first.groupId},next),/冲突/);
  assert.match(html(),/用户最后编辑/);
});

test('DS-31 存储失败无历史、重试有效；停止后阻止排队中的操作',async()=>{
  const {tools,ref,edit,state,html}=setup(); tools.started(ctx); const r=ref(home);
  state.fail=true; await assert.rejects(edit(r,[patch('AI')]),err=>/保存失败/.test(String(err))&&!String(err).includes('SECRET'));
  state.fail=false;
  let unblock!:()=>void, started!:()=>void;
  const waiting=new Promise<void>(resolve=>{started=resolve;});
  state.wait=()=>new Promise<void>(resolve=>{unblock=resolve;started();});
  const first=edit(r,[patch('AI')]); await waiting;
  const queued=edit(r,[patch('停止后','hero')],'queued'); tools.ended(ctx); unblock();
  await first; await assert.rejects(queued,/停止/);
  assert.equal(state.events.length,1); assert.match(html(),/AI/); assert.doesNotMatch(html(),/停止后/);
});

test('DS-29 参考图不授予项目规范权限，规范引用不能反查画布，结构不泄漏表单值',async()=>{
  const {tools,ref,manual,run}=setup();
  manual(p=>{p.design='品牌色';getFrame(p,'home')!.html+='<div><textarea>PRIVATE</textarea></div>';});
  tools.started(ctx);
  const picture=ref({...board,itemId:'refImage'},'参考'), design=ref(board,'设计系统');
  await assert.rejects(run('query',{ref:picture,action:'design'}),/授权/);
  assert.equal((await run('query',{ref:design,action:'design'})).text,'品牌色');
  await assert.rejects(run('query',{ref:design,action:'elements',frameId:'home'}),/授权/);
  assert.doesNotMatch(JSON.stringify(await run('query',{ref:ref(home),action:'elements'})),/PRIVATE/);
});

test('DS-28/31 静态片段、移动、布局及便签批处理；取消与权限撤销阻止异步图像出站',async()=>{
  const {state,tools,ref,run,edit,html,manual}=setup();
  manual(p=>{p.boards[0].items.push({id:'memo',kind:'note',text:'old',x:0,y:0,width:100,height:100});});
  tools.started(ctx);
  const r=ref(board);
  await edit(r,[{action:'insert',frameId:'home',html:'<section data-ds-id="actions"></section>'},
    {action:'move',frameId:'home',elementId:'cta',parentId:'actions'},
    {action:'layout',frameId:'home',width:400}, {action:'note',itemId:'memo',text:'已确认'}],'batch',1);
  assert.match(html(),/<section [^>]*><button/); assert.equal(state.events.length,1);
  assert.equal(state.p.boards[0].items.at(-1)!.text,'已确认'); assert.equal(getFrame(state.p,'home')!.width,400);
  const controller=new AbortController();
  state.render=async()=>{controller.abort();return {source:'live',dataUrl:png};};
  await assert.rejects(run('render',{ref:r,frameId:'home'},{...ctx,signal:controller.signal}),/停止/);
  state.render=async()=>{state.authorized=false;return {source:'live',dataUrl:png};};
  await assert.rejects(run('render',{ref:r,frameId:'home'}),/失效/);
});

test('DS-29 同轮多对象：宽画板授权不能覆盖单独绑定的只读元素',async()=>{
  const {tools,ref,edit,html}=setup();
  const full=ref(board), readOnly=ref(cta,'约束'); tools.started({...ctx,references:[full,readOnly]});
  await assert.rejects(edit(full,[patch('越界')]),/授权/);
  await edit(full,[patch('目标','hero')]); assert.match(html(),/目标/); assert.match(html(),/探索路线/);
});

import { cloneHtml, insertHtml, listElements, moveElement, patchElement } from '../../src/document';
import { defaults, extractComponent, renderInstance } from '../../src/components/instances';
import { framesOf, makeFrame, uid, type Frame, type Project } from '../../src/model';
import { checkAttr, checkStyle, staticHtml } from './content';
import { board, denied, element, frame, locked, protectedNode, wholeBoard, type Scope } from './scope';
import { requireThat, type Args } from './schema';

type Operation={action:string;frameId:string;elementId:string;itemId:string;html:string;parentId:string;beforeId?:string;
  style?:Record<string,string|null>;attrs?:Record<string,string|null>;text:string}&Partial<Pick<Frame,'x'|'y'|'width'|'height'|'name'>>;
export type Effect={action:string;frameId:string;elementId?:string;created:string[]};
function editable(p:Project,s:Scope,id:string) {
  const f=frame(p,s,id);
  requireThat(!f.locked && !f.linkedTo && !framesOf(p).some(other=>other.linkedTo===id),locked);
  return f;
}
function edit(p:Project,s:Scope,op:Operation) {
  if(op.action==='note') {
    const item=board(p,s).items.find(i=>i.id===op.itemId);
    requireThat(item && (s.itemId===op.itemId || wholeBoard(s)) && ['note','text','comment'].includes(item.kind),denied);
    requireThat(!item.locked,locked);
    item.text=op.text;
    return;
  }
  const f=editable(p,s,op.frameId);
  if(op.action==='patch') {
    element(f,s,op.elementId,true);
    requireThat(![op.text,...Object.values(op.attrs??{}),...Object.values(op.style??{})].some(v=>v && /{{|<%|\$\{|\u0000/.test(v)),'只可修改静态内容');
    for(const [key,value] of Object.entries(op.style??{})) checkStyle(key,value);
    for(const key of Object.keys(op.attrs??{})) checkAttr(key);
    f.html=patchElement(f.html,op.elementId,{text:op.text,style:op.style,attrs:op.attrs});
    return;
  }
  requireThat(!s.elements.length,denied);
  if(op.action==='layout') {
    for(const k of ['x','y','width','height'] as const) if(op[k]!==undefined) f[k]=op[k];
    if(op.name) f.name=op.name;
    return;
  }
  if(op.parentId) element(f,s,op.parentId,true);
  if(op.action==='insert') {
    requireThat(!/<\s*(?:style|html|body|head)\b/i.test(op.html),'仅允许局部片段；全局样式请创建新画布');
    f.html=insertHtml(f.html,staticHtml(op.html),op.parentId);
  } else {
    const source=element(f,s,op.elementId,true);
    if(op.beforeId) element(f,s,op.beforeId,true);
    requireThat(!listElements(f.html).some(n=>n.start>=source.start && n.end<=source.end && protectedNode(n)),locked);
    f.html=moveElement(f.html,op.elementId,op.parentId,op.beforeId);
  }
}
export function change(p:Project,s:Scope,name:string,args:Args):Effect {
  const b=board(p,s), created:string[]=[];
  const {frameId,elementId}=args as {frameId:string;elementId?:string};
  const result=(action:string,id=frameId,el=elementId)=>({action,frameId:id||'',elementId:el,created});
  switch(name) {
    case 'design_edit': {
      const operations=args.operations as Operation[];
      for(const op of operations) edit(p,s,op);
      return result(`局部编辑 ×${operations.length}`,operations[0].frameId,operations[0].elementId);
    }
    case 'design_frames': {
      requireThat(wholeBoard(s),denied);
      let cursor=b.frames.reduce((x,f)=>Math.max(x,f.x+f.width+64),0);
      for(const row of args.frames as Frame[]) {
        const f=makeFrame(row.name,row.html?staticHtml(row.html):undefined,row.width,row.height,row.x??cursor,row.y);
        cursor=Math.max(cursor,f.x+f.width+64);
        b.frames.push(f); created.push(f.id);
      }
      return result(`新建画布 ×${created.length}`,created[0]);
    }
    case 'design_redesign': {
      requireThat(!s.elements.length,denied);
      const f=editable(p,s,frameId);
      const html=args.html?staticHtml(String(args.html)):cloneHtml(staticHtml(f.html,true));
      const copy=makeFrame(String(args.name),html,f.width,f.height,b.frames.reduce((x,f)=>Math.max(x,f.x+f.width+64),0),f.y);
      b.frames.push(copy); created.push(copy.id);
      return result('新建改版副本',copy.id);
    }
    case 'design_component': {
      requireThat(wholeBoard(s),denied);
      const f=editable(p,s,frameId);
      if(args.action==='extract') {
        requireThat(elementId && args.name && !args.componentId);
        const node=element(f,s,elementId,true);
        staticHtml(f.html.slice(node.start,node.end));
        const def=extractComponent(f,elementId,String(args.name),'项目组件');
        staticHtml(renderInstance(def,defaults(),p.components),true);
        p.components.push(def); created.push(def.id);
        return result('提取组件');
      }
      requireThat(args.componentId && !elementId && !args.name);
      const def=p.components.find(c=>c.id===args.componentId);
      requireThat(def,denied);
      const id=uid('instance');
      f.html=insertHtml(f.html,staticHtml(renderInstance(def,defaults(),p.components,id),true));
      created.push(id);
      return result('插入组件',f.id,id);
    }
    case 'design_system': {
      requireThat(s.system,denied);
      if(args.action==='append') {
        requireThat(args.text && !args.value && !args.key && !/(?:<|!\[|:\/\/)/.test(String(args.text)));
        p.design=[p.design,String(args.text)].filter(Boolean).join('\n\n');
        return result('追加设计规范');
      }
      const key=String(args.key), value=String(args.value);
      requireThat(args.key && args.value && !args.text && !Object.hasOwn(p.tokens,key) && !Object.hasOwn(Object.prototype,key)
        && /^(?:#[\da-f]{3,8}|-?\d+(?:\.\d+)?(?:px|rem|em|%)?)$/i.test(value),'只可新增独立颜色或数值变量');
      checkStyle(key,value); p.tokens[key]=value;
      return result('新增设计变量');
    }
    case 'design_prototype': {
      requireThat(!s.elements.length,denied);
      const f=editable(p,s,frameId);
      if(args.action==='flow') {
        requireThat(args.name && !elementId && !args.to && !args.transition && args.duration===undefined);
        const id=uid('flow'); p.flows.push({id,name:String(args.name),start:f.id}); created.push(id);
        return result('新增流程');
      }
      requireThat(args.to && !args.name);
      if(elementId) element(f,s,elementId,true);
      const to=frame(p,s,String(args.to)), id=uid('link');
      requireThat(f.id!==to.id && !p.links.some(l=>l.from===f.id && l.elementId===elementId && l.trigger==='click'),'起点重复或已存在点击动作');
      p.links.push({id,from:f.id,elementId,to:to.id,trigger:'click',action:'navigate',transition:String(args.transition??'fade'),duration:Number(args.duration??250)});
      created.push(id); return result('添加原型连接');
    }
    default: throw Error(denied);
  }
}

import { listElements, validateHtml } from '../../src/document';
import type { Project } from '../../src/model';
import { clean, sourceExcerpt } from './content';
import { board, denied, element, frame, protectedNode, wholeBoard, type Scope } from './scope';
import { requireThat, UserError, type Args } from './schema';

const brief=(v:string)=>clean(v).slice(0,150);
export function query(p:Project,s:Scope,args:Args,history:Args[]) {
  const b=board(p,s), {action,frameId,elementId}=args as {action:string;frameId?:string;elementId?:string};
  const offset=Number(args.offset??0),limit=Number(args.limit??25);
  function page(rows:unknown[]) {
    const search=String(args.search??'').toLowerCase();
    const matches=search?rows.filter(row=>JSON.stringify(row).toLowerCase().includes(search)):rows;
    const items=matches.slice(offset,offset+limit);
    while(items.length && JSON.stringify(items).length>16000) items.pop();
    return {items,total:matches.length,offset};
  }
  function excerpt(text:string) { return {text:text.slice(offset,offset+6000),offset,total:text.length}; }
  const frames=b.frames.filter(f=>wholeBoard(s)||s.frames.includes(f.id));
  if(frameId || elementId) {
    const f=frame(p,s,frameId);
    if(elementId) element(f,s,elementId);
  }
  switch(action) {
    case 'scope': return {projectId:p.id,boardId:s.boardId,role:s.role,writable:s.write,system:s.system,
      frameIds:s.frames,elementIds:s.elements,itemId:s.itemId,wholeBoard:wholeBoard(s)};
    case 'design': case 'tokens':
      requireThat(s.system || (s.write && !s.itemId),denied);
      if(action==='design') return {available:!!p.design.trim(),...excerpt(clean(p.design))};
      return page(Object.entries(p.tokens).map(([key,value])=>({key:brief(key),value:brief(value)})));
    case 'history': return page(history);
    case 'frames': return page(frames.map(({id,name,x,y,width,height,locked})=>({id,name:brief(name),x,y,width,height,locked:!!locked})));
    case 'item': {
      const item=b.items.find(i=>i.id===s.itemId);
      requireThat(item,denied);
      return {id:item.id,kind:item.kind,width:item.width,height:item.height,...item.kind==='image'?{}:excerpt(clean(item.text))};
    }
    case 'assets':
      requireThat(wholeBoard(s),denied);
      return page(p.assets.map(({name,kind,id})=>({name:brief(name),kind,id})));
    case 'components':
      requireThat(wholeBoard(s),denied);
      return page(p.components.map(({id,name,library,version})=>({id,name:brief(name),library:brief(library),version})));
    case 'prototype': {
      requireThat(!s.elements.length,denied);
      const allowed=new Set(frames.map(f=>f.id));
      return page([...p.links.filter(l=>allowed.has(l.from)&&allowed.has(l.to)).map(({id,from,elementId,to,trigger,action})=>
        ({id,from,elementId,to,trigger:brief(trigger),action:brief(action)})),
        ...p.flows.filter(f=>allowed.has(f.start)).map(({id,name,start})=>({id,name:brief(name),start}))]);
    }
  }
  const f=frame(p,s,frameId);
  const id=elementId??(s.elements.length===1?s.elements[0]:undefined);
  if(action==='source') {
    requireThat(!s.elements.length || id,denied);
    const node=id?element(f,s,id):undefined;
    return {sanitized:true,...excerpt(sourceExcerpt(node?f.html.slice(node.start,node.end):f.html))};
  }
  const all=listElements(f.html);
  const nodes=all.filter(n=>id?n.id===id:!s.elements.length||s.elements.includes(n.id));
  const containers=new Set(all.map(n=>n.parentId));
  if(action==='check') {
    const issues:{id:string;issue:string}[]=[];
    if(!s.elements.length && validateHtml(f.html).length) issues.push({id:f.id,issue:'源码解析异常'});
    for(const n of nodes) {
      if(n.tag==='img' && n.attrs.alt===undefined) issues.push({id:n.id,issue:'图片缺少 alt'});
      if(n.tag==='button' && !n.text && !n.attrs['aria-label']) issues.push({id:n.id,issue:'按钮缺少可访问名称'});
      if(n.style.width?.endsWith('px') && parseFloat(n.style.width)>f.width) issues.push({id:n.id,issue:'固定宽度超过画布'});
    }
    return {checked:nodes.length,kind:'static',...page(issues)};
  }
  const handoff=action==='handoff';
  return {frameId:f.id,width:f.width,height:f.height,...page(nodes.map(n=>({id:n.id,tag:n.tag,
    ...!s.elements.length?{parentId:n.parentId}:{},readOnly:!!f.locked||protectedNode(n),
    // ElementInfo.name falls back to descendant text, including private form values.
    name:brief(n.attrs['data-ds-name'] || n.attrs['aria-label'] || n.attrs.id ||
      (containers.has(n.id)||n.tag==='textarea'||n.tag==='input'?n.tag:n.name)),
    ...(handoff||id?{style:Object.fromEntries(Object.entries(n.style).slice(0,24).map(([k,v])=>[brief(k),brief(v)]))}:{}),
  })))};
}

const visualError='没有可验证的局部预览，或图像超出大小限制；请改用结构查询';
function image(data:unknown,source:string) {
  requireThat(typeof data==='string' && data.length<=2800000 && /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(data),visualError);
  return {source,dataUrl:data};
}
export async function visual(p:Project,s:Scope,args:Args,render:(request:Args)=>Promise<unknown>) {
  const {frameId,elementId,crop,scale=1}=args as {frameId?:string;elementId?:string;scale?:number;crop?:{x:number;y:number;width:number;height:number}};
  if(s.itemId) {
    const item=board(p,s).items.find(i=>i.id===s.itemId);
    requireThat(item?.kind==='image' && !frameId && !elementId && !crop && scale===1,denied);
    return image(item.text,'reference');
  }
  const f=frame(p,s,frameId);
  const id=elementId??(s.elements.length===1?s.elements[0]:undefined);
  if(id) element(f,s,id);
  requireThat((!s.elements.length || id) && !(id && crop),denied);
  const rect=crop??{x:0,y:0,width:f.width,height:f.height};
  requireThat(rect.x+rect.width<=f.width && rect.y+rect.height<=f.height && rect.width*rect.height*scale**2<=4000000,visualError);
  const request={projectId:p.id,revision:p.revision,boardId:s.boardId,frameId:f.id,elementId:id,crop,scale};
  let result:Args;
  try { result=await render(request) as Args; } catch { throw new UserError(visualError); }
  requireThat(result && ['live','capture','rerender','preview','cache','cached','render'].includes(String(result.source)) &&
    (!id || result.elementId===id) && (!result.frameId || result.frameId===f.id) &&
    (!result.projectId || result.projectId===p.id) && (result.revision===undefined || result.revision===p.revision),visualError);
  return image(result.dataUrl??result.dataURL,String(result.source));
}

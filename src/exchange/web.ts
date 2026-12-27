import { parse, serialize, type DefaultTreeAdapterTypes as Tree } from 'parse5'
import { framesOf, type Frame, type Project } from '../model'
import { safeDocument } from '../runtime/html'
import { standalonePrototype } from '../prototype/export'
import { bytes, type Files } from './archive'
import { escapeHtml } from './design'

export function singleHtml(project:Project,frame:Frame) {
  return safeDocument(frame.html,project.tokens).replace(/<head(?:\s[^>]*)?>/i,m=>m+'<meta name="viewport" content="width=device-width, initial-scale=1">')
}
export function site(project:Project):Files {
  const files:Files=new Map(), frames=framesOf(project).filter(f=>!f.hidden)
  const names=new Map(frames.map((f,i)=>[f.id,i?`page-${f.id}.html`:'index.html']))
  for(const f of frames) {
    const links=new Map(project.links.filter(l=>l.from===f.id && l.elementId && l.trigger==='click' && l.action==='navigate').map(l=>[l.elementId,names.get(l.to)]))
    const tree=parse(singleHtml(project,f))
    function visit(parent:Tree.ParentNode) {
      for(const node of parent.childNodes) if('tagName' in node) {
        const to=links.get(node.attrs.find(a=>a.name==='data-ds-id')?.value)
        if(to && node.tagName==='a') node.attrs.push({name:'href',value:to})
        visit(node)
      }
    }
    visit(tree);files.set(names.get(f.id)!,bytes(serialize(tree)))
  }
  if(!files.size) throw Error('没有可见画布')
  return files
}
export function viewer(project:Project) {
  const boards=project.boards.map(b=>({name:b.name,frames:b.frames.filter(f=>!f.hidden).map(f=>({name:f.name,x:f.x,y:f.y,w:f.width,h:f.height,html:singleHtml(project,f)}))})).filter(b=>b.frames.length)
  if(!boards.length) throw Error('没有可见画布')
  const data=JSON.stringify({boards,prototype:standalonePrototype(project)}).replaceAll('<','\\u003c').replaceAll('&','\\u0026')
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; frame-src about:; form-action 'none'; base-uri 'none'"><title>${escapeHtml(project.name)} · 只读查看器</title>
<style>*{box-sizing:border-box}body{margin:0;background:#eceef3;font:14px system-ui;color:#272b38}header{height:56px;display:flex;align-items:center;padding:12px;gap:8px;background:white;border-bottom:1px solid #ddd}strong{margin-right:auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}button,select{background:#f1f1f8;border:0;border-radius:6px;padding:7px 12px;font:inherit}button{cursor:pointer}main{height:calc(100vh - 56px);overflow:auto}section{position:relative}article{position:absolute;transform-origin:top left}iframe{display:block;border:none;background:white;box-shadow:0 2px 15px #1122}article span{position:absolute;bottom:100%;padding-bottom:6px}</style>
<header><strong>${escapeHtml(project.name)} · 只读</strong><select aria-label="画板"></select><button id="minus">−</button><output></output><button id="plus">＋</button><button id="fit">适应</button><button id="play">演示</button></header><main></main>
<script type="application/json" id="data">${data}</script><script>
const {boards,prototype:demo}=JSON.parse(document.getElementById('data').textContent),q=s=>document.querySelector(s),menu=q('select'),main=q('main');let zoom=1,playing=false;
boards.forEach((b,i)=>menu.add(new Option(b.name,String(i))));
function draw(fit=false){const list=boards[menu.selectedIndex].frames,x=Math.min(...list.map(f=>f.x)),y=Math.min(...list.map(f=>f.y)),w=Math.max(...list.map(f=>f.x+f.w))-x,h=Math.max(...list.map(f=>f.y+f.h))-y;
if(fit)zoom=Math.max(.01,Math.min(1,(main.clientWidth-64)/w,(main.clientHeight-90)/h));q('output').textContent=Math.round(zoom*100)+'%';
const sheet=document.createElement('section');sheet.style.width=w*zoom+64+'px';sheet.style.height=h*zoom+90+'px';main.replaceChildren(sheet);
for(const f of list){const a=document.createElement('article'),name=document.createElement('span'),v=document.createElement('iframe');name.textContent=f.name;v.setAttribute('sandbox','');v.width=f.w;v.height=f.h;v.srcdoc=f.html;a.style.left=(f.x-x)*zoom+32+'px';a.style.top=(f.y-y)*zoom+52+'px';a.style.transform='scale('+zoom+')';a.append(name,v);sheet.append(a)}}
menu.onchange=q('#fit').onclick=()=>draw(true);q('#plus').onclick=()=>{zoom=Math.min(4,zoom*1.25);draw()};q('#minus').onclick=()=>{zoom=Math.max(.01,zoom/1.25);draw()};q('#play').onclick=()=>{playing=!playing;for(const n of document.querySelectorAll('select,button:not(#play)'))n.disabled=playing;q('#play').textContent=playing?'返回画板':'演示';if(!playing)return draw();const v=document.createElement('iframe');v.setAttribute('sandbox','allow-scripts');v.width=v.height='100%';v.srcdoc=demo;main.replaceChildren(v)};draw(true);
</script></html>`
}

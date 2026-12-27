import { parse, type DefaultTreeAdapterTypes as Tree } from 'parse5'
import { designDocument, safeDocument } from '../runtime/html'
import type { Frame, Project } from '../model'
import { base64, bytes, decode64, uniqueName, type Files } from './archive'
import { listElements } from '../document'
import { validImage } from '../resources/assets/library'
import { escapeHtml } from './design'
import { bitmapPdf, pdfPage } from './pdf'

type Provider=(frameId:string,scale:number,elementId?:string)=>Promise<string>
let capture:Provider|undefined
export function setCaptureProvider(provider:Provider):void { capture=provider }
// Electron captureRegion returns composited pixels. Preserve the original
// alpha channel with the same script-free renderer used by long-page tiles.
function needsAlpha(format:string,transparent:boolean) {
  return transparent && format!=='jpeg' && format!=='pdf'
}
export function captureSource(format:string,transparent:boolean) {
  return capture && !needsAlpha(format,transparent)?'宿主截图':'浏览器离线渲染（静态 HTML）'
}
export type ImageFormat='png'|'jpeg'|'webp'|'svg'|'pdf'
export type ImageOptions={format:ImageFormat;scale:number;transparent:boolean;measure:boolean;elementId?:string;quality:number}
type Rect={x:number;y:number;width:number;height:number}
export function slices(w:number,h:number,scale:number) {
  const width=Math.ceil(w*scale),height=Math.ceil(h*scale)
  if(![1,2,3,4].includes(scale) || !(width>0 && width<=12288 && height>0 && height<=200000 && width*height<=160000000)) throw Error('尺寸超限，请降低倍率或导出局部')
  const step=Math.min(8192,Math.floor(24000000/width))
  return Array.from({length:Math.ceil(height/step)},(_,i)=>({width,height:Math.min(step,height-i*step),top:i*step}))
}
// The only running code is this nonce-bound measurement. Never grant same-origin,
// transfer a parent handle, nor query or clone a live editing frame.
export async function inspect(frame:Frame,tokens:Project['tokens'],id:string):Promise<Rect> {
  if(!/^[\w-]+$/.test(id)) throw Error('元素标识无效')
  const channel=crypto.randomUUID(), iframe=document.createElement('iframe')
  iframe.sandbox.add('allow-scripts')
  iframe.style.cssText=`position:fixed;left:0;top:0;border:0;width:${frame.width}px;height:${frame.height}px;pointer-events:none;opacity:0`
  iframe.tabIndex=-1
  iframe.setAttribute('aria-hidden','true')
  // A newly attached opaque frame can report a zero layout even on its
  // first RAF. Wait for a real layout, but still reject hidden/missing nodes.
  const script=`addEventListener('load',async()=>{
    const el=document.querySelector('[data-ds-id="${id}"]');
    const send=rect=>parent.postMessage({channel:'${channel}',rect},'*');
    if(!el)return send(null);
    for(let attempt=0;attempt<12;attempt++){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const box=el.getBoundingClientRect();
      if(!box.width||!box.height)continue;
      await document.fonts.ready;
      const r=el.getBoundingClientRect();
      if(r.width>0&&r.height>0)return send([r.x,r.y,r.width,r.height]);
    }
    send(null);
  },{once:true})`
  iframe.srcdoc=designDocument(frame.html,tokens,crypto.randomUUID(),script).source
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>finish(),8000)
    function finish(rect?:Rect) {
      clearTimeout(timeout);window.removeEventListener('message',receive);iframe.remove()
      if(rect) resolve(rect); else reject(Error('无法测量元素，可能已隐藏或不存在'))
    }
    function receive(event:MessageEvent) {
      if(event.source!==iframe.contentWindow || event.data?.channel!==channel) return
      const r=event.data.rect
      if(!Array.isArray(r) || r.length!==4 || !r.every(Number.isFinite) || r[2]<=0 || r[3]<=0) return finish()
      finish({x:r[0],y:r[1],width:r[2],height:r[3]})
    }
    window.addEventListener('message',receive);document.body.append(iframe)
  })
}
// Convert the runtime's parsed, script-free page into XML for Chromium's SVG
// image decoder. No untrusted markup is inserted into the editor document.
function xml(node:Tree.ChildNode,ns=''):string {
  if('value' in node) return escapeHtml(node.value)
  if(!('tagName' in node) || node.tagName==='meta') return ''
  const attrs=node.attrs.filter(a=>!a.prefix && a.name!=='xmlns').map(a=>` ${a.name}="${escapeHtml(a.value)}"`).join('')
  const namespace=ns===node.namespaceURI?'':` xmlns="${node.namespaceURI}"`
  return `<${node.tagName}${namespace}${attrs}>${node.childNodes.map(n=>xml(n,node.namespaceURI)).join('')}</${node.tagName}>`
}
function renderSource(frame:Frame,tokens:Project['tokens']) {
  const tree=parse(safeDocument(frame.html,tokens))
  return tree.childNodes.map(n=>xml(n)).join('').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')
}
async function image(src:string) {
  const img=new Image();img.src=src
  try { await img.decode() } catch { throw Error('浏览器无法解码此画布，请检查图片、SVG 或缩小尺寸') }
  return img
}
function annotate(ctx:CanvasRenderingContext2D,rect:Rect,scale:number) {
  const w=ctx.canvas.width,h=ctx.canvas.height
  ctx.strokeStyle='#6449ee';ctx.lineWidth=2*scale;ctx.strokeRect(0,0,w,h)
  const label=`${Math.round(rect.width)} × ${Math.round(rect.height)} px · x ${Math.round(rect.x)} y ${Math.round(rect.y)}`
  ctx.font=`${12*scale}px sans-serif`;ctx.fillStyle='#6449ee';ctx.fillRect(0,0,ctx.measureText(label).width+16*scale,24*scale)
  ctx.fillStyle='white';ctx.fillText(label,8*scale,16*scale)
}
export function vectorSvg(frame:Frame,elementId:string,scale:number) {
  const el=listElements(frame.html).find(e=>e.id===elementId && e.tag==='svg')
  if(!el) return
  const original=frame.html.slice(el.start,el.end)
  if(!validImage(`data:image/svg+xml;base64,${base64(bytes(original))}`)) return
  const width=Number(el.attrs.width),height=Number(el.attrs.height)
  if(!(width>0 && height>0)) return
  const tree=parse(original)
  function find(p:Tree.ParentNode):Tree.Element|undefined {
    for(const n of p.childNodes) if('tagName' in n) {
      const svg=n.tagName==='svg'?n:find(n)
      if(svg) return svg
    }
  }
  const node=find(tree)
  if(!node) return
  if(!node.attrs.some(a=>a.name==='viewBox')) node.attrs.push({name:'viewBox',value:`0 0 ${width} ${height}`})
  for(const a of node.attrs) if(a.name==='width'||a.name==='height') a.value=String(Number(a.value)*scale)
  return xml(node)
}
export async function renderImages(project:Project,frames:Frame[],options:ImageOptions):Promise<Files> {
  const {format,scale,elementId,transparent,measure,quality}=options
  const files:Files=new Map(), used=new Set<string>()
  const pages:ReturnType<typeof pdfPage>[]=[]
  let total=0
  if(!frames.length) throw Error('范围内没有可导出的画布')
  for(const frame of frames) {
    if(format==='svg' && elementId && !measure && transparent) {
      const vector=vectorSvg(frame,elementId,scale)
      if(vector) {files.set(uniqueName(`${frame.name}-${elementId}`,'svg',used),bytes(vector));continue}
    }
    const rect=elementId?await inspect(frame,project.tokens,elementId):{x:0,y:0,width:frame.width,height:frame.height}
    const parts=slices(rect.width,rect.height,scale)
    if((total+=Math.ceil(rect.width*scale)*Math.ceil(rect.height*scale))>160000000) throw Error('本次导出的像素总量过大，请分批导出')
    let host:HTMLImageElement|undefined
    if(capture && parts.length===1 && !needsAlpha(format,transparent)) {
      const data=await capture(frame.id,scale,elementId)
      if(!/^data:image\/png;base64,/i.test(data)) throw Error('宿主未提供 PNG 截图')
      host=await image(data)
      if(Math.abs(host.naturalWidth-parts[0].width)>1 || Math.abs(host.naturalHeight-parts[0].height)>1) throw Error('宿主截图尺寸与选区不符，未导出')
    }
    const source=host?'':renderSource(frame,project.tokens)
    for(const {width,height,top} of parts) {
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
      const ctx=canvas.getContext('2d')
      if(!ctx) throw Error('无法创建画布')
      if(!needsAlpha(format,transparent)) {ctx.fillStyle='white';ctx.fillRect(0,0,width,height)}
      const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${rect.x} ${rect.y+top/scale} ${width/scale} ${height/scale}"><foreignObject width="${frame.width}" height="${frame.height}">${source}</foreignObject></svg>`
      const img=host??await image(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
      ctx.drawImage(img,0,0,width,height)
      if(measure) annotate(ctx,rect,scale)
      if(format==='pdf') {
        pages.push(pdfPage(ctx.getImageData(0,0,width,height)))
        canvas.width=canvas.height=0
        continue
      }
      const type=format==='jpeg'||format==='webp'?format:'png'
      const data=canvas.toDataURL(`image/${type}`,quality)
      if(!data.startsWith(`data:image/${type};base64,`)) throw Error(`浏览器无法编码 ${type}`)
      const base=frame.name+(elementId?`-${elementId}`:'')+(parts.length>1?`-${top/scale}px`:'')+`@${scale}x`
      if(format==='svg') {
        // Use an explicit raster fallback, not a script-capable foreignObject in the download.
        files.set(uniqueName(base,'svg',used),bytes(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image width="100%" height="100%" href="${data}"/></svg>`))
      } else files.set(uniqueName(base,format==='jpeg'?'jpg':format,used),decode64(data.split(',')[1]))
      canvas.width=canvas.height=0
    }
  }
  if(format==='pdf') files.set(uniqueName(project.name,'pdf',used),bitmapPdf(pages,scale))
  return files
}

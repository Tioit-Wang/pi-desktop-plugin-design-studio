import {parseFragment} from 'parse5'
import {uid, type Asset, type Project} from '../../model'

const formats = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,([A-Za-z0-9+/]+={0,2})$/
const shapes = new Set('svg g path rect circle ellipse line polyline polygon title desc defs linearGradient radialGradient stop clipPath mask pattern text tspan'.toLowerCase().split(' '))
// Only passive geometry. Never mount imported markup in the studio or accept linked resources.
export function validImage(data:string) {
  const parts = formats.exec(data)
  if (!parts || data.length > 12_000_000) return false
  try {
    const bytes = atob(parts[2])
    switch(parts[1]) {
      case 'png': return bytes.startsWith('\x89PNG\r\n\x1a\n')
      case 'gif': return /^GIF8[79]a/.test(bytes)
      case 'jpeg': return bytes.startsWith('\xff\xd8\xff')
      case 'webp': return bytes.startsWith('RIFF') && bytes.slice(8,12)==='WEBP'
    }
    if (bytes.length > 1_000_000) return false
    const xml = new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bytes,c=>c.charCodeAt(0))).replace(/^\s*<\?xml\s+version=['"]1\.0['"](?:\s+encoding=['"]utf-8['"])?\s*\?>/i,'').trim()
    if (!/^<svg[\s>]/.test(xml) || /<!|<\?|&|\\|\/\*/.test(xml)) return false
    const roots = parseFragment(xml).childNodes
    if (roots.length!==1) return false
    const queue = [...roots]
    for (const node of queue) {
      if (node.nodeName==='#text') continue
      if (!('tagName' in node) || !shapes.has(node.tagName.toLowerCase())) return false
      for (const a of node.attrs) {
        if (/^(on|href|src|style|base)/i.test(a.name) || /url\s*\(/i.test(a.value.replace(/url\(#[\w-]+\)/gi,''))) return false
      }
      queue.push(...node.childNodes)
    }
    return true
  } catch { return false }
}

export function matches(query:string,...fields:string[]) {
  const text = fields.join(' ').normalize('NFKC').toLowerCase()
  return query.normalize('NFKC').trim().toLowerCase().split(/\s+/).every(term=>text.includes(term))
}
export function mergeImages(list:Asset[], incoming:Asset[]) {
  const added:Asset[]=[]
  for (const asset of incoming) {
    if (list.some(a=>a.data===asset.data)) continue
    if (list.some(a=>a.id===asset.id)) throw Error('素材标识冲突')
    list.push(asset); added.push(asset)
  }
  return added
}
export function referenced(p:Project,a:Asset) {
  const {assets,...rest}=p
  const source=JSON.stringify(rest)
  return source.includes(a.data) || source.includes(a.id) || assets.some(b=>b.id!==a.id && b.tags?.includes(a.id))
}
export function removeImage(p:Project,a:Asset) {
  const index=p.assets.findIndex(b=>a.id===b.id && b.data===a.data)
  if (index<0 || referenced(p,a)) throw Error('素材已变化或仍被引用')
  p.assets.splice(index,1)
}
export function imageHTML(a:Asset) {
  if (!validImage(a.data)) throw Error('不支持此素材')
  const alt=a.name.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
  return `<img alt="${alt}" src="${a.data}" style="max-width:100%;height:auto">`
}
export function crop(w:number,h:number,x:number,y:number,size:number) {
  const width=Math.max(1,Math.round(w*size/100)),height=Math.max(1,Math.round(h*size/100))
  return {left:Math.round((w-width)*x/100),top:Math.round((h-height)*y/100),width,height}
}
export function hex(rgb:ArrayLike<number>) {
  return '#'+[rgb[0],rgb[1],rgb[2]].map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()
}
export function palette(pixels:Uint8ClampedArray) {
  const colors = new Map<number,{color:string,count:number}>()
  const stride=4*Math.max(1,Math.floor(pixels.length/40000))
  for (let i=0;i<pixels.length;i+=stride) {
    if (pixels[i+3]<128) continue
    const bucket=(pixels[i]>>4)*256+(pixels[i+1]>>4)*16+(pixels[i+2]>>4)
    const value=colors.get(bucket)
    if (value) value.count++
    else colors.set(bucket,{count:1,color:hex(pixels.subarray(i,i+3))})
  }
  return [...colors.values()].sort((a,b)=>b.count-a.count).slice(0,6).map(c=>c.color)
}
export async function readImage(file:File):Promise<Asset> {
  if (file.size>8*1024*1024) throw Error('单图限 8 MB')
  const data=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result)); reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(file)
  })
  if (!validImage(data)) throw Error('仅支持位图与无脚本、无外链的简单 SVG')
  const img=new Image(); img.src=data; await img.decode()
  if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth*img.naturalHeight>32_000_000) throw Error('图片尺寸不支持')
  return {id:uid('asset'),kind:data.startsWith('data:image/svg')?'svg':'image',data,name:file.name}
}

// Serialize read-modify-write across windows, including duplicate checks. No project is stored here.
export async function globalImages(change?:(assets:Asset[])=>void):Promise<Asset[]> {
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('pi.design-studio.global-images',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('images',{keyPath:'id'})
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result, tx=db.transaction('images',change?'readwrite':'readonly')
      const store=tx.objectStore('images'), req=store.getAll()
      let list:Asset[]=[]
      tx.onabort=()=>reject(tx.error || Error('素材保存失败'))
      tx.oncomplete=()=>resolve(list)
      req.onsuccess=()=>{
        list=[...req.result]
        if (!change) return
        try {
          change(list)
          for (const a of req.result) if (!list.some(b=>b.id===a.id)) store.delete(a.id)
          for (const a of list) if (!req.result.some(b=>b.id===a.id)) store.add(a)
        } catch(e) {tx.abort();reject(e)}
      }
      db.close()
    }
  })
}

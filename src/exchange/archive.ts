import { inflateSync, zipSync } from 'fflate'

export type Files = Map<string,Uint8Array>
export const bytes = (s:string) => new TextEncoder().encode(s)
export const text = (b:Uint8Array) => new TextDecoder('utf-8',{fatal:true}).decode(b)
export const MAX = 64 * 1024 * 1024
export const MAX_FILE = 24 * 1024 * 1024
export const MAX_FILES = 1024
const reserved = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i
export function pathOf(path:string) {
  if (path.length>512 || path.split('/').some(p => !p || p.length>200 || /[\x00-\x1f\\:*?"<>|]|[. ]$/.test(p) || reserved.test(p) || /^(?:__proto__|prototype|constructor)$/i.test(p))) throw Error(`不安全的路径：${path.slice(0,120)}`)
  return path.normalize('NFC')
}
export function uniqueName(base:string, ext:string, taken:Set<string>) {
  let s=base.normalize('NFC').replace(/[\x00-\x1f\\/:*?"<>|]/g,'-').trim().slice(0,96).replace(/[. ]+$/,'') || '设计'
  if (reserved.test(s)) s='_'+s
  let name=`${s}.${ext}`, n=1
  while(taken.has(name.toLowerCase())) name=`${s}-${++n}.${ext}`
  taken.add(name.toLowerCase()); return name
}
export function checkedFiles(rows:Iterable<[string,Uint8Array]>):Files {
  const files:Files=new Map(), used=new Set<string>()
  let total=0
  for (const [name,data] of rows) {
    const path=pathOf(name), key=path.toLowerCase()
    if (used.has(key)) throw Error(`路径重复：${name}`)
    if (data.length>MAX_FILE || (total+=data.length)>MAX || used.size>=MAX_FILES) throw Error('文件过多或过大（单文件 24 MiB，共 64 MiB / 1024 个）')
    files.set(path,data); used.add(key)
  }
  return files
}
export function zip(files:Files) {
  const data=zipSync(Object.fromEntries(checkedFiles(files)),{level:6})
  if(data.length>MAX) throw Error('压缩包超过 64 MiB')
  return data
}
const crcTable=Uint32Array.from({length:256},(_,v)=>{
  for(let i=0;i<8;i++) v=(v>>>1)^((v&1)?0xedb88320:0)
  return v
})
function crc(data:Uint8Array) {
  let v=-1
  for (const byte of data) v=(v>>>8)^crcTable[(v^byte)&255]
  return (v^-1)>>>0
}
// Only read ordinary, single-disk archives. Bound output *before* inflating and
// verify CRC and local names; never extract an entry onto the host file system.
export function unzip(input:Uint8Array):Files {
  const view=new DataView(input.buffer,input.byteOffset,input.length)
  const u16=(i:number)=>view.getUint16(i,true), u32=(i:number)=>view.getUint32(i,true)
  function check(ok:unknown):asserts ok { if(!ok) throw Error('ZIP 损坏、超限或不支持（加密、符号链接或分卷）') }
  check(input.length>=22 && input.length<=MAX)
  let end=input.length-22
  while(end>=0 && input.length-end<=65557 && u32(end)!==0x06054b50) end--
  check(end>=0 && u32(end)===0x06054b50 && end+22+u16(end+20)===input.length && !u32(end+4))
  const count=u16(end+10), start=u32(end+16), rows:Files=new Map(), seen=new Set<string>()
  check(count && count<=MAX_FILES && count===u16(end+8) && start+u32(end+12)===end)
  let cursor=start, total=0, compressed=0
  for(let i=0;i<count;i++) {
    check(cursor+46<=end && u32(cursor)===0x02014b50)
    const flags=u16(cursor+8), method=u16(cursor+10), stored=u32(cursor+20), size=u32(cursor+24)
    const len=u16(cursor+28), offset=u32(cursor+42), kind=u32(cursor+38)>>>28
    const raw=text(input.subarray(cursor+46,cursor+46+len)), name=pathOf(raw.replace(/\/$/,''))
    check(!seen.has(name.toLowerCase()) && !(flags&1) && [0,8].includes(method) && [0,4,8].includes(kind))
    seen.add(name.toLowerCase())
    check(size<=MAX_FILE && (total+=size)<=MAX && (compressed+=stored)<=MAX)
    check(offset+30<=start && u32(offset)===0x04034b50 && u16(offset+6)===flags && u16(offset+8)===method && u16(offset+26)===len)
    check(text(input.subarray(offset+30,offset+30+len))===raw)
    const pos=offset+30+len+u16(offset+28)
    check(pos+stored<=start && (method!==0 || stored===size))
    const data=input.subarray(pos,pos+stored)
    const out=method===8?inflateSync(data,{out:new Uint8Array(size+1)}):data
    check(out.length===size && crc(out)===u32(cursor+16))
    if (!raw.endsWith('/')) rows.set(name,out)
    cursor+=46+len+u16(cursor+30)+u16(cursor+32)
  }
  check(cursor===end)
  return rows
}
export function base64(data:Uint8Array) {
  let s=''
  for(let i=0;i<data.length;i+=16384) s+=String.fromCharCode(...data.subarray(i,i+16384))
  return btoa(s)
}
export const decode64=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
export function required(files:Files,path:string) {
  const b=files.get(pathOf(path))
  if (!b) throw Error(`缺少文件：${path}`)
  return b
}
export const json=(v:unknown)=>bytes(JSON.stringify(v,null,2)+'\n')
export function parseJson(data:Uint8Array) {
  return JSON.parse(text(data),(key,value)=>{
    if(['__proto__','constructor','prototype'].includes(key)) throw Error('JSON 中存在不安全的键')
    return value
  })
}

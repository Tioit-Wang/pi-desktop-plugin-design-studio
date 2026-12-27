import { zlibSync } from 'fflate'
import { bytes } from './archive'

type Page = { width:number; height:number; image:Uint8Array }

// Consume a fresh, white-backed Canvas snapshot. Compact in place before
// compression so only compressed images survive between slices.
export function pdfPage({width,height,data}:ImageData):Page {
  if(!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width<1 || height<1 || data.length!==width*height*4) throw Error('PDF 位图尺寸无效')
  const rgb=new Uint8Array(data.buffer,data.byteOffset,width*height*3)
  for(let i=0,j=0;i<data.length;i+=4) {
    rgb[j++]=data[i];rgb[j++]=data[i+1];rgb[j++]=data[i+2]
  }
  return {width,height,image:zlibSync(rgb,{level:1})}
}

export function bitmapPdf(pages:Page[],scale:number):Uint8Array {
  if(!pages.length || ![1,2,3,4].includes(scale)) throw Error('PDF 页面或倍率无效')
  const chunks:Uint8Array[]=[], offsets:number[]=[0]
  let length=0
  function append(chunk:Uint8Array) {
    chunks.push(chunk);length+=chunk.byteLength
  }
  function object(dictionary:string,stream?:Uint8Array) {
    const id=offsets.length
    offsets.push(length)
    append(bytes(`${id} 0 obj\n<< ${dictionary}${stream?` /Length ${stream.length}`:''} >>\n`))
    if(stream) {
      append(bytes('stream\n'));append(stream);append(bytes('\nendstream\n'))
    }
    append(bytes('endobj\n'))
  }
  append(bytes('%PDF-1.4\n%'))
  append(Uint8Array.of(255,255,255,255,10))
  object('/Type /Catalog /Pages 2 0 R')
  // Objects 1 and 2 are shared. Each page owns a page, content and image object.
  const kids=pages.map((_,i)=>`${3+i*3} 0 R`).join(' ')
  object(`/Type /Pages /Count ${pages.length} /Kids [${kids}]`)
  for(const {width,height,image} of pages) {
    const id=offsets.length
    // 96 CSS pixels per inch, 72 PDF points per inch. No implicit page rotation.
    const w=width*0.75/scale,h=height*0.75/scale
    object(`/Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im ${id+2} 0 R >> >> /Contents ${id+1} 0 R`)
    object('',bytes(`q\n${w} 0 0 ${h} 0 0 cm\n/Im Do\nQ`))
    object(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode`,image)
  }
  const xref=length
  append(bytes(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`))
  for(const offset of offsets.slice(1)) append(bytes(`${String(offset).padStart(10,'0')} 00000 n \n`))
  append(bytes(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`))
  const result=new Uint8Array(length)
  let cursor=0
  for(const chunk of chunks) {result.set(chunk,cursor);cursor+=chunk.length}
  return result
}

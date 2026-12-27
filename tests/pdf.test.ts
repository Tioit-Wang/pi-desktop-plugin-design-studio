import test from 'node:test'
import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { bitmapPdf, pdfPage } from '../src/exchange/pdf'

function snapshot(width:number,height:number):ImageData {
  const data=new Uint8ClampedArray(width*height*4)
  for(let i=0;i<data.length;i+=4) data.set([i%256,128,255-i%256,255],i)
  return {width,height,data,colorSpace:'srgb'}
}

test('PDF preserves page order, physical size, RGB scanlines and binary byte offsets',()=>{
  const inputs=[snapshot(16,8),snapshot(5,12)]
  const expected=inputs.map(({data})=>Buffer.from(data.filter((_,i)=>i%4!==3)))
  const file=Buffer.from(bitmapPdf(inputs.map(pdfPage),2))
  const text=file.toString('latin1')
  assert.ok(text.startsWith('%PDF-'))
  assert.equal(text.match(/\/Type\s*\/Page\b/g)?.length,2)
  assert.match(text,/\/Count 2 \/Kids \[3 0 R 6 0 R\]/)
  assert.match(text,/\/Size 9 \/Root 1 0 R/)
  const xref=Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)?.[1])
  const rows=text.slice(xref).split('\n')
  assert.deepEqual(rows.slice(0,3),['xref','0 9','0000000000 65535 f '])
  const offsets=rows.slice(3,11).map((row,i)=>{
    assert.match(row,/^\d{10} 00000 n $/)
    const offset=Number(row.slice(0,10))
    assert.ok(text.startsWith(`${i+1} 0 obj\n`,offset))
    return offset
  })
  offsets.push(xref)
  const object=(id:number)=>text.slice(offsets[id-1],offsets[id])
  function stream(id:number) {
    const obj=object(id),start=obj.indexOf('stream\n')+7
    const length=Number(/\/Length (\d+)/.exec(obj)?.[1])
    assert.equal(obj.slice(start+length),'\nendstream\nendobj\n')
    return file.subarray(offsets[id-1]+start,offsets[id-1]+start+length)
  }
  inputs.forEach(({width,height},i)=>{
    const id=3+i*3,[w,h]=[[6,3],[1.875,4.5]][i]
    assert.ok(object(id).includes(`/MediaBox [0 0 ${w} ${h}]`))
    assert.ok(object(id).includes(`/Im ${id+2} 0 R`))
    assert.ok(object(id).includes(`/Contents ${id+1} 0 R`))
    assert.equal(stream(id+1).toString(),`q\n${w} 0 0 ${h} 0 0 cm\n/Im Do\nQ`)
    assert.ok(object(id+2).includes(`/Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode`))
    assert.deepEqual(inflateSync(stream(id+2)),expected[i])
  })
})

test('PDF rejects empty documents, invalid scale and malformed snapshots',()=>{
  assert.throws(()=>bitmapPdf([],1))
  assert.throws(()=>bitmapPdf([pdfPage(snapshot(2,2))],0))
  assert.throws(()=>pdfPage({...snapshot(2,2),width:3}))
})

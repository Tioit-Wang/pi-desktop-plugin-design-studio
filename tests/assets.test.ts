import test from 'node:test'
import assert from 'node:assert/strict'
import {makeProject,type Asset} from '../src/model'
import {crop,hex,imageHTML,matches,mergeImages,palette,referenced,removeImage,validImage} from '../src/resources/assets/library'

const svg=(content:string)=>'data:image/svg+xml;base64,'+Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`).toString('base64')
const asset:Asset={name:'a" onerror="evil <b>',id:'asset-1',kind:'svg',data:svg('<circle r="1"/>')}
test('DS-38 static SVG stays an image and filenames cannot break out',()=>{
  assert.ok(validImage(asset.data))
  assert.match(imageHTML(asset),/a&quot; onerror=&quot;evil &lt;b>/)
  for (const markup of ['<script/>','<foreignObject/>','<circle onload="alert()"/>','<image href="https://example.com"/>','<path fill="url(https://example.com)"/>']) assert.equal(validImage(svg(markup)),false)
  for (const data of ['data:image/png;base64,AAAA','data:font/woff2;base64,YQ==','https://example.org/img.png']) assert.throws(()=>imageHTML({...asset,data}))
})
test('DS-38 content deduplication, scope separation and deletion guard',()=>{
  const p=makeProject('A'),other=makeProject('B')
  assert.deepEqual(mergeImages(p.assets,[asset,{...asset,id:'other',name:'同图'}]),[asset])
  assert.equal(other.assets.length,0)
  p.data.reference=asset.id
  assert.throws(()=>removeImage(p,asset))
  delete p.data.reference
  p.boards[0].items.push({id:'ref',kind:'image',x:1,y:2,width:3,height:4,text:asset.data})
  assert.ok(referenced(p,asset));assert.throws(()=>removeImage(p,asset))
  p.boards[0].items=[];removeImage(p,asset);assert.equal(p.assets.length,0)
})
test('DS-38 bilingual multi-term search',()=>{
  assert.ok(matches('主页 ＨＯＭＥ','首页 主页','Home'))
  assert.ok(!matches('主页 搜索','首页 主页','Home'))
})
test('DS-39 crop bounds, identity and derivative protection',()=>{
  assert.deepEqual(crop(101,50,50,50,100),{left:0,top:0,width:101,height:50})
  assert.deepEqual(crop(101,50,100,0,50),{left:50,top:0,width:51,height:25})
  const p=makeProject('副本');const original=structuredClone(asset)
  mergeImages(p.assets,[asset,{...asset,id:'copy',tags:[asset.id],data:svg('<rect/>')}])
  assert.throws(()=>removeImage(p,asset));assert.deepEqual(p.assets[0],original)
})
test('DS-39 palette groups nearby shades, ignores transparent pixels and ranks by frequency',()=>{
  assert.equal(hex([0,42,255]),'#002AFF')
  assert.deepEqual(palette(new Uint8ClampedArray([0,0,0,0,255,0,0,255,0,0,255,255,1,2,254,255])),['#0000FF','#FF0000'])
})

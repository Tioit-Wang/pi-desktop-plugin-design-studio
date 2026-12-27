import test from 'node:test'
import assert from 'node:assert/strict'
import {captureSource,setCaptureProvider} from '../src/exchange/capture'

test('DS-46 无宿主时所有图片均使用安全离线渲染',()=>{
  for(const format of ['png','webp','svg','jpeg','pdf']) {
    for(const transparent of [true,false]) assert.match(captureSource(format,transparent),/离线渲染/)
  }
})

test('DS-46 有宿主时透明 PNG、WebP 和 SVG 不使用白底合成截图；JPEG、PDF 仍使用宿主',()=>{
  setCaptureProvider(async()=>{throw Error('来源查询不应启动截图')})
  for(const format of ['png','webp','svg']) {
    assert.match(captureSource(format,true),/离线渲染/)
    assert.equal(captureSource(format,false),'宿主截图')
  }
  for(const format of ['jpeg','pdf']) {
    for(const transparent of [true,false]) assert.equal(captureSource(format,transparent),'宿主截图')
  }
})

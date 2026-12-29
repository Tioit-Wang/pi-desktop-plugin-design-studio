import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {build} from 'esbuild'
import {chromium} from '@playwright/test'
import {makeFrame,makeProject} from '../src/model'
import {captureProject} from '../src/workspace/capture'

const project = makeProject('capture')
const frame = makeFrame('page',`<style>body{margin:0;background:red}div{position:absolute;top:60px;left:110px;width:30px;height:20px;background:blue}</style><div data-ds-id="box"></div><script>parent.postMessage('unsafe','*')</script>`,160,100)
project.boards[0].frames.push(frame)

test('capture refuses invalid requests and never invents a host result',async()=>{
  await assert.rejects(captureProject(project,'missing',1),/画布不存在/)
  await assert.rejects(captureProject(project,frame.id,0),/倍率/)
  await assert.rejects(captureProject(project,frame.id,1,'bad"'),/标识/)
  await assert.rejects(captureProject(project,frame.id,1),/宿主截图不可用/)
})

const executablePath = [chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>existsSync(p))
test('DS-46 measurements reject absent and hidden targets, preserve fractional bounds and clean up every iframe',{skip:!executablePath},async()=>{
  const bundle=await build({entryPoints:['src/exchange/capture.ts'],bundle:true,write:false,format:'iife',globalName:'measurement'})
  const browser=await chromium.launch({executablePath})
  try {
    const page=await browser.newPage()
    await page.route('https://studio.test/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
    await page.goto('https://studio.test/')
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    const results=await page.evaluate(async f=>{
      const {inspect}=(window as unknown as {measurement:typeof import('../src/exchange/capture')}).measurement
      const result=[]
      for(const id of ['missing','hidden','box','bad"']){
        try{result.push(await inspect(f,{},id))}catch(e){result.push((e as Error).message)}
        if(document.querySelector('iframe'))throw Error('orphan measurement frame')
      }
      return result
    },{...frame,html:'<div hidden data-ds-id="hidden">不可见</div><b data-ds-id="box" style="position:absolute;left:15.5px;top:5px;width:18.25px;height:10px"></b>'})
    assert.deepEqual(results,['无法测量元素，可能已隐藏或不存在','无法测量元素，可能已隐藏或不存在',{x:15.5,y:5,width:18.25,height:10},'元素标识无效'])
  }finally{await browser.close()}
})

test('capture uses visible pixels, tiles a script-free sandbox and cleans up on errors',{skip:!executablePath},async()=>{
  const bundle = await build({entryPoints:['src/workspace/capture.ts'],bundle:true,write:false,format:'iife',globalName:'adapter'})
  const browser = await chromium.launch({executablePath})
  try {
    const page = await browser.newPage({viewport:{width:200,height:140}})
    await page.route('https://studio.test/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0;background:lime"></body>'}))
    await page.goto('https://studio.test/')
    await page.addScriptTag({content:'window.__name=f=>f;'+bundle.outputFiles[0].text})
    const calls:number[] = []
    await page.exposeFunction('grab',async(method:string,clip:{x:number;y:number;width:number;height:number})=>{
      assert.equal(method,'view.captureRegion')
      assert.deepEqual(Object.keys(clip).sort(),['height','width','x','y'])
      assert.ok(clip.x+clip.width<=200 && clip.y+clip.height<=140)
      calls.push(performance.now())
      const png = await page.screenshot({clip})
      return {source:'live',width:clip.width,height:clip.height,dataUrl:'data:image/png;base64,'+png.toString('base64')}
    })
    const result = await page.evaluate(async({project,frame})=>{
      const w = window as unknown as {adapter:{captureProject:typeof captureProject};grab:()=>Promise<unknown>;pluginBridge:{invoke:()=>Promise<unknown>}}
      w.pluginBridge = {invoke:w.grab}
      let unsafe = false
      window.addEventListener('message',e=>{if(e.data==='unsafe') unsafe=true})
      const capture = w.adapter.captureProject
      async function pixel(url:string,x:number,y:number) {
        const img = new Image();img.src=url;await img.decode()
        const c = document.createElement('canvas').getContext('2d')!
        c.drawImage(img,-x,-y)
        return Array.from(c.getImageData(0,0,1,1).data)
      }
      const full = await capture(project,frame.id,2)
      const crop = await capture(project,frame.id,1,'box',true)
      const art = document.createElement('div')
      art.dataset.frameId=frame.id;art.dataset.editing='false';art.className='dsb-sheet'
      const iframe = document.createElement('iframe')
      iframe.dataset.testid=`runtime-${frame.id}`
      iframe.style.cssText='display:block;border:none;width:160px;height:100px'
      iframe.sandbox.add('allow-scripts')
      const ready = new Promise<void>(resolve=>window.addEventListener('message',e=>{if(e.source===iframe.contentWindow)resolve()}))
      // Read the sandbox geometry after its first layout, not during parsing.
      iframe.srcdoc=`<body style="margin:0;height:200px"><div style="position:absolute;left:110px;top:60px;width:30px;height:20px;background:yellow"></div><script>requestAnimationFrame(()=>{scrollTo(0,30);const {x,y,width,height}=document.querySelector('div').getBoundingClientRect();parent.postMessage({channel:${JSON.stringify(crypto.randomUUID())},frameId:${JSON.stringify(frame.id)},type:'inspect',scroll:[['',scrollX,scrollY]],issues:[],elementId:'box',rect:{x,y,width,height}},'*')})</script>`
      art.append(iframe);document.body.append(art);await ready
      const live = await capture(project,frame.id,1,'box',true)
      const cover = document.createElement('div')
      cover.style.cssText='position:fixed;left:115px;top:32px;width:2px;height:2px;background:black;pointer-events:none'
      document.body.append(cover)
      const covered = await capture(project,frame.id,1,'box',true)
      w.pluginBridge.invoke=async()=>({source:'live',dataUrl:'invalid'})
      let failed = false
      try {await capture(project,frame.id,1)} catch {failed=true}
      return {full:[full.source,full.width,full.height,await pixel(full.dataUrl,10,10),await pixel(full.dataUrl,240,150)],
        crop:[crop.source,crop.width,crop.height,crop.elementId,await pixel(crop.dataUrl,2,2)],live:[live.source,await pixel(live.dataUrl,2,2)],
        covered:covered.source,unsafe,failed,remaining:document.querySelectorAll('iframe').length}
    },{project,frame})
    assert.deepEqual(result,{full:['rerender',320,200,[255,0,0,255],[0,0,255,255]],crop:['rerender',30,20,'box',[0,0,255,255]],live:['live',[255,255,0,255]],covered:'rerender',unsafe:false,failed:true,remaining:1})
    assert.equal(calls.length,7)
    assert.ok(calls.slice(1).every((time,i)=>time-calls[i]>=250))
  } finally {await browser.close()}
})

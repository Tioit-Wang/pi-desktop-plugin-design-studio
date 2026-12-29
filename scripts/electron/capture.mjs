// DS-05: measure actual host pixels, never a reconstructed DOM or a stub bridge.
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile, mkdtemp, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { bootStudio } from './boot.mjs';

const run = await bootStudio();
const { page, studio } = run;
const ui = id => studio.getByTestId(id);
const output = join(run.runRoot,'screens');
const file = join(output, 'capture.png');
const shot = rect => studio.evaluate(r => window.pluginBridge.invoke('view.captureRegion', r), rect);
const box = ui('frame-scroll').locator('iframe');
const sheet = box.contentFrame();
const plain = '<style>*{margin:0}html{scrollbar-width:none}section{height:320px}</style>';
const colors = ['#19324b', '#02785f', '#b65b16', '#493773', '#17629b', '#245441'];
const html = plain + colors.map((c,i) => `<section data-ds-id="band${i}" style="background:${c}"></section>`).join('');
const art = { id:'scroll', name:'滚动测试', x:0,y:0,width:248,height:240,html };
const project = { id:'pixel', version:1, name:'画布捕获与长页', revision:0,updatedAt:1700000000000,
  boards:[{id:'colors',name:'色彩校准',frames:[art,{...art,id:'long',name:'长页',x:300,height:1920}],items:[]}],
  links:[],flows:[],tokens:{},components:[],assets:[],libraries:[],design:'',data:{} };
async function verify(url, width, height, bands) {
  const result = await studio.evaluate(async ({url,bands})=>{
    const img=new Image();img.src=url;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
    const pixels=ctx.getImageData(0,0,c.width,c.height).data;
    let wrong=0, first;
    for(let y=0;y<c.height;y++){
      const rgb=parseInt(bands[Math.floor(y*bands.length/c.height)].slice(1),16);
      for(let x=0;x<c.width;x++){
        const offset=(y*c.width+x)*4;
        if((pixels[offset]<<16|pixels[offset+1]<<8|pixels[offset+2])!==rgb||pixels[offset+3]!==255){
          wrong++;first??={x,y,pixel:[...pixels.slice(offset,offset+4)]};
        }
      }
    }
    return {width:c.width,height:c.height,wrong,...first};
  },{url,bands});
  assert.deepEqual(result,{width,height,wrong:0});
}
async function sample(color) {
  const b=await box.boundingBox();
  assert(b&&b.width>65&&b.height>65);
  const rect={x:Math.floor(b.x+b.width/2)-16,y:Math.floor(b.y+b.height/2)-16,width:32,height:32};
  const data=await shot(rect);
  assert.equal(data.source,'live');
  await verify(data.dataUrl,32,32,[color]);
  return rect;
}
async function checkZoomAndVisibility(color) {
  const win=await run.app.browserWindow(page);
  const view=await win.evaluateHandle((w,url)=>w.contentView.children.find(
    child=>child.getVisible()&&child.webContents?.getURL()===url),studio.url());
  const original=await view.evaluate(v=>v.webContents.getZoomFactor());
  const zoom=()=>view.evaluate(v=>v.webContents.getZoomFactor());
  const visible=()=>win.evaluate(w=>w.isVisible()&&!w.isMinimized());
  const initialDpr=await studio.evaluate(()=>devicePixelRatio);
  try {
    await view.evaluate(v=>v.webContents.setZoomFactor(1.25));
    await expect.poll(zoom).toBeCloseTo(1.25,5);
    await expect.poll(()=>studio.evaluate(()=>devicePixelRatio)).toBeCloseTo(initialDpr*1.25/original,4);
    await ui('board-zoom').click();
    await studio.locator('.dsb-menu').getByText('适应全部',{exact:true}).click();
    await studio.mouse.move(1,1);
    let crop;
    await expect(async()=>{crop=await sample(color)}).toPass({timeout:5000,intervals:[300]});
    assert(await box.evaluate((iframe,r)=>[r.x,r.x+r.width-1].every(x=>
      [r.y,r.y+r.height-1].every(y=>document.elementFromPoint(x,y)===iframe)),crop));
    console.log('Zoom 1.25 live crop:',crop,color);
    // Wait out the successful capture's throttle before testing visibility exactly once.
    await new Promise(resolve=>setTimeout(resolve,300));
    try {
      await win.evaluate(w=>w.hide());
      await expect.poll(visible).toBe(false);
      await assert.rejects(shot(crop),/capture surface not visible/);
      assert.equal(await visible(),false);
    } finally {
      await win.evaluate(w=>w.show());
    }
    await expect.poll(visible).toBe(true);
    await expect(async()=>{
      const image=await shot(crop);
      assert.equal(image.source,'live');
      await verify(image.dataUrl,crop.width,crop.height,[color]);
    }).toPass({timeout:5000,intervals:[300]});
    await expect.poll(zoom).toBeCloseTo(1.25,5);
    console.log('PASS hidden window rejected, same live pixels after show');
  } finally {
    await view.evaluate((v,z)=>v.webContents.setZoomFactor(z),original);
    await view.dispose();
    await win.dispose();
  }
}
try {
  await mkdir(output,{recursive:true});
  const input=page.locator('.composer-input[contenteditable="true"]:visible');
  await input.fill('仅限会话，不应进入导出画布');
  await input.press('Tab');
  await ui('import').click();
  await ui('exchange-files').setInputFiles({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await expect(ui('exchange-summary')).toContainText('2 张画布');
  await ui('exchange-open').click();
  const maximize=page.locator('.work-panel-maximize');
  if(await maximize.getAttribute('aria-pressed')!=='true')await maximize.click();
  await expect.poll(()=>studio.evaluate(()=>innerWidth)).toBeGreaterThan(960);
  await ui('board-zoom').click();
  await studio.locator('.dsb-menu').getByText('适应全部',{exact:true}).click();
  await expect(sheet.locator('section')).toHaveCount(6);
  await ui('layer-band0').click();
  await expect(sheet.locator('[data-ds-selection="band0"]')).toHaveCount(1);
  await expect(studio.locator('.ws-toast')).toBeHidden({timeout:8000});
  await studio.mouse.move(1,1);
  const rect=await sample(colors[0]);
  await assert.rejects(shot(rect),/rate limited/);
  const b=await box.boundingBox();
  await studio.mouse.move(b.x+b.width/2,b.y+b.height/2);
  // A wheel delta is in view pixels; at fit zoom a fixed 320px can land the
  // 32px sample across a band boundary. Cross two scaled bands so the
  // selection outline around band zero is also outside the zoomed crop.
  await studio.mouse.wheel(0,Math.round(640*b.height/art.height));
  const top=()=>sheet.locator('section').first().evaluate(n=>-n.getBoundingClientRect().top);
  await expect.poll(top).toBeGreaterThan(100);
  const offset=await top();
  const n=Math.floor((offset+120)/320);
  assert(n>0&&n<colors.length);
  await studio.mouse.move(1,1);
  await studio.screenshot({path:file});
  await expect(async()=>{await sample(colors[n])}).toPass({timeout:3000,intervals:[300]});
  await assert.rejects(shot({...rect,width:0}),/invalid capture region/);
  await assert.rejects(shot({...rect,target:'chat'}),/invalid capture region/);
  assert.equal(await sheet.locator('section').first().evaluate(()=>typeof window.pluginBridge),'undefined');
  await expect(async()=>{await assert.rejects(shot({...rect,x:8000}),/outside viewport/)}).toPass({timeout:3000,intervals:[300]});
  const overlap=await Promise.allSettled([shot(rect),shot(rect)]);
  assert.equal(overlap.filter(v=>v.status==='fulfilled').length,1);
  assert.match(String(overlap.find(v=>v.status==='rejected').reason),/rate limited/);
  await checkZoomAndVisibility(colors[n]);
  await ui('layer-frame-long').click();
  await ui('export').click();
  const cdp=await studio.context().newCDPSession(studio);
  const dir=await mkdtemp(join(run.runRoot,'long-'));
  await cdp.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dir});
  await ui('exchange-format').selectOption('png');
  // Keep exercising the opaque host stitching path, not SVG fallback.
  await ui('exchange-export').getByLabel('保留透明背景').uncheck();
  await expect(ui('exchange-export')).toContainText('宿主截图');
  await ui('exchange-download').click();
  let name;
  await expect.poll(async()=>{
    const error=ui('exchange-export').getByRole('alert');
    if(await error.isVisible())throw Error(await error.innerText());
    name=(await readdir(dir)).find(n=>n.endsWith('.png'));return !!name;
  },{timeout:30000}).toBe(true);
  const data=await readFile(join(dir,name));
  await verify('data:image/png;base64,'+data.toString('base64'),248,1920,colors);
  await writeFile(join(output,'long-page.png'),data);
  await ui('exchange-close').click();
  await maximize.click();
  await expect(maximize).toHaveAttribute('aria-pressed','false');
  await expect(input).toContainText('仅限会话，不应进入导出画布');
  console.log(`PASS DS-05/46: ${offset}px scroll, live PNG before/after, viewport and child isolation, rate/overlap guard, all ${248*1920} long-page pixels match six bands`);
}finally{await run.close()}

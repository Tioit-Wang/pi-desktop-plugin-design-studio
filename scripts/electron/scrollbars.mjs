import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {expect} from '@playwright/test';
import {bootStudio} from './boot.mjs';
import {workbench} from './projects-ui.mjs';

const run=await bootStudio();
const {app,studio}=run, w=workbench(run);
const out='docs/reports/screens/';
const results=[];
const painted=()=>studio.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
try {
  await w.create('滚动与主题');
  await w.button('移出为独立窗口').click();
  await expect(w.button('停靠回工作面板')).toBeVisible();
  const win=await app.evaluateHandle(({BrowserWindow},url)=>BrowserWindow.getAllWindows().find(w=>w.contentView.children.some(v=>v.webContents?.getURL()===url)),studio.url());
  await win.evaluate(w=>{if(w.isMaximized())w.unmaximize();w.setContentSize(1320,740);w.focus()});
  await expect.poll(()=>studio.evaluate(()=>innerWidth)).toBeGreaterThan(1000);
  await w.ui('add-element').click();await w.ui('insert-heading').click();await w.saved();
  const inspector=w.ui('editor-inspector'), end=inspector.getByText('HTML 属性',{exact:true});
  await expect(end).toBeAttached();
  const viewport=await inspector.boundingBox();
  const {x,y,width,height}=viewport;
  const outside=()=>studio.mouse.move(3,3);
  const hover=()=>studio.mouse.move(x+width-16,y+height/2);
  const top=()=>inspector.evaluate(n=>n.scrollTop);
  const metrics=()=>inspector.evaluate(n=>({range:n.scrollHeight-n.clientHeight,overflowX:n.scrollWidth-n.clientWidth,gutter:n.offsetWidth-n.clientWidth,bar:getComputedStyle(n,'::-webkit-scrollbar').width,thumb:getComputedStyle(n,'::-webkit-scrollbar-thumb').backgroundColor,doc:[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]}));
  const take=async name=>{
    await painted();
    const image=await studio.screenshot({path:out+name+'.png',scale:'css'});
    // Read the gutter from the actual rendered PNG, not CSS pseudo-element values.
    console.log('captured',name);
    return app.evaluate(({nativeImage},{png,x,y,width,height})=>{
      const image=nativeImage.createFromDataURL('data:image/png;base64,'+png);
      const crop=image.crop({x:Math.round(x+width)-6,y:Math.round(y)+2,width:6,height:Math.floor(height)-4});
      const data=crop.toBitmap();
      return [...new Uint32Array(data.buffer,data.byteOffset,data.length/4)];
    },{png:image.toString('base64'),x,y,width,height});
  };
  const root=studio.locator('.ws-root');
  for(const theme of ['light','dark']){
    for(let i=0;i<3&&await root.getAttribute('data-theme')!==theme;i++)await w.button('切换工作台主题').click();
    await expect(root).toHaveAttribute('data-theme',theme);
    await expect(w.toast).toBeHidden({timeout:6000});
    await outside();await expect(inspector).not.toHaveAttribute('data-scrolling','');
    const idle=await metrics();console.log(theme,idle);
    assert(idle.range>0);assert.equal(idle.overflowX,0);assert.deepEqual(idle.doc,[0,0]);assert.equal(idle.bar,'6px');
    assert.equal(idle.thumb,'rgba(0, 0, 0, 0)');
    const before=await take(`scroll-${theme}-idle`);
    await hover();await painted();
    assert(await inspector.evaluate(el=>el.matches(':hover')));
    assert.notEqual((await metrics()).thumb,idle.thumb);
    const active=await take(`scroll-${theme}`);
    const changes=active.filter((pixel,i)=>pixel!==before[i]).length;
    assert(changes>60,`thumb not painted: ${changes}`);
    const zoom=await w.ui('board-stage').getAttribute('data-zoom');
    // Hit the painted thumb, not the track. Verify a held drag reaches an
    // intermediate position; a track click would page instead of dragging.
    const first=active.findIndex((pixel,i)=>pixel!==before[i]);
    const dragX=Math.round(x+width)-3, dragY=Math.round(y)+2+Math.floor(first/6)+12;
    await studio.mouse.move(dragX,dragY);
    await studio.mouse.down();
    let dragged;
    try {
      await studio.mouse.move(dragX,dragY+100,{steps:12});
      await expect.poll(top).toBeGreaterThan(100);
      dragged=await top();assert(dragged<idle.range/2);
      await studio.mouse.move(dragX,dragY-4,{steps:10});
      await expect.poll(top).toBe(0);
    } finally {await studio.mouse.up()}
    await hover();
    await studio.mouse.wheel(0,idle.range+500);
    await expect.poll(top).toBeGreaterThanOrEqual(idle.range-1);
    await expect(end).toBeInViewport();
    const bottom=await take(`scroll-${theme}-bottom`);
    const moved=active.filter((pixel,i)=>pixel!==bottom[i]).length;
    assert(moved>60,`thumb did not move: ${moved}`);
    await studio.mouse.wheel(0,-idle.range-500);await expect.poll(top).toBe(0);
    await outside();await expect(inspector).not.toHaveAttribute('data-scrolling','');
    await expect.poll(async()=>(await metrics()).thumb).toBe(idle.thumb);
    await expect(w.ui('board-stage')).toHaveAttribute('data-zoom',zoom);
    assert.equal((await metrics()).gutter,idle.gutter);
    // Keyboard-only focus, with pointer parked outside the inspector.
    const controls=inspector.locator('button:enabled:visible,input:enabled:visible,select:enabled:visible,textarea:enabled:visible');
    await controls.first().focus();await studio.keyboard.press('Tab');
    assert(await inspector.evaluate(el=>el.contains(document.activeElement)&&!el.matches(':hover')));
    await expect(inspector).not.toHaveAttribute('data-scrolling','');
    const focus=await take(`scroll-${theme}-focus`);
    const focusPixels=focus.filter((pixel,i)=>pixel!==before[i]).length;
    assert(focusPixels>60,'keyboard focus did not reveal the thumb');
    await w.button('切换工作台主题').focus();
    await expect.poll(async()=>(await metrics()).thumb).toBe(idle.thumb);
    assert.equal(await top(),0);
    await expect(w.ui('board-stage')).toHaveAttribute('data-zoom',zoom);
    results.push({theme,viewport,idle,changes,moved,dragged,focusPixels});
  }
  await w.button('停靠回工作面板').click();await expect(w.button('移出为独立窗口')).toBeVisible();
  await win.dispose();
  await w.ui('resources').click();
  const panel=w.ui('components-panel');
  await panel.getByLabel('浏览组件库').selectOption({index:0});
  await expect(panel.getByText(/此库还没有组件/)).toBeInViewport();
  assert.deepEqual(await panel.evaluate(n=>[n.scrollHeight-n.clientHeight,n.scrollWidth-n.clientWidth,n.offsetWidth-n.clientWidth]),[0,0,0]);
  await studio.screenshot({path:out+'scroll-short.png',scale:'css'});
  writeFileSync('docs/reports/scrollbars.json',JSON.stringify({time:new Date(),command:'node scripts/electron/scrollbars.mjs',results,shortPanelOverflow:[0,0]},null,2));
  console.log('PASS DS-21: native light/dark thumb pixels, top/bottom, scroll isolation, zero short-content gutter',results.map(r=>[r.changes,r.moved]));
} catch(e){ console.error(e);throw e }
finally{if(await w.button('停靠回工作面板').isVisible().catch(()=>false))await w.button('停靠回工作面板').click({timeout:3000}).catch(()=>{});await run.close()}

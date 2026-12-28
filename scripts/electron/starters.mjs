// node scripts/electron/starters.mjs — isolated, installed as a built-in; no mock bridge.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, expect } from '@playwright/test';
import { isolatedWindowArgs, resolveElectronBinary } from '../../../host-design-studio/scripts/e2e/boot.mjs';
import { bootStudio, openStudio } from './boot.mjs';
import { workbench, dataRoot, tree, verifyFiles, board, frameFile, text, local, json } from './projects-ui.mjs';
import { journeys } from './starter-journeys.mjs';
import { guide, editButton } from './starter-kits.mjs';
import { inventory } from './starter-inventory.mjs';

const out = process.argv[2] || 'docs/reports/prototype-flows/starters';
mkdirSync(out, {recursive:true});
const starters = [['landing','企业落地页','lp-start'], ['mobile','手机软件（手机参考）','mb-start'], ['admin','企业中台','ad-start']];
const run = await bootStudio();
const {app,studio,page} = run;
const w = workbench(run);
const entry = studio.url().split(/[?#]/)[0];
const errors = [], remote = [];
studio.on('pageerror', e => errors.push(e.message));
studio.on('request', r => { if (/^https?:/.test(r.url())) remote.push(r.url()); });
const settle = () => studio.evaluate(async () => {
  await document.fonts.ready;
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))));
});
async function shot(label, target=studio) {
  await settle();
  const image = await target.screenshot({path:join(out,`${label}.png`), animations:'disabled', scale:'css'});
  assert(image.length>4000, `Unexpectedly small ${label} screenshot`);
  console.log('PNG', label, image.length);
  return image;
}
async function widen({page,app,studio}) {
  const win=await app.browserWindow(page);
  try {
    await win.evaluate(w=>{if(w.isMaximized())w.unmaximize()});
    await expect.poll(()=>win.evaluate(w=>w.isMaximized())).toBe(false);
    await win.evaluate(w=>{w.setContentSize(2020,1100);w.focus()});
    await expect.poll(()=>studio.evaluate(()=>innerWidth)).toBe(1570);
    await expect(page.locator('.sidebar')).toHaveCount(0);
    await expect(page.locator('.composer-input')).toBeEditable();
    await expect.poll(()=>page.locator('.main-pane').evaluate(el=>el.clientWidth)).toBe(450);
    await expect(page.locator('.work-panel-maximize')).not.toHaveAttribute('aria-pressed','true');
    await expect.poll(()=>studio.evaluate(()=>innerWidth)).toBeGreaterThan(1300);
  } finally {await win.dispose()}
}
async function stop(electron) {
  const child=electron.process();
  if(child.exitCode!==null || child.signalCode!==null)return;
  const exit=once(child,'exit'), timer=setTimeout(()=>child.kill('SIGKILL'),8000);
  try {await Promise.race([electron.close(),exit])} finally {await exit;clearTimeout(timer)}
}
async function verifyArt(body, label) {
  await expect(body).toBeVisible();
  const metrics=await body.evaluate(async el=>{
    await document.fonts.ready;
    await Promise.all(Array.from(document.images,img=>img.decode()));
    const d=document.documentElement;
    return {width:innerWidth,height:innerHeight,overflowX:d.scrollWidth-d.clientWidth,overflowY:d.scrollHeight-d.clientHeight,
      images:document.images.length,chars:el.innerText.trim().length,raw:/\{\{[^}]+\}\}/.test(el.innerText),
      broken:Array.from(document.images).some(img=>!img.naturalWidth)};
  });
  assert.equal(metrics.overflowX,0,`${label} horizontal overflow`);
  assert(!metrics.raw && !metrics.broken && metrics.chars>8,`${label} incomplete rendering: ${JSON.stringify(metrics)}`);
  console.log('Rendered',label,JSON.stringify(metrics));
}
async function homeScreens() {
  const cards=studio.locator('article[data-demo="true"]');
  await expect(w.ui('project-card').locator('strong')).toHaveText(starters.map(d=>d[1]));
  await expect(cards).toHaveCount(3);
  const rows=await cards.evaluateAll(cards=>cards.map(c=>c.offsetTop));
  assert.equal(new Set(rows).size,1,'three cards on a desktop row');
  for(const [key,,start] of starters) {
    const cover=studio.locator(`[data-project-id="demo-${key}"] iframe`);
    await expect(cover).toHaveCount(key==='mobile'?3:1);
    await expect(cover.first()).toHaveAttribute('sandbox','');
    await expect(cover.first().contentFrame().locator(`[data-ds-id="${start}"]`)).toBeAttached();
    for(let i=0;i<await cover.count();i++)await verifyArt(cover.nth(i).contentFrame().locator('body'),`cover-${key}-${i}`);
  }
  const main=studio.locator('.dsh-home main');
  await shot('home-wide');
  const win=await app.browserWindow(page);
  try {await win.evaluate(w=>w.setContentSize(1680,760))} finally {await win.dispose()}
  await expect.poll(()=>main.evaluate(n=>n.scrollHeight-n.clientHeight)).toBeGreaterThan(0);
  const theme=studio.locator('.ws-root');
  for(const mode of ['dark','light']) {
    for(let i=0;i<3 && await theme.getAttribute('data-theme')!==mode;i++)await w.button('切换主题').click();
    await expect(theme).toHaveAttribute('data-theme',mode);
    await expect(w.toast).toBeHidden({timeout:6000});
    await studio.mouse.move(4,4);
    await expect(main).not.toHaveAttribute('data-scrolling','');
    const box=await main.boundingBox();
    const metrics=await main.evaluate(n=>({range:n.scrollHeight-n.clientHeight,x:n.scrollWidth-n.clientWidth,
      root:[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight],thumb:getComputedStyle(n,'::-webkit-scrollbar-thumb').backgroundColor}));
    assert.deepEqual(metrics.root,[0,0]);assert.equal(metrics.x,0);assert(metrics.range>0);
    assert.equal(metrics.thumb,'rgba(0, 0, 0, 0)');
    const pixels=async label=>{
      const png=await shot(label);
      return app.evaluate(({nativeImage},{png,box})=>{
        const crop=nativeImage.createFromDataURL('data:image/png;base64,'+png).crop({x:Math.round(box.x+box.width)-6,y:Math.round(box.y)+2,width:6,height:Math.floor(box.height)-4});
        const data=crop.toBitmap();return [...new Uint32Array(data.buffer,data.byteOffset,data.length/4)];
      },{png:png.toString('base64'),box});
    };
    const idle=await pixels(`home-${mode}`);
    await studio.mouse.move(box.x+box.width-16,box.y+100);
    await expect.poll(()=>main.evaluate(n=>n.matches(':hover'))).toBe(true);
    const top=await pixels(`home-${mode}-hover`);
    await studio.mouse.wheel(0,metrics.range+500);
    await expect.poll(()=>main.evaluate(n=>n.scrollTop)).toBeGreaterThanOrEqual(metrics.range-1);
    await expect(studio.locator('.dsh-template').last()).toBeInViewport();
    const bottom=await pixels(`home-${mode}-bottom`);
    const delta=(a,b)=>a.filter((v,i)=>v!==b[i]).length;
    console.log('Home scroll',mode,metrics,'revealed',delta(idle,top),'moved',delta(top,bottom));
    assert(delta(idle,top)>50 && delta(top,bottom)>50);
    await studio.mouse.wheel(0,-metrics.range-500);
    await expect.poll(()=>main.evaluate(n=>n.scrollTop)).toBe(0);
  }
}
let second;
try {
  const manifest=JSON.parse(readFileSync(fileURLToPath(new URL('../manifest.json',entry)),'utf8'));
  assert.equal(manifest.version,json(new URL('../../manifest.json',import.meta.url)).version);
  console.log('Built-in',manifest.id,manifest.version,entry, await app.evaluate(()=>({electron:process.versions.electron,chrome:process.versions.chrome})));
  const roots=join(dataRoot(run),'projects');
  assert.deepEqual(readdirSync(roots).sort(),starters.map(([key])=>`demo-${key}`).sort());
  assert.deepEqual(readdirSync(run.projectPath),[]);
  await widen(run);
  await homeScreens();
  await widen(run);
  await expect.poll(()=>studio.evaluate(()=>innerHeight)).toBeGreaterThan(900);
  for(const [key,title,start] of starters){
    const dir=local(run,title), meta=verifyFiles(dir), initial=tree(dir);
    assert.equal(meta.id,`demo-${key}`);assert.equal(meta.revision,0);
    inventory(dir,key,out);
    const f=board(dir).frames[0], flows=json(join(dir,meta.flows));
    console.log('Project',meta.id,meta.boards.length,'boards',flows.map(f=>f.name),Object.keys(initial).length,'files');
    await w.open(title);
    await expect(w.active).toHaveAttribute('data-frame-id',f.id);
    await expect(w.sheet.locator(`[data-ds-id="${start}"]`)).toBeAttached();
    await w.ui('board-zoom').click();await studio.locator('.dsb-menu').getByText('适应全部',{exact:true}).click();
    await verifyArt(w.sheet.locator('body'),`${key}-design`);
    await shot(`${key}-board`);
    await w.ui('mode-preview').click();
    const flow=studio.getByLabel('预览流程');
    await expect(flow.locator('option')).toHaveText(flows.map(f=>f.name));
    const layer=studio.locator('.dsp-layer iframe').last();
    const body=layer.contentFrame().locator('body');
    const el=id=>layer.contentFrame().locator(`[data-ds-id="${id}"]`);
    async function screen(id,label){
      await expect(layer).toHaveAttribute('data-testid',`prototype-frame-${id}`);
      await expect(layer).toBeVisible();
      await layer.evaluate(async n=>{await Promise.all(n.getAnimations().map(a=>a.finished.catch(()=>{})))});
      await verifyArt(body,`${key}-${label}`);
      await shot(`${key}-${label}`,studio.locator('.dsp-device'));
    }
    await screen(flows[0].start,'start');
    await expect(el(start)).toBeVisible();
    await guide({key,el,body,flow,screen,studio,first:flows[0]});
    await journeys[key]({screen,el,body,flow,studio,click:async id=>{await el(id).click();console.log('clicked',id)}});
    for(const {id,start} of flows){
      await flow.selectOption(id);await w.button('重新开始').click();
      await expect(layer).toHaveAttribute('data-testid',`prototype-frame-${start}`);
      await expect(w.button('返回上页')).toBeDisabled();
      await verifyArt(body,`${key}/${id}`);
    }
    await w.button('返回设计').click();
    await expect(w.active).toHaveAttribute('data-frame-id',flows.at(-1).start);
    await w.home();
    assert.deepEqual(tree(dir),initial,'preview should not edit source files');
  }
  // Only mutate after the read-only journeys and their disk checks have passed.
  for(const [key,title,start] of starters.filter(([key])=>key!=='mobile')) {
    const dir=local(run,title);
    await w.open(title);
    if(!await studio.locator('.de-layers').isVisible()) await w.ui('layers').click();
    await studio.getByLabel('当前画板',{exact:true}).selectOption(board(dir).id);
    await editButton(w,key,board(dir).frames[0].id,start,shot);
    await w.saved();
    const html=text(frameFile(dir,board(dir).frames[0].id));
    assert.match(html,/验收副本/);verifyFiles(dir);
    await w.home();
  }
  const [landing,mobile,admin]=starters.map(d=>d[1]);
  await w.open(landing);
  await expect(w.active).toHaveAttribute('data-frame-id','lp-home');
  await expect(w.sheet.locator('[data-ds-id="lp-start"]')).toHaveText('验收副本');
  await w.ui('add-text').click();
  const inserted=w.sheet.getByText('双击编辑文字',{exact:true});
  await expect(inserted).toHaveCount(1);
  await w.ui('undo').click();await expect(inserted).toHaveCount(0);
  await w.ui('redo').click();await expect(inserted).toHaveCount(1);
  await w.ui('save').click();await w.saved();
  const site=local(run,landing), file=frameFile(site,board(site).frames[0].id);
  assert.match(text(file),/双击编辑文字/);verifyFiles(site);
  await w.home();
  await w.action(mobile,'删除项目');await w.button('移入回收站').click();
  await expect.poll(()=>verifyFiles(local(run,mobile)).archived).toBe(true);
  await w.forget(admin);
  await expect(w.ui('project-card')).toHaveCount(1);
  const files=tree(roots);
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  await stop(app);
  const {appDir,electronBinary}=resolveElectronBinary();
  second=await _electron.launch({executablePath:electronBinary,cwd:appDir,args:[...isolatedWindowArgs(join(run.runRoot,'profile')),'.'],env:run.env,timeout:60000});
  const again={...run,app:second,...await openStudio(second,run.sessionId,entry)};
  await widen(again);
  const u=workbench(again);
  await expect(u.ui('project-card').locator('strong')).toHaveText([landing]);
  assert.deepEqual(tree(roots),files,'restart changed user files');
  await u.open(landing);await expect(u.sheet.getByText('双击编辑文字',{exact:true})).toHaveCount(1);
  await u.home();await u.button('回收站').click();
  await expect(u.ui('project-card').locator('strong')).toHaveText([mobile]);
  await u.button('恢复项目',u.card(mobile)).click();await u.button('我的项目').click();
  await expect(u.card(mobile)).toBeVisible();await expect(u.card(admin)).toHaveCount(0);
  assert.deepEqual(readdirSync(run.projectPath),[]);
  console.log('PASS: three real projects, live covers, light/dark thumb pixels, journeys, edit/undo/redo, isolated disk writes, process restart, restore and forgotten project');
} catch(e) {
  if(!studio.isClosed())await shot('failure').catch(()=>{});
  throw e;
} finally {try{if(second)await stop(second)}finally{await run.close()}}

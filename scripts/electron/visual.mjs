import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { bootStudio } from './boot.mjs';

// Compare only a canvas interior. The app's own chrome and other frames must
// remain outside that comparison, including at non-integral board zoom.
const run=await bootStudio();
const {page,studio,app}=run;
const ui=id=>studio.getByTestId(id);
const button=name=>studio.getByRole('button',{name,exact:true});
const root='docs/reports/screens';
const settle=()=>studio.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
async function save(name){
  await studio.mouse.move(2,2);
  await expect(studio.locator('.ws-toast')).toBeHidden({timeout:8000});
  await settle();
  return studio.screenshot({path:`${root}/${name}.png`});
}
async function compare(before,after,clip){
  return studio.evaluate(async ({a,b,clip})=>{
    async function data(src){
      const img=new Image();img.src='data:image/png;base64,'+src;await img.decode();
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
      const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
      const scale=img.width/innerWidth;
      const crop=ctx.getImageData(...[clip.x+5,clip.y+5,clip.width-10,clip.height-10].map(v=>Math.round(v*scale)));
      return new Uint32Array(crop.data.buffer);
    }
    const [left,right]=await Promise.all([data(a),data(b)]);
    let changed=0;for(let i=0;i<left.length;i++)if(left[i]!==right[i])changed++;
    return {changed,total:left.length};
  },{a:before.toString('base64'),b:after.toString('base64'),clip});
}
try{
  await mkdir(root,{recursive:true});
  const window=await app.browserWindow(page);
  await window.evaluate(w=>{if(w.isMaximized())w.unmaximize();w.setContentSize(1830,1100)});
  await window.dispose();
  const expand=page.locator('.work-panel-maximize');
  if(await expand.getAttribute('aria-pressed')!=='true')await expand.click();
  await expect.poll(()=>studio.evaluate(()=>innerWidth)).toBeGreaterThan(1300);
  await button('模板中心').click();
  await expect(studio.locator('.dsh-template')).toHaveCount(8);
  await expect(studio.locator('.dsh-template').first().frameLocator('iframe').locator('h1')).toHaveText('手心的一点暖');
  await save('gallery');
  await studio.locator('.dsh-template').filter({hasText:'山形器物'}).click();
  await ui('create-project').click();
  const frames=ui('board-stage').locator('.dsb-frame');
  await expect(frames).toHaveCount(3);
  await ui('board-zoom').click();await studio.locator('.dsb-menu').getByText('适应全部',{exact:true}).click();
  const first=frames.first().frameLocator('iframe');
  const second=frames.nth(1).frameLocator('iframe');
  const target=first.locator('[data-ds-id="view"]');
  await expect(target).toContainText('查看器物');
  await expect(second.locator('h2').first()).toContainText('赤陶马克杯');
  await ui('layer-view').click();
  const field=ui('editor-inspector').getByLabel('文本内容',{exact:true});
  const original=await field.inputValue();
  await expect(first.locator('[data-ds-selection="view"]')).toBeVisible();
  // A host following the OS may already start dark. Select light explicitly.
  await button('切换工作台主题').click();
  await button('切换工作台主题').click();
  await expect(studio.locator('.ws-root')).toHaveAttribute('data-theme','light');
  const before=await save('studio');
  const clips=await Promise.all([0,1].map(n=>frames.nth(n).locator('iframe').boundingBox()));
  for(const c of clips)assert(c&&c.width>180&&c.height>350);
  const edit='探索秋季限定系列　→';
  await field.fill(edit);await field.press('Control+Enter');
  await expect(target).toHaveText(edit);await expect(studio.locator('.ws-save')).toHaveText('已保存');
  await expect(first.locator('[data-ds-selection="view"]')).toBeVisible();
  const after=await save('studio-edited');
  const targetDiff=await compare(before,after,clips[0]);
  const siblingDiff=await compare(before,after,clips[1]);
  assert(targetDiff.changed>50&&targetDiff.changed<targetDiff.total*.12,JSON.stringify(targetDiff));
  assert.equal(siblingDiff.changed,0,'unrelated canvas changed');
  await button('切换工作台主题').click();
  await button('切换工作台主题').click();
  await expect(studio.locator('.ws-root')).toHaveAttribute('data-theme','dark');
  const dark=await save('studio-dark');
  const themeDiff=await compare(after,dark,clips[0]);
  assert.equal(themeDiff.changed,0,'editor theme leaked into page');
  await ui('undo').click();await expect(target).toHaveText(original);
  await expect(first.locator('[data-ds-selection="view"]')).toBeVisible();
  const undo=await save('studio-undo');
  const restored=await compare(before,undo,clips[0]);
  assert.equal(restored.changed,0,'undo must restore original raster');
  await ui('redo').click();await expect(target).toHaveText(edit);
  await ui('save').click();await expect(studio.locator('.ws-save')).toHaveText('已保存');
  await ui('home').click();await studio.reload();
  await button('打开 山形器物 · 移动商店').click();
  await expect(target).toHaveText(edit);await expect(second.locator('h2').first()).toContainText('赤陶马克杯');
  const result={time:new Date().toISOString(),command:'node scripts/electron/visual.mjs',targetDiff,siblingDiff,themeDiff,restored,reopened:true};
  await writeFile('docs/reports/visual.json',JSON.stringify(result,null,2));
  console.log('PASS DS-07/21/23/35/51 visual roundtrip',result);
} finally {await run.close()}

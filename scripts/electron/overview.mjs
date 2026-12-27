import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { bootStudio } from './boot.mjs';

const out = 'docs/reports/overview';
mkdirSync(out, {recursive:true});
const run = await bootStudio();
const {app, page, studio} = run;
const win = await app.browserWindow(page);
const stage = studio.getByTestId('board-stage');
const results = [];
try {
  await win.evaluate(w => { if (w.isMaximized()) w.unmaximize() });
  await expect.poll(()=>win.evaluate(w=>w.isMaximized())).toBe(false);
  await win.evaluate(w=>{w.setContentSize(1800,1020);w.focus()});
  await expect(page.locator('.sidebar')).toHaveCount(0);
  await expect(page.locator('.composer-input')).toBeEditable();
  await expect.poll(()=>page.locator('.main-pane').evaluate(el=>el.clientWidth)).toBe(450);
  await expect.poll(()=>studio.evaluate(()=>innerWidth)).toBe(1350);
  for (const [key,count] of [['mobile',6],['landing',3],['admin',3]]) {
    await studio.locator(`[data-project-id="demo-${key}"]`).getByRole('button',{name:/^打开 /}).first().click();
    await expect(stage.locator('.dsb-sheet iframe')).toHaveCount(count);
    for (const frame of await stage.locator('.dsb-sheet iframe').all()) {
      await frame.contentFrame().locator('[data-ds-id]').first().waitFor({state:'attached'});
    }
    await studio.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    const metrics = await stage.evaluate(el=>{
      const rects = [...el.querySelectorAll('.dsb-frame,.dsb-title,.dsb-section-label,.dsb-item:not(.dsb-section):not(.dsb-arrow)')].map(n=>{
        const {left,top,right,bottom}=n.getBoundingClientRect();
        return {id:n.dataset.testid||n.textContent.slice(0,28),left,top,right,bottom};
      });
      const collisions=[];
      for(const [i,a] of rects.entries()) for(const b of rects.slice(i+1)) {
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1) collisions.push([a.id,b.id]);
      }
      const text=[...el.querySelectorAll('.dsb-copy')].map(n=>({id:n.parentElement.dataset.testid,overflow:n.scrollHeight-n.clientHeight,font:parseFloat(getComputedStyle(n).fontSize)*Number(el.dataset.zoom)}));
      return {zoom:Number(el.dataset.zoom),rects,collisions,text};
    });
    results.push({key,...metrics});
    writeFileSync(join(out,'bounds.json'),JSON.stringify(results,null,2));
    await studio.screenshot({path:join(out,key+'.png'),scale:'css',animations:'disabled'});
    if(key==='mobile') {
      await page.screenshot({path:join(out,'host.png'),scale:'css'});
    }
    console.log(key,metrics.zoom,metrics.collisions,metrics.text.filter(t=>t.overflow>1));
    await studio.getByTestId('board-zoom').click();
    await studio.locator('.dsb-menu').getByText('适应全部',{exact:true}).click();
    await studio.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.equal(Number(await stage.getAttribute('data-zoom')),metrics.zoom,`${key} first open must fit`);
    if (key==='landing') {
      await studio.getByTestId('mode-preview').click();
      const layer=studio.getByTestId('prototype-frame-lp-home');
      const button=layer.contentFrame().locator('[data-ds-id="lp-learn"]');
      await expect(button).toBeVisible();
      const box=await layer.boundingBox();
      const [x,y]=await button.evaluate(n=>{
        const r=n.getBoundingClientRect();
        return [(r.x+r.width/2)/innerWidth,(r.y+r.height/2)/innerHeight];
      });
      assert(box && box.width<1440 && x>0 && x<1 && y>0 && y<1);
      await studio.mouse.click(box.x+box.width*x,box.y+box.height*y);
      await expect(studio.getByTestId('prototype-frame-lp-kit-a')).toBeVisible();
      await studio.getByRole('button',{name:'返回设计',exact:true}).click();
    }
    await studio.getByTestId('home').click();
  }
  for(const {key,collisions,text} of results){
    assert.deepEqual(collisions,[],key);
    assert(text.every(t=>t.font>=10),key);
    assert.deepEqual(text.filter(t=>t.overflow>1),[],key);
  }
  console.log('PASS overview: natural dock, live frames, initial fit, no overlap or clipped annotations');
} finally {await win.dispose();await run.close()}

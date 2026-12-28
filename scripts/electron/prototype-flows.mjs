// Real built-in plugin: use the project's serialized flow definitions as the oracle.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { bootStudio } from './boot.mjs';
import { dataRoot, json, tree, verifyFiles } from './projects-ui.mjs';

const out=process.argv[2] || 'docs/reports/prototype-flows';
mkdirSync(out,{recursive:true});
const run=await bootStudio();
const {studio,app,page}=run, win=await app.browserWindow(page);
const ui=id=>studio.getByTestId(id), button=name=>studio.getByRole('button',{name,exact:true});
const results=[], issues=[];
try {
  await win.evaluate(w=>{if(w.isMaximized())w.unmaximize()});
  await expect.poll(()=>win.evaluate(w=>w.isMaximized())).toBe(false);
  await win.evaluate(w=>w.setContentSize(1800,1020));
  await expect.poll(()=>studio.evaluate(()=>innerWidth)).toBe(1350);
  for(const key of ['mobile','admin','landing']){
    const dir=join(dataRoot(run),'projects','demo-'+key), meta=verifyFiles(dir), initial=tree(dir);
    const flows=json(join(dir,meta.flows)), links=json(join(dir,meta.links));
    const boards=meta.boards.map(b=>json(join(dir,b.path)));
    await studio.locator(`[data-project-id="demo-${key}"]`).getByRole('button',{name:/^打开 /}).first().click();
    await ui('mode-prototype').click();
    const selector=studio.getByLabel('当前画板',{exact:true}), current=studio.getByLabel('当前流程',{exact:true});
    const shot=label=>studio.screenshot({path:join(out,`${key}-${label}.png`),animations:'disabled',scale:'css'});
    for(const [i,b] of boards.entries()){
      if(i) await selector.selectOption(b.id);
      await expect(ui('frame-'+b.frames[0].id)).toBeAttached();
      const wires=await ui('board-stage').locator('[data-testid^="wire-"]').evaluateAll(ns=>ns.map(n=>n.dataset.testid.slice(5)).sort());
      const expected=links.filter(l=>b.frames.some(f=>f.id===l.from)&&['navigate','overlay'].includes(l.action)).map(l=>l.id).sort();
      const missing=await ui('board-stage').getByText('目标缺失',{exact:true}).count();
      console.log(key,b.id,'wires',wires.length,'expected',expected.length,'missing',missing);
      if(missing||JSON.stringify(expected)!==JSON.stringify(wires))issues.push({board:b.id,missing,expected:expected.length,actual:wires.length});
      if(!i)await shot('prototype');
      const overlap=await studio.locator('.dsb-wire').evaluateAll(nodes=>{
        const boxes=nodes.map(n=>n.getBoundingClientRect());
        return boxes.filter((a,i)=>boxes.slice(i+1).some(r=>Math.min(a.right,r.right)>Math.max(a.left,r.left) && Math.min(a.bottom,r.bottom)>Math.max(a.top,r.top))).length;
      });
      console.log('control overlaps',b.id,overlap);
      assert.equal(overlap,0,`Overlapping route controls: ${b.id}`);
      const bundles=studio.locator('.dsb-bundle');
      for(const bundle of await bundles.all()){
        const count=Number(await bundle.innerText());
        await bundle.click({timeout:4000});
        await expect(studio.locator('.dsb-routes > div')).toHaveCount(count);
        await studio.getByTitle('关闭连线列表').click();
        await expect(studio.locator('.dsb-routes')).toHaveCount(0);
      }
      console.log('opened route groups',b.id,await bundles.count());
      for(const frame of b.frames){
        await ui('layer-frame-'+frame.id).click();
        await expect(ui('frame-'+frame.id)).toHaveClass(/dsb-selected/);
        const rows=ui('prototype-link');
        await expect(rows).toHaveCount(links.filter(l=>l.from===frame.id).length);
        await expect(rows.filter({hasText:'断开的交互'})).toHaveCount(0);
      }
    }
    await selector.selectOption(boards[0].id);
    for(const [i,flow] of flows.entries()){
      await current.selectOption(flow.id);
      await expect(studio.getByLabel('启动画布')).toHaveValue(flow.start);
      if(!await ui('frame-'+flow.start).evaluateAll(nodes=>nodes.some(n=>n.classList.contains('dsb-selected'))))issues.push({start:flow.start,flow:flow.id});
      if(i%2) await ui('mode-preview').click();else await button('播放流程').click();
      const preview=studio.getByLabel('预览流程');
      await expect(preview).toHaveValue(flow.id);
      await expect(studio.getByLabel('预览设备')).toHaveValue(flow.device||'frame');
      await expect(ui('prototype-frame-'+flow.start)).toBeVisible();
      await button('重新开始').click();
      await expect(button('返回上页')).toBeDisabled();
      await expect(ui('prototype-frame-'+flow.start).contentFrame().locator('[data-ds-id]').first()).toBeAttached();
      if(!i)await shot('preview');
      const next=flows[(i+1)%flows.length];
      await preview.selectOption(next.id);
      await expect(ui('prototype-frame-'+next.start)).toBeVisible();
      await button('返回设计').click();await ui('mode-prototype').click();
      await expect(current).toHaveValue(next.id);
      if(!await ui('frame-'+next.start).evaluateAll(ns=>ns.some(n=>n.classList.contains('dsb-selected'))))issues.push({return:next.start,flow:next.id});
      results.push({key,id:flow.id,start:flow.start,device:flow.device,next:next.id});
    }
    await ui('home').click();assert.deepEqual(tree(dir),initial);
  }
  writeFileSync(join(out,'result.json'),JSON.stringify({results,issues},null,2));
  assert.equal(results.length,14);assert.deepEqual(issues,[]);
  console.log('PASS 11 boards, 14 flows, device, restart, reverse selection, unchanged project files');
} finally {await win.dispose();await run.close()}

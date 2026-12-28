import {expect} from '@playwright/test';

// Use real trusted pointer/keyboard events: the prototype intentionally ignores synthetic DOM events.
async function landing({screen,click,el,flow,body,studio}) {
  await click('lp-nav-scenes');
  await expect.poll(()=>body.evaluate(()=>window.scrollY)).toBeGreaterThan(100);
  await expect(el('lp-home-scenes')).toBeInViewport();
  const shots=el('lp-home-scenes').locator('img[src^="data:image/webp"]');
  await expect(shots).toHaveCount(3);
  await expect.poll(()=>shots.evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().bottom<=innerHeight))).toBe(true);
  await screen('lp-home','applications');
  await click('lp-nav-brand');await expect.poll(()=>body.evaluate(()=>scrollY)).toBe(0);
  await body.hover();await studio.mouse.wheel(0,5000);
  await expect(el('lp-foot-product')).toBeInViewport();
  await click('lp-foot-product');
  await screen('lp-product','product');
  await click('lp-model-long');
  await expect(el('lp-model-long')).toHaveAttribute('aria-pressed','true');
  await expect(el('lp-model-std')).toHaveAttribute('aria-pressed','false');
  await screen('lp-product','long');
  await click('lp-product-book');
  await screen('lp-book','form');
  await click('lp-book-submit');await expect(el('lp-form-alert')).toBeVisible();
  await el('lp-field-name').fill('张工');
  await expect(el('lp-form-alert')).toBeHidden();
  await click('lp-book-submit');await expect(el('lp-form-alert')).toBeVisible();
  await screen('lp-book','error');
  await el('lp-field-phone').locator('input').fill('   ');
  await click('lp-book-submit');await expect(el('lp-form-alert')).toBeVisible();
  await el('lp-field-phone').locator('input').fill('010 5555 0101');
  await el('lp-field-company').fill('北岸设计实验室');
  await el('lp-field-note').fill('测试产线 A');
  await click('lp-slot-thu');await el('lp-field-consent').getByRole('switch').check();await click('lp-book-submit');
  await screen('lp-success','success');
  for(const [row,value] of [[1,'张工'],[2,'北岸设计实验室'],[3,'010 5555 0101'],[5,'周四 14:00'],[6,'测试产线 A']])await expect(el(`lp-r-${row}`)).toContainText(value);
  await click('lp-success-back');await expect(el('lp-field-note')).toHaveValue('测试产线 A');
  await click('lp-book-back');await expect(el('lp-start')).toBeVisible();
  await flow.selectOption('lp-flow-phone');
  await expect.poll(()=>body.evaluate(()=>innerWidth)).toBe(390);
  await screen('lp-home','responsive');
  await click('lp-learn');await screen('lp-kit-a','phone-kit-a');
  await click('lp-kit-next');await screen('lp-kit-b','phone-kit-b');
  await click('lp-kit-prev');await expect(el('lp-kit-next')).toBeVisible();
  await studio.getByRole('button',{name:'重新开始',exact:true}).click();
  await click('lp-start');await expect(el('lp-field-name')).toHaveValue('');
  await screen('lp-book','responsive-form');
}

async function mobile({screen,click,el,flow,body,studio}) {
  const bound=key=>body.locator(`[data-ds-bind="${key}"]`).first();
  const posters=body.locator('img[src^="data:image/webp"]');
  await expect(posters).toHaveCount(3);
  await el('mb-start').hover();await studio.mouse.wheel(0,800);
  await expect.poll(()=>body.evaluate(()=>document.documentElement.scrollHeight-innerHeight-scrollY)).toBeLessThanOrEqual(1);
  await expect(el('mb-fav-market')).toBeInViewport();
  await click('mb-fav-photo');await expect(el('mb-fav-photo-on')).toBeVisible();
  await screen('mb-f-discover','hotlist');
  await click('mb-fav-photo');await expect(el('mb-fav-photo-off')).toBeVisible();
  await studio.mouse.wheel(0,-800);await expect.poll(()=>body.evaluate(()=>scrollY)).toBe(0);
  await click('mb-tab-filter');await screen('mb-f-filter','filter');
  await studio.keyboard.press('Escape');await expect(studio.getByTestId('prototype-mask')).toHaveCount(0);
  await click('mb-tab-filter');await screen('mb-f-filter','filter-reopened');
  await click('mb-fc-live');await expect(bound('filter.count')).toHaveText('6');
  await click('mb-fd-huangpu');await click('mb-ff-night');
  await expect(bound('filter.count')).toHaveText('6');
  await click('mb-filter-done');await expect(studio.getByTestId('prototype-mask')).toHaveCount(0);
  await expect(bound('filter.count')).toHaveText('6');
  await click('mb-cat-all');await expect(bound('filter.count')).toHaveText('24');
  await click('mb-start');await screen('mb-f-detail','detail');
  const saved=el('mb-detail-fav').locator('[data-ds-if="fav.night"]');
  await expect(saved).toBeVisible();await click('mb-detail-fav');await expect(saved).toBeHidden();
  await click('mb-book');await click('mb-slot-sun');
  await expect(bound('order.slotLabel')).toHaveText('周日 19:30');
  for(const n of [1,1,2,3,4,5,6,6]){
    await click(n===1?'mb-minus':'mb-plus');
    await expect(bound('order.qty')).toHaveText(String(n));
    await expect(bound('order.total')).toHaveText(String(68*n));
  }
  await el('mb-name').fill('林北岸');await el('mb-phone').fill('13900000123');
  await screen('mb-f-book','booking');await click('mb-confirm');
  await screen('mb-f-success','success');
  for(const [key,value] of Object.entries({name:'林北岸',slotLabel:'周日 19:30',qty:'6',total:'408'}))await expect(bound('order.'+key)).toHaveText(value);
  await click('mb-goto-tickets');await screen('mb-f-tickets','tickets');
  await expect(el('mb-ticket-name')).toHaveText('林北岸');await expect(el('mb-ticket-qty')).toHaveText('6');
  await click('mb-ticket-cancel');await expect(el('mb-ticket-restore')).toBeVisible();
  await screen('mb-f-tickets','empty');
  const icon=el('mb-empty-discover').locator('svg').first();
  await expect(icon).toBeVisible();expect((await icon.boundingBox()).height).toBeLessThan(36);
  await click('mb-ticket-restore');
  await expect(el('mb-ticket-qty')).toHaveText('2');
  await click('mb-tabt-discover');await expect(el('mb-start')).toBeVisible();
  await click('mb-tab-tickets');await click('mb-ticket-cancel');await click('mb-empty-discover');
  await click('mb-start');await click('mb-book');
  await expect(bound('order.qty')).toHaveText('1');await expect(bound('order.total')).toHaveText('68');
  await click('mb-confirm');await click('mb-goto-tickets');await expect(el('mb-ticket-qty')).toHaveText('1');
  await flow.selectOption('mb-flow-dark');await screen('mb-f-dark','dark');
  await click('mb-dark-book');await expect(el('mb-name')).not.toHaveValue('林北岸');
  await click('mb-book-back');await expect(el('mb-dark-book')).toBeVisible();
  await flow.selectOption('mb-flow-components');
  await expect(el('mb-sp-btn-3')).toBeDisabled();
  await click('mb-sp-tokens');await screen('mb-f-tokens','tokens');
  await click('mb-tok-components');await screen('mb-f-components','spec');
  await click('mb-sp-btn-1');await expect(el('mb-name')).toBeVisible();
  await studio.getByRole('button',{name:'返回上页',exact:true}).click();
  await click('mb-sp-btn-2');await expect(studio.getByTestId('prototype-frame-mb-f-tickets')).toBeVisible();
  await flow.selectOption('mb-flow-kits');
  const list=bound('kit.segList'), quiet=bound('kit.segQuiet');
  await expect(list).toBeChecked();await expect(quiet).not.toBeChecked();
  for(let i=0;i<2;i++){
    await quiet.locator('..').click();
    await expect(list).not.toBeChecked();await expect(quiet).toBeChecked();
  }
  await list.locator('..').click();await expect(list).toBeChecked();await expect(quiet).not.toBeChecked();
  await click('kit-ionic-s');await expect(studio.getByTestId('prototype-frame-mb-kit-b')).toBeVisible();
}

async function admin({screen,click,el,flow,body,studio}) {
  const layout=await body.evaluate(n=>['.side','.top','.main'].map(selector=>{
    const {x,y,width,height}=n.querySelector(selector).getBoundingClientRect();return {x,y,width,height};
  }));
  const [side,top,main]=layout;
  expect(side.x).toBe(0);expect(side.height).toBeGreaterThan(700);expect(side.width).toBeGreaterThan(160);
  expect(top.y).toBe(0);expect(main.x).toBe(side.width);expect(main.y).toBe(top.height);
  expect(main.x+main.width).toBe(1440);expect(main.y+main.height).toBe(900);
  await expect(body.locator('.kpis')).toHaveCSS('display','grid');
  const donut=await body.locator('.donut').first().boundingBox();
  expect(donut.height).toBeGreaterThan(75);expect(donut.height).toBeLessThan(240);
  await el('ad-q').fill('SO-24817');await click('ad-search');
  await expect(el('ad-hit-0')).toBeVisible();await expect(el('ad-hit-1')).toBeHidden();
  await screen('ad-f-overview','search');await click('ad-q-reset-2');
  await expect(el('ad-q')).toHaveValue('');await click('ad-start');
  await screen('ad-f-orders','orders');
  for(const [id,label,count] of [['ship','待发货',2],['done','已发货',2],['review','待审核',3]]) {
    await click(`ad-tab-${id}`);
    await expect(studio.getByTestId('prototype-status')).toContainText(label);
    await expect(body.locator('[data-ds-id^="ad-o-"]:visible')).toHaveCount(count);
  }
  await expect(studio.getByTestId('prototype-status')).toContainText('待审核');
  await click('ad-o-0');await screen('ad-f-detail','detail');
  await expect(body).toContainText('SO-24817');await click('ad-approve');
  await screen('ad-f-ship','shipping');
  await studio.keyboard.press('Escape');await expect(studio.getByTestId('prototype-mask')).toHaveCount(0);
  await click('ad-approve');
  await screen('ad-f-ship','after-escape');
  const receiver=body.locator('[data-ds-bind="page.form.receiver"]');
  const initialReceiver=await receiver.inputValue();
  await receiver.fill('临时收货人');
  await expect(receiver).toHaveValue('临时收货人');
  await click('ad-ship-cancel');await expect(studio.getByTestId('prototype-mask')).toHaveCount(0);
  await click('ad-approve');
  await screen('ad-f-ship','reopened');
  await expect(receiver).toHaveValue(initialReceiver);
  await click('ad-ship-submit');await expect(body.getByText(/请填写运单号后再提交/).first()).toBeVisible();
  await screen('ad-f-ship','error');
  const tracking=body.getByPlaceholder('如 SF1420381952');
  await tracking.fill('   ');await click('ad-ship-submit');
  await expect(body.getByText(/请填写运单号后再提交/).first()).toBeVisible();
  const warehouse=body.locator('select[data-ds-bind="page.form.wh"]');
  await warehouse.focus();await studio.keyboard.press('End');
  await expect(warehouse).toHaveValue('华南一仓');
  await tracking.fill('JD001202601');
  const carrier=body.locator('select').filter({hasText:'京东物流'});
  await expect(carrier).toHaveValue('顺丰速运');await carrier.focus();await studio.keyboard.press('ArrowDown');
  await expect(carrier).toHaveValue('京东物流');
  await el('ad-express').check();await click('ad-ship-submit');
  await screen('ad-f-result','success');
  for(const s of ['SO-24817','已发货','JD001202601','京东物流'])await expect(body).toContainText(s);
  await expect(body).toContainText('华南一仓');
  await click('ad-result-orders');await expect(el('ad-tab-all')).toBeVisible();
  await flow.selectOption('ad-flow-exception');await screen('ad-f-exception','exceptions');
  await click('ad-ex-o-0');await screen('ad-f-detail-ex','exception-detail');
  await expect(body).toContainText('SO-24811');await click('ad-resolve');
  await screen('ad-f-ship','exception-shipping');
  await expect(tracking).toHaveValue('');await tracking.fill('SF0123456012');await click('ad-ship-submit');
  await screen('ad-f-result','exception-success');
  await expect(body).toContainText('SF0123456012');await expect(body).toContainText('SO-24811');
  await studio.getByRole('button',{name:'返回上页',exact:true}).click();
  await screen('ad-f-detail-ex','exception-after-shipment');
  await expect(el('ad-resolve')).toBeHidden();await expect(body).toContainText('已发货');
  await flow.selectOption('ad-flow-spec');await screen('ad-f-components','components');
  await expect(body.locator('[data-ds-component]').first()).toBeVisible();
  // Check the actual painted hit region at reduced scale, then exercise keyboard activation.
  const target=el('ad-empty-go');
  const point=await target.evaluate(node=>{
    const r=node.getBoundingClientRect(), x=r.x+r.width/2,y=r.y+r.height/2;
    return {x:x/innerWidth,y:y/innerHeight,hit:node.contains(document.elementFromPoint(x,y))};
  });
  expect(point.hit).toBe(true);
  const frame=studio.getByTestId('prototype-frame-ad-f-components');
  const bounds=await frame.boundingBox();
  const x=bounds.x+bounds.width*point.x, y=bounds.y+bounds.height*point.y;
  expect(await frame.evaluate((node,{x,y})=>document.elementFromPoint(x,y)===node,{x,y})).toBe(true);
  await target.focus();await expect.poll(()=>target.evaluate(n=>n.ownerDocument.activeElement===n)).toBe(true);
  await studio.keyboard.press('Space');await expect(el('ad-tab-all')).toBeVisible();
}

export const journeys={landing,mobile,admin};

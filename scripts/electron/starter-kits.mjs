import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

const demos={
  landing:{prefix:'lp',library:'shadcn/ui',control:'kit-shadcn-button',target:'lp-book',label:'预约演示'},
  admin:{prefix:'ad',library:'Ant Design',control:'kit-antd-button',target:'ad-f-orders',label:'处理待审核订单'},
  mobile:{prefix:'mb',library:'Vant',control:'kit-vant-button',target:'mb-f-discover'},
};

async function kitInventory(body) {
  return body.evaluate(n=>{
    const definitions=Array.from(n.querySelectorAll('[data-ds-component^="kit-"]'));
    const sheets=Array.from(document.querySelectorAll('style[data-ds-bootstrap]'));
    const buttons=definitions.filter(e=>e.querySelector('.btn')||e.matches('.btn'));
    return {ids:definitions.map(e=>e.dataset.dsComponent),
      version:sheets.map(s=>s.dataset.dsBootstrap),
      license:sheets.every(s=>s.textContent.includes('Permission is hereby granted')&&s.textContent.includes('The Bootstrap Authors')),
      bootstrap:definitions.filter(e=>e.hasAttribute('data-ds-bs')).map(e=>getComputedStyle(e).getPropertyValue('--bs-primary').trim()),
      clickable:buttons.filter(e=>!e.inert).length,
      missing:definitions.filter(e=>!e.dataset.dsOverrides||!e.dataset.dsId).length};
  });
}

export async function guide({key,el,body,flow,screen,studio,first}) {
  const {prefix,control,target}=demos[key];
  const a=`${prefix}-kit-a`,b=`${prefix}-kit-b`,next=el(`${prefix}-kit-next`);
  const frame=id=>studio.getByTestId('prototype-frame-'+id);
  if(key!=='mobile') {
    await expect(el(`${prefix}-start`)).toHaveAttribute('data-ds-component',control);
    await el(`${prefix}-learn`).click();await expect(frame(a)).toBeVisible();
    await studio.getByRole('button',{name:'返回上页',exact:true}).click();
    await expect(frame(first.start)).toBeVisible();
  }
  await flow.selectOption(`${prefix}-flow-kits`);
  await screen(a,'kit-a');await expect(next).toHaveAttribute('data-ds-component',control);
  const one=await kitInventory(body);
  await next.click();await screen(b,'kit-b');
  const two=await kitInventory(body);
  const ids=new Set([...one.ids,...two.ids]);
  for(const page of [one,two]){
    assert.equal(page.missing,0);assert(page.ids.length>=2);
    if(page.bootstrap.length){
      assert.deepEqual(page.version,['5.3.9']);assert(page.license);
      assert(page.bootstrap.every(c=>c==='#0d6efd'));
    }else assert.deepEqual(page.version,[]);
  }
  if(key!=='mobile')assert(one.bootstrap.length+two.bootstrap.length>0);
  assert(ids.has(control));
  assert(await studio.locator('style[data-ds-bootstrap]').count()===0);
  if(key==='landing') {
    await el('lp-kit-sample').click();
    await expect(body.locator('input[data-ds-bind="lead.name"]')).toHaveValue('陈工');
    await body.locator('input[data-ds-bind="lead.name"]').fill('示例联系人');
    await expect(body.locator('span[data-ds-bind="lead.name"]')).toHaveText('示例联系人');
    await expect(body.locator('input[data-ds-bind="lead.consent"]')).toBeChecked();
    await expect(body.locator('output[data-ds-bind="lead.minutes"]')).toHaveText('60');
  } else if(key==='admin') {
    await el('ad-kit-pick-express').click();
    await expect(body.locator('b[data-ds-bind="page.delivery"]')).toHaveText('加急配送');
    await body.locator('input[data-ds-bind="page.receiver"]').fill('示例收货人');
    await expect(body.locator('b[data-ds-bind="page.receiver"]')).toHaveText('示例收货人');
    await body.locator('input[data-ds-bind="page.notify"]').uncheck();
    await expect(body.locator('select[data-ds-bind="page.channel"]')).toBeHidden();
    await el('ad-kit-reset').click();
    await expect(body.locator('input[data-ds-bind="page.notify"]')).toBeChecked();
    await expect(body.locator('b[data-ds-bind="page.delivery"]')).toHaveText('标准配送');
  } else {
    await body.locator('input[data-ds-bind="kit.arrive"]').check();
    await expect(body.locator('[data-ds-if="kit.arrive"]').first()).toBeVisible();
    const lead=body.locator('select[data-ds-bind="kit.lead"]');
    await lead.focus();await studio.keyboard.press('ArrowDown');
    await expect(lead).not.toHaveValue('提前 1 天');
    await expect(body.locator('b[data-ds-bind="kit.lead"]').first()).toHaveText(await lead.inputValue());
  }
  await screen(b,'kit-edited');
  await el(`${prefix}-kit-prev`).click();await expect(frame(a)).toBeVisible();
  await next.click();await expect(frame(b)).toBeVisible();
  await el(`${prefix}-kit-try`).click();await expect(frame(target)).toBeVisible();
  if(key==='landing') {
    await expect(el('lp-field-name')).toHaveValue('示例联系人');
    await expect(el('lp-field-phone').locator('input')).toHaveValue('138 0000 1234');
    await expect(el('lp-field-consent').getByRole('switch')).toBeChecked();
  }
  await flow.selectOption(first.id);await expect(frame(first.start)).toBeVisible();
  console.log('PASS library walkthrough',key,`${a} → ${b} → ${a} → ${b} → ${target}`,JSON.stringify({one,two}));
}

export async function editButton(w,key,frameId,start,shot){
  const {library,control,label,target}=demos[key];
  const {studio,ui,button}=w;
  await w.select(frameId,start);
  await ui('resources').click();
  await button('组件',studio.locator('.ws-drawer .ws-head')).click();
  const panel=ui('components-panel');
  await expect(panel.getByLabel('浏览组件库')).toHaveValue(library);
  await expect(panel.locator('summary')).toContainText(library);
  await expect(panel).toContainText(`引用 ID · ${control}`);
  const field=panel.getByLabel('参数 text');
  await expect(field).toHaveValue(label);
  const revised='验收副本';
  await field.fill(revised);await panel.getByLabel('变体',{exact:true}).selectOption('次要');
  await expect(panel.frameLocator('iframe').getByRole('button',{name:revised})).toBeVisible();
  await button('应用覆盖',panel).click();
  const selected=w.sheet.locator(`[data-ds-id="${start}"]`);
  await expect(selected).toHaveText(revised);await expect(selected).toHaveAttribute('data-ds-component',control);
  assert.equal(JSON.parse(await selected.getAttribute('data-ds-overrides')).variant,'次要');
  await w.saved();await shot(`${key}-playground`);
  await ui('resources').click();
  await ui('undo').click();await expect(selected).toHaveText(label);
  await ui('redo').click();await expect(selected).toHaveText(revised);
  await ui('save').click();await w.saved();
  await ui('mode-preview').click();await studio.getByLabel('预览流程').selectOption({index:0});
  const action=studio.getByTestId(`prototype-frame-${frameId}`).contentFrame().locator(`[data-ds-id="${start}"]`);
  await expect(action).toHaveText(revised);await action.click();
  await expect(ui(`prototype-frame-${target}`)).toBeVisible();await button('返回设计').click();
  console.log('PASS Playground',library,control,start,'→',target,'override, undo, redo, save and preview');
}

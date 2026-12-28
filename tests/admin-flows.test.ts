import test from 'node:test';
import assert from 'node:assert/strict';
import { starterProjects } from '../src/demos';
import { adminDemo } from '../src/demos/admin';
import { framesOf, type Link, type Project } from '../src/model';
import { snapshot } from '../src/prototype/export';
import { engine } from '../src/prototype/engine';

const demo = adminDemo();
const starter = starterProjects.find(item => item.id === 'demo-admin')!.create();
const frameOf = (p: Project, id: string) => framesOf(p).find(frame => frame.id === id)!;
const rule = engine(snapshot(starter));

type Run = ReturnType<typeof rule.start>;
const click = (run: Run, id: string) => run.dispatch({ trigger: 'click', ids: [id] });
const typeInto = (run: Run, binding: string, value: string) => run.dispatch({ trigger: 'input', ids: [], binding, value });
const back = (run: Run) => run.apply(
  { id: '', from: run.current(), to: '', trigger: 'click', action: 'back', transition: 'none', duration: 0 } as Link,
  { trigger: 'click', ids: [] },
);
/** 模拟换页 / 状态页重载后播放器调度该画布上的 load 触发链接。 */
const fireLoad = (run: Run, frameId: string) => {
  for (const link of starter.links.filter(l => l.from === frameId && l.trigger === 'load')) {
    run.dispatch({ trigger: 'load', ids: link.elementId ? [link.elementId] : [] }, link.id);
  }
};
const shipForm = (run: Run) => (run.context('ad-f-ship').page as { form: Record<string, unknown> }).form;
const selected = (run: Run) => run.context().selected as Record<string, unknown>;
const openShipFromDetail = (run: Run) => {
  click(run, 'ad-start');
  click(run, 'ad-o-0');
  assert.equal(run.current(), 'ad-f-detail');
  click(run, 'ad-approve');
  assert.equal(run.current(), 'ad-f-ship');
  assert.deepEqual(run.layers(), ['ad-f-detail', 'ad-f-ship']);
};

test('ADMIN-FLOWS 搜索空态：无匹配与空关键词都显示原因提示', () => {
  const orders = (demo.data as { orders: { id: string }[] }).orders;
  const search = frameOf(demo, 'ad-f-overview').states!['搜索'];
  assert.match(search, /暂无匹配订单/);
  assert.match(search, /请输入完整订单号/);
  assert.match(search, /data-ds-id="ad-hit-empty"/);
  const conditions = [...search.matchAll(/data-ds-if="orders\.(\d+)\.id != \$q"/g)].map(m => m[0].slice(12, -1));
  assert.equal(conditions.length, orders.length, '空态应由每个订单号的不匹配条件嵌套控制');
  assert.equal(new Set(conditions).size, orders.length);
  const rules = engine(snapshot(demo));
  for (const q of ['SO-99999', '']) {
    const ctx = { q, orders };
    assert.ok(conditions.every(expr => rules.condition(ctx, expr)), `关键词 ${JSON.stringify(q)} 时应显示空态`);
  }
  const hit = { q: 'SO-24817', orders };
  assert.equal(conditions.filter(expr => rules.condition(hit, expr)).length, orders.length - 1, '命中订单时对应空态条件为假');
});

test('ADMIN-FLOWS 标记异常保留所选订单并写入异常原因', () => {
  const run = rule.start('ad-flow-main');
  click(run, 'ad-start');
  click(run, 'ad-o-0');
  assert.equal(run.current(), 'ad-f-detail');
  click(run, 'ad-hold');
  assert.equal(run.current(), 'ad-f-detail-ex');
  const current = selected(run);
  assert.equal(current.id, 'SO-24817');
  assert.equal(current.cust, '杭州青禾连锁');
  assert.equal(current.stage, '异常');
  assert.equal(typeof current.issue, 'string');
  assert.ok((current.issue as string).trim().length > 0, '异常原因不得为空');
  assert.ok(frameOf(starter, 'ad-f-detail-ex').html.includes('data-ds-bind="selected.issue"'));
});

test('ADMIN-FLOWS 抽屉校验：空与纯空白运单拒绝，校验状态不被 load 重置，有效提交写回发货仓', () => {
  const run = rule.start('ad-flow-main');
  openShipFromDetail(run);
  const shipId = 'ad-f-ship';
  const seedStage = selected(run).stage;

  click(run, 'ad-ship-submit');
  assert.equal(run.current(), shipId);
  assert.equal(run.layers().length, 2);
  assert.equal(run.states.get(shipId), '校验');
  assert.equal(selected(run).stage, seedStage);
  assert.match(String(shipForm(run).msg), /请填写运单号/);
  assert.equal(shipForm(run).invalid, true);
  fireLoad(run, shipId);
  assert.equal(run.states.get(shipId), '校验', '校验失败页的 load 不应把错误页重置掉');

  typeInto(run, 'page.form.tracking', '   ');
  click(run, 'ad-ship-submit');
  assert.equal(run.current(), shipId);
  assert.equal(run.states.get(shipId), '校验');
  assert.equal(selected(run).stage, seedStage, '纯空白运单号不得写回已发货');

  typeInto(run, 'page.form.tracking', 'SF-ADMIN-001');
  typeInto(run, 'page.form.wh', '华南一仓');
  typeInto(run, 'page.form.carrier', '京东物流');
  click(run, 'ad-ship-submit');
  assert.equal(run.current(), 'ad-f-result');
  assert.deepEqual(run.layers(), ['ad-f-result']);
  const done = selected(run);
  assert.equal(done.stage, '已发货');
  assert.equal(done.tracking, 'SF-ADMIN-001');
  assert.equal(done.wh, '华南一仓');
  assert.equal(done.carrier, '京东物流');
  const form = shipForm(run);
  assert.equal(form.tracking, '');
  assert.equal(form.note, '');
  assert.equal(form.express, false);
  assert.equal(form.invalid, false);
  assert.match(String(form.msg), /填写承运商与运单号后提交/);
});

test('ADMIN-FLOWS 取消或关闭后重开抽屉：收货人 / 电话 / 发货仓 / 承运商 / 运单均重置', () => {
  const run = rule.start('ad-flow-exception');
  click(run, 'ad-ex-o-0');
  assert.equal(run.current(), 'ad-f-detail-ex');
  click(run, 'ad-resolve');
  assert.equal(run.current(), 'ad-f-ship');

  typeInto(run, 'page.form.receiver', '测试员');
  typeInto(run, 'page.form.phone', '13900000000');
  typeInto(run, 'page.form.wh', '华东二仓');
  typeInto(run, 'page.form.carrier', '京东物流');
  typeInto(run, 'page.form.tracking', '   ');
  click(run, 'ad-ship-submit');
  assert.equal(run.states.get('ad-f-ship'), '校验');
  click(run, 'ad-ship-cancel');
  assert.equal(run.current(), 'ad-f-detail-ex');
  assert.deepEqual(run.layers(), ['ad-f-detail-ex']);

  click(run, 'ad-resolve');
  assert.equal(run.current(), 'ad-f-ship');
  fireLoad(run, 'ad-f-ship');
  assert.equal(run.states.get('ad-f-ship'), '', '关闭后重开应回到默认抽屉页');
  const form = shipForm(run);
  for (const [key, value] of Object.entries({
    receiver: '周岚', phone: '138 0013 2046', wh: '华东一仓', carrier: '顺丰速运',
    tracking: '', note: '', express: false, invalid: false,
  })) assert.equal(form[key], value, `${key} 未重置`);
  assert.match(String(form.msg), /填写承运商与运单号后提交/);

  // 另一关闭入口 ad-close 同样重置
  typeInto(run, 'page.form.receiver', '关闭测试');
  typeInto(run, 'page.form.tracking', 'SF0001');
  click(run, 'ad-close');
  assert.equal(run.current(), 'ad-f-detail-ex');
  click(run, 'ad-resolve');
  fireLoad(run, 'ad-f-ship');
  assert.equal(shipForm(run).receiver, '周岚');
  assert.equal(shipForm(run).tracking, '');
});

test('ADMIN-FLOWS 提交成功返回详情 / 异常详情显示已发货并移除旧主操作，新订单恢复待审核视图', () => {
  const detailRun = rule.start('ad-flow-main');
  openShipFromDetail(detailRun);
  typeInto(detailRun, 'page.form.tracking', 'SF-DETAIL-01');
  click(detailRun, 'ad-ship-submit');
  assert.equal(detailRun.current(), 'ad-f-result');
  back(detailRun);
  assert.equal(detailRun.current(), 'ad-f-detail');
  fireLoad(detailRun, 'ad-f-detail');
  assert.equal(detailRun.states.get('ad-f-detail'), '已发货');
  const shippedDetail = frameOf(starter, 'ad-f-detail').states!['已发货'];
  assert.match(shippedDetail, /class="pill po">已发货/);
  assert.doesNotMatch(shippedDetail, /data-ds-id="ad-approve"|data-ds-id="ad-hold"/);
  assert.match(shippedDetail, /data-ds-bind="selected\.tracking">SF1420381952/);
  assert.ok(starter.links.some(l => l.from === 'ad-f-detail' && l.elementId === 'ad-view-result' && l.to === 'ad-f-result'));
  assert.ok(starter.links.some(l => l.from === 'ad-f-detail' && l.elementId === 'ad-ex-orders' && l.to === 'ad-f-orders'));

  // 再打开另一笔待审核订单，返回「待审核」默认页而不是残留已发货页
  back(detailRun);
  assert.equal(detailRun.current(), 'ad-f-orders');
  click(detailRun, 'ad-o-3');
  assert.equal(detailRun.current(), 'ad-f-detail');
  fireLoad(detailRun, 'ad-f-detail');
  assert.equal(detailRun.states.get('ad-f-detail'), '');

  const exRun = rule.start('ad-flow-exception');
  click(exRun, 'ad-ex-o-0');
  assert.equal(exRun.current(), 'ad-f-detail-ex');
  click(exRun, 'ad-resolve');
  typeInto(exRun, 'page.form.tracking', 'SF-EX-01');
  click(exRun, 'ad-ship-submit');
  assert.equal(exRun.current(), 'ad-f-result');
  back(exRun);
  assert.equal(exRun.current(), 'ad-f-detail-ex');
  fireLoad(exRun, 'ad-f-detail-ex');
  assert.equal(exRun.states.get('ad-f-detail-ex'), '已发货');
  const resolvedEx = frameOf(starter, 'ad-f-detail-ex').states!['已发货'];
  assert.match(resolvedEx, /class="pill po">已发货/);
  assert.doesNotMatch(resolvedEx, /data-ds-id="ad-resolve"/);
  assert.match(resolvedEx, /异常已解除 · 已发货/);
  assert.ok(starter.links.some(l => l.from === 'ad-f-detail-ex' && l.elementId === 'ad-ex-result' && l.to === 'ad-f-result'));
});

test('ADMIN-FLOWS 规范画布可回总览，校验状态页在内置库落位后仍保留危险提示', () => {
  const spec = frameOf(starter, 'ad-f-components').html;
  assert.match(spec, /data-ds-id="ad-back-overview"/);
  assert.match(spec, /返回总览/);
  const run = rule.start('ad-flow-spec');
  assert.equal(run.current(), 'ad-f-components');
  click(run, 'ad-back-overview');
  assert.equal(run.current(), 'ad-f-overview');
  assert.ok(starter.links.some(l => l.from === 'ad-f-components' && l.elementId === 'ad-back-overview' && l.action === 'navigate' && l.to === 'ad-f-overview'));

  const errorState = frameOf(starter, 'ad-f-ship').states!['校验'];
  assert.match(errorState, /class="alert d"/);
  assert.match(errorState, /data-bad="true"/);
  assert.match(errorState, /请填写运单号后再提交/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { landingDemo } from '../src/demos/landing';
import { useLandingKits } from '../src/demos/landing-builtins';
import { registerKits } from '../src/demos/kit';
import { framesOf, type Project } from '../src/model';
import { listElements, normalizeHtml, validateHtml } from '../src/document';
import { editInstance, instanceAt, saveMain } from '../src/components/instances';
import { snapshot } from '../src/prototype/export';
import { engine } from '../src/prototype/engine';
import { validateProject } from '../src/core/validate';
import { catalog, kits } from '../src/components/catalog';
import { BOOTSTRAP_SHEET } from '../src/demos/bootstrap.generated';

/* 实际接入链路：landingDemo() 深拷贝 → useLandingKits 原地转换 → registerKits 登记定义与 Bootstrap 官方 CSS */
const original = landingDemo();
const build = (): Project => {
  const p = structuredClone(original);
  useLandingKits(p);
  registerKits(p);
  return p;
};
const p = build();

const frame = (id: string, src: Project = p) => {
  const found = framesOf(src).find(f => f.id === id);
  assert.ok(found, `缺少画布 ${id}`);
  return found!;
};
const norm = (html: string) => normalizeHtml(html);
const elements = (html: string) => listElements(norm(html));
const byId = (html: string, id: string) => elements(html).find(e => e.id === id);
const kitRoots = (html: string) => elements(html).filter(e => (e.attrs['data-ds-component'] || '').startsWith('kit-'));
const decode = (value: string) => JSON.parse(value);

/* 从真实内置 catalog 推导每个组件 ID 的库与控件种类，避免测试自造清单 */
const CATALOG = kits.flatMap(catalog);
const catalogDef = (id: string) => CATALOG.find(def => def.id === id);
const meta = new Map(CATALOG.map(def => {
  const info = kits.find(k => k.name === def.library)!;
  return [def.id, { library: def.library, kit: info.id, kind: def.id.slice(`kit-${info.id}-`.length) }];
}));
const kindOf = (defId: string) => meta.get(defId)?.kind ?? `未知:${defId}`;
const libraryOf = (defId: string) => meta.get(defId)?.library ?? `未知:${defId}`;

test('首页 lp-start 是真实 kit-shadcn-button 按钮：直接可点、文字「预约演示」、不依赖脚本', () => {
  const home = frame('lp-home').html;
  const start = byId(home, 'lp-start')!;
  assert.equal(start.tag, 'button');
  assert.equal(start.attrs.type, 'button');
  assert.equal(start.attrs['data-ds-component'], 'kit-shadcn-button');
  assert.equal(start.attrs.disabled, undefined);
  assert.equal(start.attrs.inert, undefined);
  assert.equal(start.attrs['aria-disabled'], undefined);
  assert.equal(start.text.trim(), '预约演示');
  assert.equal(instanceAt(norm(home), 'lp-start')?.componentId, 'kit-shadcn-button');
  assert.equal(decode(start.attrs['data-ds-overrides']).values.text, '预约演示');
  // 真实内置定义进入工程组件库，内容与 catalog 完全一致
  const def = p.components.find(c => c.id === 'kit-shadcn-button');
  assert.ok(def, 'registerKits 应登记 kit-shadcn-button');
  assert.deepEqual(def, structuredClone(catalogDef('kit-shadcn-button')));
  assert.equal(def!.library, 'shadcn/ui');
  // 首页没有脚本、没有内联事件；不能靠脚本伪造点击
  assert.doesNotMatch(home, /<script[\s/>]/i);
  assert.doesNotMatch(home, /\son[a-z]+\s*=/i);
  assert.ok(!/javascript:/i.test(home));
  // 变体切为「次要」后保持白底 + 1px 描边：品牌桥接只给 --primary 与尺寸，不写死背景
  const variant = structuredClone(p);
  editInstance(variant, 'lp-home', 'lp-start', { values: { text: '预约演示' }, variant: '次要', state: '默认' }, BOOTSTRAP_SHEET);
  const edited = frame('lp-home', variant).html;
  const secondary = byId(edited, 'lp-start')!;
  assert.match(secondary.attrs.style, /background:white/);
  assert.match(secondary.attrs.style, /border:1px solid var\(--primary/);
  assert.equal(secondary.text.trim(), '预约演示');
  const rule = /:is\(\[data-ds-id="lp-start"\][^{]*\{([^}]*)\}/.exec(edited)?.[1] ?? '';
  assert.match(rule, /--primary:var\(--accent\)/, '品牌桥接应把主色映射为墨线橙红');
  assert.doesNotMatch(rule, /background\s*:/, '品牌桥接不得覆盖次要变体的白底');
  assert.doesNotMatch(edited, /<script[\s/>]/i);
});

test('三个内置库真正落在四张业务页：每库≥2 种控件、每库覆盖≥3 张业务页，且在页面上的位置精确', () => {
  const expected: Record<string, [string, string][]> = {
    'lp-home': [['lp-start', 'kit-shadcn-button'], ['lp-hero-product', 'kit-native-button']],
    'lp-product': [['lp-product-book', 'kit-bootstrap-button'], ['lp-product-home', 'kit-native-button']],
    'lp-product#long': [['lp-product-book', 'kit-bootstrap-button'], ['lp-product-home', 'kit-native-button']],
    'lp-book': [
      ['lp-field-name', 'kit-shadcn-input'], ['lp-field-company', 'kit-native-input'],
      ['lp-field-phone', 'kit-bootstrap-input'], ['lp-field-interest', 'kit-native-select'],
      ['lp-field-note', 'kit-native-input'], ['lp-field-consent', 'kit-bootstrap-check'],
      ['lp-book-submit', 'kit-shadcn-button'],
    ],
    'lp-success': [['lp-success-home', 'kit-shadcn-button'], ['lp-success-back', 'kit-bootstrap-button']],
  };
  const htmlOf = (key: string) => key === 'lp-product#long' ? frame('lp-product').states!.long : frame(key).html;
  for (const [key, list] of Object.entries(expected)) {
    const html = htmlOf(key);
    const roots = kitRoots(html);
    assert.equal(roots.length, list.length, `${key} 的内置实例数量应等于业务替换数，而不是附加样板`);
    for (const [id, defId] of list) {
      const el = byId(html, id);
      assert.ok(el, `${key} 缺少 ${id}`);
      assert.equal(el!.attrs['data-ds-component'], defId, `${key} 的 ${id} 应为 ${defId}`);
      assert.equal(instanceAt(norm(html), id)?.componentId, defId, `${key} 的 ${id} 实例可被组件面板识别`);
    }
    const ids = roots.map(e => e.id).sort();
    assert.deepEqual(ids, list.map(([id]) => id).sort(), `${key} 的内置实例 ID 集合`);
  }
  // 覆盖矩阵：库 → 控件种类 / 业务页
  const pages: [string, string][] = [
    ['lp-home', frame('lp-home').html],
    ['lp-product', frame('lp-product').html],
    ['lp-product', frame('lp-product').states!.long],
    ['lp-book', frame('lp-book').html],
    ['lp-success', frame('lp-success').html],
  ];
  const kindsByLib = new Map<string, Set<string>>();
  const pagesByLib = new Map<string, Set<string>>();
  for (const [page, html] of pages) {
    for (const root of kitRoots(html)) {
      const defId = root.attrs['data-ds-component'];
      const lib = libraryOf(defId);
      assert.notEqual(lib, `未知:${defId}`, `kit 实例必须来自真实 catalog：${defId}`);
      if (!kindsByLib.has(lib)) kindsByLib.set(lib, new Set());
      if (!pagesByLib.has(lib)) pagesByLib.set(lib, new Set());
      kindsByLib.get(lib)!.add(kindOf(defId));
      pagesByLib.get(lib)!.add(page);
    }
  }
  for (const lib of ['shadcn/ui', 'Bootstrap', 'Native']) {
    assert.ok((kindsByLib.get(lib)?.size ?? 0) >= 2, `${lib} 应至少使用 2 种控件`);
    assert.ok((pagesByLib.get(lib)?.size ?? 0) >= 3, `${lib} 应真正用于至少 3 张业务页`);
  }
  assert.deepEqual([...kindsByLib.get('shadcn/ui')!].sort(), ['button', 'input']);
  assert.deepEqual([...kindsByLib.get('Bootstrap')!].sort(), ['button', 'check', 'input']);
  assert.deepEqual([...kindsByLib.get('Native')!].sort(), ['button', 'input', 'select']);
  assert.deepEqual([...pagesByLib.get('shadcn/ui')!].sort(), ['lp-book', 'lp-home', 'lp-success']);
  assert.deepEqual([...pagesByLib.get('Bootstrap')!].sort(), ['lp-book', 'lp-product', 'lp-success']);
  assert.deepEqual([...pagesByLib.get('Native')!].sort(), ['lp-book', 'lp-home', 'lp-product']);
  // 真实内置定义全部登记且与 catalog 一致；规范板不额外塞入内置样板
  const kitDefs = p.components.filter(c => c.id.startsWith('kit-')).map(c => c.id).sort();
  assert.deepEqual(kitDefs, [
    'kit-bootstrap-button', 'kit-bootstrap-check', 'kit-bootstrap-input',
    'kit-native-button', 'kit-native-input', 'kit-native-select',
    'kit-shadcn-button', 'kit-shadcn-input',
  ]);
  for (const id of kitDefs) assert.deepEqual(p.components.find(c => c.id === id), structuredClone(catalogDef(id)));
  assert.deepEqual(kitRoots(frame('lp-spec').html), [], '规范板保持原有项目组件示例，不塞入内置样板');
  assert.equal(frame('lp-spec').html, original.boards.flatMap(b => b.frames).find(f => f.id === 'lp-spec')!.html);
});

test('Bootstrap 外层 div：节点 ID 在容器、点击冒泡命中、官方类名与品牌变量桥接正确', () => {
  // 产品页主 CTA：外层 div[data-ds-bs] 持有 lp-product-book，内部是官方 .btn.btn-primary
  for (const html of [frame('lp-product').html, frame('lp-product').states!.long]) {
    const wrap = byId(html, 'lp-product-book')!;
    assert.equal(wrap.tag, 'div');
    assert.equal(wrap.attrs['data-ds-component'], 'kit-bootstrap-button');
    assert.notEqual(wrap.attrs['data-ds-bs'], undefined, 'Bootstrap 控件必须有外层 data-ds-bs 容器');
    assert.equal(wrap.attrs['data-bs-theme'], 'light');
    const inner = elements(html).find(e => e.id === 'lp-product-book-n1')!;
    assert.equal(inner.tag, 'button');
    assert.equal(inner.attrs.class, 'btn btn-primary');
    assert.equal(inner.attrs['data-ds-component'], undefined, '组件标记只在实例根上，内层按钮不重复声明');
    assert.equal(inner.text.trim(), '预约演示');
    assert.equal(instanceAt(norm(html), 'lp-product-book-n1')?.componentId, 'kit-bootstrap-button');
  }
  // 回执页「返回修改预约」：官方 .btn-outline-primary，外层 div 持有 lp-success-back
  const back = byId(frame('lp-success').html, 'lp-success-back')!;
  assert.equal(back.tag, 'div');
  assert.equal(back.attrs['data-ds-component'], 'kit-bootstrap-button');
  assert.equal(back.attrs['data-ds-bs'], '');
  const backInner = byId(frame('lp-success').html, 'lp-success-back-n1')!;
  assert.equal(backInner.tag, 'button');
  assert.equal(backInner.attrs.class, 'btn btn-outline-primary');
  assert.equal(backInner.text.trim(), '返回修改预约');
  // 品牌桥接按 [data-ds-bs] 与官方类名定位，不使用会破坏外层 div 的旧选择器
  const css = frame('lp-product').html.match(/<style data-ds-kits="landing">([\s\S]*?)<\/style>/)![1];
  assert.match(css, /\[data-ds-bs\] \.btn-primary\{[^}]*--bs-btn-bg:var\(--accent\)/);
  assert.match(css, /\[data-ds-bs\] \.btn-primary\{[^}]*--bs-btn-hover-bg:var\(--accent-press\)/);
  assert.match(css, /\[data-ds-bs\] \.btn-outline-primary\{[^}]*--bs-btn-color:var\(--ink\)/);
  assert.match(css, /\[data-ds-bs\] \.btn\{[^}]*min-height:48px/);
  assert.doesNotMatch(css, /\.lp-cmp-btn/, '不得改写既有项目组件样式');
  // Bootstrap 官方离线 CSS：只注入到真正使用 Bootstrap 的页面，且每页恰好一次
  for (const html of [frame('lp-product').html, frame('lp-product').states!.long, frame('lp-book').html, frame('lp-success').html]) {
    assert.equal(html.split('data-ds-bootstrap=').length - 1, 1, 'Bootstrap 页面应恰好注入一份官方 CSS');
    assert.ok(html.includes('Bootstrap v5.3.9'));
    assert.ok(html.includes('@scope ([data-ds-bs])'));
    assert.ok(html.includes('.btn-primary'));
    assert.ok(html.includes('.form-control'));
    assert.ok(html.includes('.form-switch .form-check-input'));
    assert.ok(html.startsWith('<style data-ds-bootstrap="5.3.9">'), '官方 CSS 作为独立 style 注入');
    assert.ok(html.includes(BOOTSTRAP_SHEET), '官方 Bootstrap 样式原样注入，未被本模块手改');
  }
  for (const id of ['lp-home', 'lp-mobile', 'lp-spec']) {
    const html = frame(id).html;
    assert.equal(html.split('data-ds-bootstrap').length - 1, 0, `${id} 未使用 Bootstrap，不应被注入官方 CSS`);
    assert.ok(!/<[a-z][^>]*\sdata-ds-bs(?:\s*=|\s|\/?>)/i.test(html), `${id} 不应出现 data-ds-bs 包裹层`);
  }
  // 品牌桥接的样式文本不写 data-ds-component="kit-…"，避免 registerKits 扫描 CSS 误判
  for (const id of ['lp-home', 'lp-product', 'lp-book', 'lp-success', 'lp-mobile']) {
    const html = frame(id).html;
    assert.equal(html.split('data-ds-kits="landing"').length - 1, 1, `${id} 应注入一份品牌桥接样式`);
    const style = html.match(/<style data-ds-kits="landing">([\s\S]*?)<\/style>/)![1];
    assert.doesNotMatch(style, /data-ds-component/, '样式选择器不能包含内置组件标记');
    assert.doesNotMatch(style, /transition\s*:\s*all/, '不使用 transition: all');
    assert.doesNotMatch(style, /url\(\s*['"]?https?:/i, '不引外链');
    assert.match(style, /prefers-reduced-motion:reduce/);
  }
});

test('预约表单：data-ds-bind 全部落在真实控件上，原有选项、错误条与键值不被破坏', () => {
  const html = frame('lp-book').html;
  const list = elements(html);
  const controls = list.filter(e => ['input', 'select', 'textarea'].includes(e.tag));
  const binding = (name: string) => controls.filter(e => e.attrs['data-ds-bind'] === name);
  // 六个绑定恰好各出现一次，且全部位于真实表单控件（不是外层 div / label）
  for (const name of ['lead.name', 'lead.company', 'lead.phone', 'lead.interest', 'lead.note', 'lead.consent']) {
    assert.equal(binding(name).length, 1, `${name} 绑定应只落在真实控件上一次`);
  }
  assert.equal(controls.filter(e => e.attrs['data-ds-bind']).length, 6, '表单控件绑定总数保持 6 个');
  // 姓名：shadcn input 根元素即控件
  const name = binding('lead.name')[0];
  assert.equal(name.tag, 'input');
  assert.equal(name.id, 'lp-field-name');
  assert.equal(name.attrs['data-ds-component'], 'kit-shadcn-input');
  assert.equal(name.attrs.placeholder, '如：陈工');
  assert.equal(name.attrs['aria-label'], '姓名');
  assert.equal(name.attrs.autocomplete, 'name');
  assert.equal(name.attrs['aria-required'], 'true');
  // 公司 / 需求：Native input
  const company = binding('lead.company')[0];
  assert.equal(company.id, 'lp-field-company');
  assert.equal(company.attrs['data-ds-component'], 'kit-native-input');
  assert.equal(company.attrs.placeholder, '如：苏州明启精密');
  assert.equal(company.attrs['aria-label'], '公司');
  assert.equal(company.attrs.autocomplete, 'organization');
  const note = binding('lead.note')[0];
  assert.equal(note.id, 'lp-field-note');
  assert.equal(note.attrs['data-ds-component'], 'kit-native-input');
  assert.equal(note.attrs.placeholder, '如：3C 装配上下料，节拍要求 3 s');
  assert.equal(note.attrs['aria-label'], '项目需求（选填）');
  // 电话：Bootstrap 官方 .form-control 在 div[data-ds-bs] 内，绑定在内部 input 上，节点 ID 在容器上
  const phone = binding('lead.phone')[0];
  const phoneWrap = byId(html, 'lp-field-phone')!;
  assert.equal(phone.attrs['data-ds-component'], undefined);
  assert.equal(phone.attrs.class, 'form-control');
  assert.equal(phone.attrs.type, 'tel');
  assert.equal(phone.attrs.inputmode, 'tel');
  assert.equal(phone.attrs.autocomplete, 'tel');
  assert.equal(phone.attrs['aria-required'], 'true');
  assert.equal(phone.attrs['aria-label'], '联系电话');
  assert.equal(phone.attrs.placeholder, '手机或座机');
  assert.equal(phone.parentId, phoneWrap.id);
  assert.equal(phoneWrap.tag, 'div');
  assert.equal(phoneWrap.attrs['data-ds-bs'], '');
  assert.equal(phoneWrap.attrs['data-ds-component'], 'kit-bootstrap-input');
  assert.equal(instanceAt(norm(html), 'lp-field-phone-n1')?.componentId, 'kit-bootstrap-input');
  // 意向机型：Native select，保留三个 option 的 value 与 lp-opt-* 节点
  const interest = binding('lead.interest')[0];
  assert.equal(interest.tag, 'select');
  assert.equal(interest.id, 'lp-field-interest');
  assert.equal(interest.attrs['data-ds-component'], 'kit-native-select');
  assert.equal(interest.attrs['aria-label'], '意向机型');
  assert.equal(interest.parentId, 'lp-interest-wrap');
  const options = list.filter(e => e.tag === 'option' && e.parentId === 'lp-field-interest');
  assert.deepEqual(options.map(o => [o.id, o.attrs.value, o.text.trim()]), [
    ['lp-opt-std', 'M1 标准版', 'M1 标准版 · 12 kg / 1,300 mm'],
    ['lp-opt-long', 'M1-L 长臂版', 'M1-L 长臂版 · 8 kg / 1,800 mm'],
    ['lp-opt-tbd', '尚未确定', '尚未确定，需要选型建议'],
  ]);
  // 同意：Bootstrap 官方 .form-switch；外层容器保留节点 ID，内层 checkbox 承载绑定，外层不再嵌套 label
  const consent = binding('lead.consent')[0];
  const consentWrap = byId(html, 'lp-field-consent')!;
  assert.equal(consent.tag, 'input');
  assert.equal(consent.attrs.type, 'checkbox');
  assert.equal(consent.attrs.role, 'switch');
  assert.equal(consent.attrs.class, 'form-check-input');
  assert.equal(consentWrap.tag, 'div');
  assert.equal(consentWrap.attrs['data-ds-bs'], '');
  assert.equal(consentWrap.attrs['data-ds-component'], 'kit-bootstrap-check');
  const label = elements(html).find(e => e.tag === 'label' && e.attrs['data-ds-id'] === 'lp-field-consent-n1')!;
  assert.equal(label.attrs.class, 'form-check form-switch');
  assert.equal(consent.parentId, label.id);
  const fieldConsent = byId(html, 'lp-f-consent')!;
  assert.equal(fieldConsent.tag, 'div', 'lp-f-consent 改为 div 容器，避免 label 嵌套');
  assert.equal(fieldConsent.attrs.class, 'consent');
  const consentLabels = list.filter(e => e.tag === 'label').filter(e => {
    let cur = list.find(x => x.id === e.parentId);
    while (cur) { if (cur.tag === 'label') return true; cur = list.find(x => x.id === cur!.parentId); }
    return false;
  });
  assert.equal(consentLabels.filter(e => e.id.startsWith('lp-field-consent') || e.id === 'lp-field-consent').length, 0, '同意开关外不得再包一层 label');
  // 原错误条、提示与 data-ds-if 节点保持原样
  const originalBook = original.boards[0].frames.find(f => f.id === 'lp-book')!.html;
  const ifOf = (source: string) => listElements(source).filter(e => e.attrs['data-ds-if']).map(e => [e.id, e.attrs['data-ds-if'], e.tag]);
  assert.deepEqual(ifOf(html), ifOf(originalBook), 'data-ds-if 条件节点保持原样');
  const alert = byId(html, 'lp-form-alert')!;
  assert.equal(alert.attrs.role, 'alert');
  assert.notEqual(alert.attrs.hidden, undefined);
  assert.equal(alert.attrs['data-ds-if'], 'invalid');
  for (const id of ['lp-slot-wed', 'lp-slot-thu', 'lp-slot-fri', 'lp-slot-wed-on', 'lp-slot-thu-on', 'lp-slot-fri-on']) {
    assert.ok(byId(html, id), `时段节点 ${id} 保留`);
  }
  assert.equal(byId(html, 'lp-book-submit')!.attrs['data-ds-component'], 'kit-shadcn-button');
  assert.equal(byId(html, 'lp-book-submit')!.text.trim(), '提交预约');
  assert.equal(byId(html, 'lp-book-back')!.text.trim(), '返回首页');
  assert.equal(byId(html, 'lp-book-form')!.tag, 'form');
});

test('原型连线全部保留；新增真实教学入口 lp-learn → lp-kit-a（连线驱动，非装饰链接）', () => {
  // 原始 39 条连线对象逐字段保持，不重排不改值；仅追加教学连线
  assert.deepEqual(p.links.slice(0, original.links.length), original.links);
  assert.equal(p.links.length, original.links.length + 1);
  assert.deepEqual(p.links.at(-1), {
    id: 'lp-l-learn', from: 'lp-home', trigger: 'click', action: 'navigate', to: 'lp-kit-a',
    elementId: 'lp-learn', transition: 'fade', duration: 260,
  });
  // 每个原始触发节点 ID 与原始声明 ID 都还在（含选项、字段容器、状态页）；
  // 唯一允许消失的是被替换的旧 lp-cmp-button 实例内部自动子 ID（如 lp-start-1），它们随旧实例一起被真实内置实例替换。
  const REPLACED_BUTTONS = new Set(['lp-start', 'lp-hero-product', 'lp-product-book', 'lp-product-home', 'lp-success-home', 'lp-success-back']);
  for (const src of framesOf(original)) {
    const target = frame(src.id);
    const sources: [string, string][] = [['默认', src.html], ...Object.entries(src.states ?? {}).map(([k, v]): [string, string] => [k, v])];
    for (const [state, sourceHtml] of sources) {
      const targetHtml = state === '默认' ? target.html : target.states?.[state] ?? '';
      const declared = listElements(sourceHtml).map(e => e.id).filter(Boolean);
      const kept = new Set(elements(targetHtml).map(e => e.id));
      for (const id of declared) {
        if (kept.has(id)) continue;
        const auto = /^(.*)-(\d+)$/.exec(id);
        assert.ok(auto && REPLACED_BUTTONS.has(auto[1]), `${src.id}${state === '默认' ? '' : '#' + state} 丢失原节点 ${id}`);
      }
      for (const m of sourceHtml.matchAll(/data-ds-if="([^"]+)"/g)) assert.ok(targetHtml.includes(`data-ds-if="${m[1]}"`), `${src.id} 丢失 data-ds-if=${m[1]}`);
    }
  }
  // 每条原始连线仍能指向真实节点或目标画布
  for (const link of original.links) {
    if (!link.elementId) continue;
    const htmls = [frame(link.from).html, ...Object.values(frame(link.from).states ?? {})];
    assert.ok(htmls.some(h => elements(h).some(e => e.id === link.elementId)), `${link.id} 的触发节点 ${link.elementId} 应仍存在`);
    if (link.action === 'navigate') assert.ok(framesOf(p).some(f => f.id === link.to), `${link.id} 的原始目标 ${link.to} 应仍存在`);
  }
  // 首页顶栏真实按钮 lp-learn；产品/预约/回执页不重复放置
  const learn = byId(frame('lp-home').html, 'lp-learn')!;
  assert.equal(learn.tag, 'button');
  assert.equal(learn.attrs.type, 'button');
  assert.equal(learn.attrs.class, 'learn-link');
  assert.ok(learn.text.includes('组件教学'));
  assert.ok(learn.attrs['aria-label']?.includes('组件教学'));
  assert.ok(byId(frame('lp-mobile').html, 'lp-learn'), 'linked 手机端共享同一份源码，也有 lp-learn');
  for (const id of ['lp-product', 'lp-book', 'lp-success']) assert.equal(byId(frame(id).html, 'lp-learn'), undefined, `${id} 不应重复放置教学入口`);
  // 教学画布 lp-kit-a 由教学模块创建；这里用最小占位画布验证连线在引擎里真实可达
  const draft = structuredClone(p);
  assert.equal(engine(snapshot(draft)).start('lp-flow-tour').dispatch({ trigger: 'click', ids: ['lp-learn', 'lp-home-top'] }).visual, undefined, '没有教学画布时连线被安全忽略');
  draft.boards[0].frames.push({ id: 'lp-kit-a', name: '教学画布', x: 0, y: 0, width: 1440, height: 900, html: '<div data-ds-id="lp-kit-a-root">教学画布</div>' });
  const run = engine(snapshot(draft)).start('lp-flow-tour');
  assert.equal(run.current(), 'lp-home');
  const res = run.dispatch({ trigger: 'click', ids: ['lp-learn', 'lp-home-top'] });
  assert.equal(res.visual?.to, 'lp-kit-a');
  assert.equal(run.current(), 'lp-kit-a');
  // lp-learn 是可直接点击的按钮（没有 disabled/inert/pointer-events 阻断）
  assert.equal(learn.attrs.disabled, undefined);
  assert.equal(learn.attrs.inert, undefined);
});

test('引擎全流程：新控件保持原有预约校验、状态切换、返回修改与回执读取', () => {
  const draft = structuredClone(p);
  draft.boards[0].frames.push({ id: 'lp-kit-a', name: '教学画布', x: 0, y: 0, width: 1440, height: 900, html: '<div data-ds-id="lp-kit-a-root">教学画布</div>' });
  const api = engine(snapshot(draft));
  const run = api.start('lp-flow-tour');
  assert.equal(run.current(), 'lp-home');
  // 首屏点击 lp-start（shadcn 按钮）→ 预约表单
  assert.equal(run.dispatch({ trigger: 'click', ids: ['lp-start', 'lp-hero-actions', 'lp-hero-copy'] }).visual?.to, 'lp-book');
  assert.equal(run.current(), 'lp-book');
  // 空提交：拦截并置 invalid=true
  const submitIds = ['lp-book-submit', 'lp-form-actions', 'lp-book-form', 'lp-book-main'];
  let r = run.dispatch({ trigger: 'click', ids: submitIds });
  assert.equal(r.visual, undefined);
  assert.equal(r.changed, true);
  assert.equal(run.current(), 'lp-book');
  assert.equal(run.context().invalid, true);
  // 姓名输入：真实控件 lp-field-name；联动 lp-l-fix-name 清错误
  r = run.dispatch({ trigger: 'input', ids: ['lp-field-name', 'lp-f-name', 'lp-fgrid', 'lp-book-form'], binding: 'lead.name', value: '陈工' });
  assert.equal(r.changed, true);
  assert.equal(run.context('lp-book').invalid, false);
  // 缺电话仍被拦截
  r = run.dispatch({ trigger: 'click', ids: submitIds });
  assert.equal(r.visual, undefined);
  assert.equal(run.context('lp-book').invalid, true);
  // 电话：Bootstrap 内层 input 的 ids 链包含外层节点 lp-field-phone，lp-l-fix-phone 照样命中
  r = run.dispatch({ trigger: 'input', ids: ['lp-field-phone-n1', 'lp-field-phone', 'lp-f-phone', 'lp-fgrid', 'lp-book-form'], binding: 'lead.phone', value: '13800001234' });
  assert.equal(r.changed, true);
  assert.equal(run.context('lp-book').invalid, false);
  // Native 输入 / Native 选择 / Bootstrap 开关
  assert.equal(run.dispatch({ trigger: 'input', ids: ['lp-field-company', 'lp-f-company', 'lp-fgrid'], binding: 'lead.company', value: '苏州明启精密' }).changed, true);
  assert.equal(run.dispatch({ trigger: 'input', ids: ['lp-field-note', 'lp-f-note', 'lp-fgrid'], binding: 'lead.note', value: '3C 装配上下料' }).changed, true);
  assert.equal(run.dispatch({ trigger: 'input', ids: ['lp-field-interest', 'lp-interest-wrap', 'lp-f-interest'], binding: 'lead.interest', value: 'M1-L 长臂版' }).changed, true);
  assert.equal(run.dispatch({ trigger: 'input', ids: ['lp-field-consent-n2', 'lp-field-consent-n1', 'lp-field-consent', 'lp-f-consent'], binding: 'lead.consent', value: true }).changed, true);
  // 时段仍是原按钮
  assert.equal(run.dispatch({ trigger: 'click', ids: ['lp-slot-thu', 'lp-slot-row'] }).changed, true);
  assert.deepEqual(run.context('lp-book').lead, { name: '陈工', company: '苏州明启精密', phone: '13800001234', interest: 'M1-L 长臂版', slot: '周四 14:00', note: '3C 装配上下料', consent: true });
  // 有效提交 → 回执页，回执读取 lead.*
  r = run.dispatch({ trigger: 'click', ids: submitIds });
  assert.equal(r.visual?.to, 'lp-success');
  assert.equal(run.current(), 'lp-success');
  assert.deepEqual(run.context('lp-success').lead, run.context('lp-book').lead);
  // 返回修改预约：Bootstrap 内层按钮点击链冒泡到外层 lp-success-back，执行返回动作
  r = run.dispatch({ trigger: 'click', ids: ['lp-success-back-n1', 'lp-success-back', 'lp-receipt-actions'] });
  assert.equal(r.visual?.id, 'lp-l-done-back');
  assert.equal(run.current(), 'lp-book');
  assert.equal((run.context('lp-book').lead as Record<string, unknown>).name, '陈工');
  // 键盘 Enter 提交链路（原 lp-book-form 节点）
  r = run.dispatch({ trigger: 'key', ids: ['lp-field-phone-n1', 'lp-field-phone', 'lp-book-form'], key: 'Enter', value: '13800001234' });
  assert.equal(r.visual?.to, 'lp-success');
  assert.equal(run.current(), 'lp-success');
  // 回执返回首页（shadcn 按钮 lp-success-home）
  r = run.dispatch({ trigger: 'click', ids: ['lp-success-home', 'lp-receipt-actions'] });
  assert.equal(r.visual?.to, 'lp-home');
  assert.equal(run.current(), 'lp-home');

  // 首页次要行动 Native 按钮 → 产品；产品状态切换不变；Bootstrap 按钮点击链进入预约
  const productRun = api.start('lp-flow-tour');
  assert.equal(productRun.dispatch({ trigger: 'click', ids: ['lp-hero-product', 'lp-hero-actions'] }).visual?.to, 'lp-product');
  assert.equal(productRun.current(), 'lp-product');
  assert.equal(productRun.states.get('lp-product'), '');
  // 「切换页面状态」是视觉动作：dispatch 返回命中的连线（不是数据变更），画布状态切到 long
  const stateResult = productRun.dispatch({ trigger: 'click', ids: ['lp-model-long', 'lp-product-seg'] });
  assert.equal(stateResult.visual?.id, 'lp-l-model-long');
  assert.equal(productRun.states.get('lp-product'), 'long');
  assert.equal(productRun.dispatch({ trigger: 'click', ids: ['lp-product-book-n1', 'lp-product-book', 'lp-product-actions'] }).visual?.to, 'lp-book');
  assert.equal(productRun.current(), 'lp-book');

  const homeRun = api.start('lp-flow-tour');
  homeRun.dispatch({ trigger: 'click', ids: ['lp-hero-product'] });
  assert.equal(homeRun.current(), 'lp-product');
  assert.equal(homeRun.dispatch({ trigger: 'click', ids: ['lp-product-home', 'lp-product-actions'] }).visual?.to, 'lp-home');
  assert.equal(homeRun.current(), 'lp-home');
  // 只传外层节点 ID（如键盘激活容器）也能命中
  const wrapOnly = api.start('lp-flow-tour');
  wrapOnly.dispatch({ trigger: 'click', ids: ['lp-hero-product'] });
  assert.equal(wrapOnly.dispatch({ trigger: 'click', ids: ['lp-product-book'] }).visual?.to, 'lp-book');

  // 首页「组件教学」→ lp-kit-a
  const learnRun = api.start('lp-flow-tour');
  assert.equal(learnRun.dispatch({ trigger: 'click', ids: ['lp-learn', 'lp-home-top'] }).visual?.to, 'lp-kit-a');
  assert.equal(learnRun.current(), 'lp-kit-a');
});

test('linkedTo 原串、手机端、既有项目组件与规范板保持可用', () => {
  // linkedTo 保持原串 'lp-home'，且转换后手机端与首页源码逐字节一致（主控规范化后仍共享同一份源码）
  const mobile = frame('lp-mobile');
  const home = frame('lp-home');
  assert.equal(mobile.linkedTo, 'lp-home');
  assert.equal(mobile.width, 390);
  assert.equal(mobile.height, 844);
  assert.equal(mobile.html, home.html, 'lp-mobile 与 lp-home 共享同一份转换结果');
  assert.equal(byId(mobile.html, 'lp-start')!.attrs['data-ds-component'], 'kit-shadcn-button');
  assert.equal(byId(mobile.html, 'lp-learn')!.text.trim(), '组件教学');
  // 只跑 useLandingKits（不 register）时 linked 源码也一致，且仍无 Bootstrap 注入
  const raw = structuredClone(original);
  useLandingKits(raw);
  assert.equal(frame('lp-mobile', raw).linkedTo, 'lp-home');
  assert.equal(frame('lp-mobile', raw).html, frame('lp-home', raw).html);
  assert.equal(frame('lp-home', raw).html.split('data-ds-bootstrap').length - 1, 0);
  assert.equal(frame('lp-mobile', raw).html.split('data-ds-bootstrap').length - 1, 0);
  // 既有三个项目组件定义一字未改、仍在工程里且在页面上继续被使用
  for (const id of ['lp-cmp-button', 'lp-cmp-tag', 'lp-cmp-metric']) {
    const before = original.components.find(c => c.id === id)!;
    const after = p.components.find(c => c.id === id)!;
    assert.deepEqual(after, before);
    assert.equal(after.library, '项目组件');
  }
  assert.equal(instanceAt(norm(home.html), 'lp-home-book')?.componentId, 'lp-cmp-button');
  assert.equal(instanceAt(norm(home.html), 'lp-home-product')?.componentId, 'lp-cmp-button');
  const specInstances = elements(frame('lp-spec').html).filter(e => e.attrs['data-ds-component']);
  assert.equal(specInstances.length, 8, '规范板 8 个既有项目组件实例保持原样');
  assert.deepEqual([...new Set(specInstances.map(e => e.attrs['data-ds-component']))].sort(), ['lp-cmp-button', 'lp-cmp-metric', 'lp-cmp-tag']);
  // 修改 lp-cmp-button 主组件：首页底部与规范板同步，内置组件实例不受影响
  const draft = structuredClone(p);
  const button = draft.components.find(c => c.id === 'lp-cmp-button')!;
  saveMain(draft, { ...button, html: button.html.replace('{{label}}', '{{label}}·'), variants: { 幽灵: button.variants!.幽灵.replace('{{label}}', '{{label}}·') } });
  const afterHome = frame('lp-home', draft).html;
  assert.ok(afterHome.includes('预约演示·') && afterHome.includes('查看产品参数·'), '首页底部 lp-cmp-button 实例同步更新');
  assert.equal(byId(afterHome, 'lp-start')!.attrs['data-ds-component'], 'kit-shadcn-button');
  assert.equal(byId(afterHome, 'lp-start')!.text.trim(), '预约演示', '内置组件按钮不受项目组件更新影响');
  assert.equal(byId(frame('lp-spec', draft).html, 'lp-inst-btn-1')?.text.trim(), '预约演示·');
  assert.ok(frame('lp-success', draft).html.includes('data-ds-component="kit-shadcn-button"'));
  assert.equal(draft.components.find(c => c.id === 'lp-cmp-button')!.version, 2);
  assert.equal(p.components.find(c => c.id === 'lp-cmp-button')!.version, 1, '原始工程未被测试修改');
});

test('设计契约补记业务使用方式；工程合法、确定性、幂等且完全离线', () => {
  // DESIGN 补记保留原章节，并说明三个库在业务页的使用方式和 Bootstrap 外层 div 规则
  assert.ok(p.design.startsWith(original.design));
  for (const section of ['## 使命', '## 色彩', '## 字体与层级', '## 节奏、圆角与动效', '## 组件使用', '## 交互与可访问性', '## 演示数据', '## Do / Don']) {
    assert.ok(p.design.includes(section), `DESIGN 缺少原章节 ${section}`);
  }
  assert.ok(p.design.includes('## 内置组件库的业务使用'));
  for (const needle of ['kit-shadcn-button', 'kit-shadcn-input', 'kit-bootstrap-button', 'kit-bootstrap-input', 'kit-bootstrap-check', 'kit-native-button', 'kit-native-input', 'kit-native-select', 'lp-start', 'lp-learn', 'lp-kit-a', 'data-ds-bs', 'data-ds-bind', 'linkedTo', 'prefers-reduced-motion']) {
    assert.ok(p.design.includes(needle), `DESIGN 应说明 ${needle}`);
  }
  // 全页面结构合法、无脚本/外链/内联事件，data-ds-id 唯一且都被规范化保留
  for (const f of framesOf(p)) {
    const sources: [string, string][] = [['默认', f.html], ...Object.entries(f.states ?? {}).map(([k, v]): [string, string] => [k, v])];
    for (const [state, html] of sources) {
      assert.deepEqual(validateHtml(html), [], `${f.id}${state === '默认' ? '' : '#' + state} HTML/CSS 结构错误`);
      assert.doesNotMatch(html, /<script[\s/>]/i, `${f.id} 不应包含脚本`);
      assert.doesNotMatch(html, /\son[a-z]+\s*=/i, `${f.id} 不应包含内联事件`);
      assert.doesNotMatch(html, /\s(?:src|href|srcset|action|formaction)\s*=\s*["'](?:https?:)?\/\//i, `${f.id} 不应引用外链`);
      assert.ok(!/\{\{|undefined|NaN|\[object/.test(html), `${f.id} 不应残留占位或异常值`);
      // 只统计真实元素（样式表里的 [data-ds-id="…"] 选择器不是节点）
      const declared = listElements(html).map(e => e.id).filter(Boolean);
      assert.equal(new Set(declared).size, declared.length, `${f.id} data-ds-id 重复`);
      const normalized = normalizeHtml(html);
      const kept = new Set(listElements(normalized).map(e => e.id));
      for (const id of declared) assert.ok(kept.has(id), `${f.id} 规范化后丢失 ${id}`);
      assert.equal(normalizeHtml(normalized), normalized, `${f.id} 规范化结果应稳定（幂等）`);
    }
  }
  // 工程校验通过（教学画布由教学模块创建，不在此模块内；验证器允许待接线目标）
  const validated = validateProject(structuredClone(p));
  assert.equal(validated.id, 'demo-landing');
  assert.equal(validated.links.length, p.links.length);
  // 确定性 + 幂等：同输入结果逐字节一致；重复调用不重复改写
  const again = build();
  assert.equal(JSON.stringify(again), JSON.stringify(p));
  const before = JSON.stringify(p);
  useLandingKits(p);
  assert.equal(JSON.stringify(p), before, 'useLandingKits 重复调用应幂等');
  // 原始 landingDemo() 不被污染：仍保留旧 lp-cmp-button 的 lp-start
  const fresh = landingDemo();
  assert.ok(fresh.boards[0].frames[0].html.includes('data-ds-id="lp-start" data-ds-component="lp-cmp-button"'));
  assert.ok(!fresh.design.includes('## 内置组件库的业务使用'));
  assert.equal(fresh.links.length, original.links.length);
  // 缺少业务画布时明确报错，便于主控发现上游演示结构变化
  const broken = structuredClone(original);
  broken.boards[0].frames = broken.boards[0].frames.filter(f => f.id !== 'lp-book');
  assert.throws(() => useLandingKits(broken), /缺少画布 lp-book/);
});


test('表单点击与回车都用 !trimmed 拒绝纯空白，正常输入仍可提交；品牌回顶落在页面顶部锚点', () => {
  const draft = structuredClone(p);
  draft.boards[0].frames.push({ id: 'lp-kit-a', name: '教学画布', x: 0, y: 0, width: 1440, height: 900, html: '<div data-ds-id="lp-kit-a-root">教学画布</div>' });
  const linkOf = (id: string) => draft.links.find(l => l.id === id)!;
  assert.equal(JSON.parse(linkOf('lp-l-err-name').value!).when, '!trimmed(lead.name)');
  assert.equal(JSON.parse(linkOf('lp-l-err-phone').value!).when, '!trimmed(lead.phone)');
  assert.equal(JSON.parse(linkOf('lp-l-enter-err-name').value!).when, '!trimmed(lead.name)');
  assert.equal(JSON.parse(linkOf('lp-l-enter-err-phone').value!).when, '!trimmed(lead.phone)');

  const api = engine(snapshot(draft));
  const setBind = (run: ReturnType<typeof api.start>, binding: string, value: string) => {
    const el = listElements(normalizeHtml(frame('lp-book', draft).html)).find(e => e.attrs['data-ds-bind'] === binding && e.tag === 'input');
    assert.ok(el, `缺少输入控件 ${binding}`);
    run.dispatch({ trigger: 'input', ids: [el!.id], binding, value });
  };
  const clickSubmit = (run: ReturnType<typeof api.start>) =>
    run.dispatch({ trigger: 'click', ids: ['lp-book-submit', 'lp-form-actions', 'lp-book-form'] });
  const pressEnter = (run: ReturnType<typeof api.start>, value: string) =>
    run.dispatch({ trigger: 'key', ids: ['lp-book-form'], key: 'Enter', value });

  // 点击提交：姓名只有空白 → 拦截并置 invalid
  let run = api.start('lp-flow-direct');
  setBind(run, 'lead.name', ' \t\u3000 '); setBind(run, 'lead.phone', '13800001234');
  let r = clickSubmit(run);
  assert.equal(r.visual, undefined, '纯空白姓名不应跳转');
  assert.equal(run.current(), 'lp-book');
  assert.equal(run.context('lp-book').invalid, true);
  // 电话只有空白 → 拦截
  setBind(run, 'lead.name', '钱工'); setBind(run, 'lead.phone', '  \t ');
  r = clickSubmit(run);
  assert.equal(r.visual, undefined, '纯空白电话不应跳转');
  assert.equal(run.current(), 'lp-book');
  assert.equal(run.context('lp-book').invalid, true);
  // 正常姓名与电话 → 跳转回执
  setBind(run, 'lead.name', '钱工'); setBind(run, 'lead.phone', '13600002222');
  assert.equal(clickSubmit(run).visual?.to, 'lp-success');
  assert.equal(run.current(), 'lp-success');

  // 回车提交：同一组 trimmed 条件生效
  run = api.start('lp-flow-direct');
  setBind(run, 'lead.name', '  '); setBind(run, 'lead.phone', '13600002222');
  r = pressEnter(run, '13600002222');
  assert.equal(r.visual, undefined, '纯空白姓名回车不应跳转');
  assert.equal(run.current(), 'lp-book');
  assert.equal(run.context('lp-book').invalid, true);
  setBind(run, 'lead.name', '孙工'); setBind(run, 'lead.phone', '\u3000 ');
  r = pressEnter(run, '\u3000 ');
  assert.equal(r.visual, undefined, '纯空白电话回车不应跳转');
  assert.equal(run.context('lp-book').invalid, true);
  setBind(run, 'lead.name', '孙工'); setBind(run, 'lead.phone', '13900003333');
  assert.equal(pressEnter(run, '13900003333').visual?.to, 'lp-success');
  assert.equal(run.current(), 'lp-success');

  // 品牌回顶：滚动目标是页头之前的零高度顶部锚点（粘性页头自身在滚动后仍可见，scrollIntoView 不会滚动）
  const brand = p.links.find(l => l.id === 'lp-l-nav-brand')!;
  assert.equal(brand.action, 'scroll');
  assert.equal(brand.targetElement, 'lp-home-top-anchor');
  const home = frame('lp-home').html;
  const anchor = byId(home, 'lp-home-top-anchor');
  assert.ok(anchor, '首页缺少顶部锚点 lp-home-top-anchor');
  assert.equal(anchor!.tag, 'span');
  assert.equal(anchor!.attrs['aria-hidden'], 'true');
  assert.ok(byId(home, 'lp-home-top')?.attrs.class?.includes('site-head'), '粘性页头节点 lp-home-top 保留');
  assert.ok(home.indexOf('lp-home-top-anchor') < home.indexOf('data-ds-id="lp-home-top">'), '顶部锚点应位于页头之前');
  assert.ok(home.includes('.top-anchor{display:block;width:0;height:0}'), '锚点不得占据版式高度');
  assert.ok(home.includes('.site-head{position:sticky;top:0;'), '桌面粘性页头视觉保留');
  // 引擎层面：回顶动作仍保持视觉动作且不离开首页
  const homeRun = api.start('lp-flow-tour');
  const scrollResult = homeRun.dispatch({ trigger: 'click', ids: ['lp-nav-brand', 'lp-home-top'] });
  assert.equal(scrollResult.visual?.id, 'lp-l-nav-brand');
  assert.equal(homeRun.current(), 'lp-home');
});

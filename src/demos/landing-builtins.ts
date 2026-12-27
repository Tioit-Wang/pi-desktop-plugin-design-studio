// 墨线 INKLINE · 让内置组件库（shadcn/ui、Bootstrap 官方、Native）真正进入企业落地页的业务页面。
// 只原地转换传入的 landingDemo() 深拷贝：保留全部原型节点 ID、连线、表单绑定、linkedTo 与既有项目组件；
// 不写脚本、不引外链，所有实例都经 ./kit 的真实内置 catalog + renderInstance 生成。
import { framesOf, type Frame, type Project } from '../model';
import { kit } from './kit';

/* ------------------------------------------------------------------ 稳定的字符串替换工具 */
const fail = (message: string): never => {
  throw Error(`landing-builtins: ${message}`);
};

/** 替换唯一锚点；找不到或匹配多次立即报错，避免页面结构悄悄漂移。 */
function replaceOnce(html: string, from: string, to: string, label: string): string {
  const at = html.indexOf(from);
  if (at < 0) fail(`${label} 未找到锚点`);
  if (html.indexOf(from, at + from.length) >= 0) fail(`${label} 锚点不唯一`);
  return html.slice(0, at) + to + html.slice(at + from.length);
}

/** 按正则替换且必须恰好命中一次。 */
function replacePattern(html: string, pattern: RegExp, to: string, label: string): string {
  let count = 0;
  const next = html.replace(pattern, () => {
    count += 1;
    return to;
  });
  if (count !== 1) fail(`${label} 命中 ${count} 次（期望 1 次）`);
  return next;
}

/** 只改写第一个指定标签的开始标签，保留实例的其余属性与元数据。 */
function openTag(html: string, tag: string, patch: (open: string) => string, label: string): string {
  let count = 0;
  const next = html.replace(new RegExp(`<${tag}\\b[^>]*>`), match => {
    count += 1;
    return patch(match);
  });
  if (count !== 1) fail(`${label} 缺少 <${tag}> 开始标签`);
  return next;
}

function must(html: string, needle: string, label: string): string {
  if (!html.includes(needle)) fail(`${label} 补丁未生效（缺少 ${needle}）`);
  return html;
}

function frameOf(p: Project, id: string): Frame {
  const frame = framesOf(p).find(item => item.id === id);
  return frame ?? fail(`缺少画布 ${id}`);
}

/* ------------------------------------------------------------------ 内置组件实例：业务页面上的真实替换 */

/** 首页导航「组件教学」入口图标（原创内联 SVG，与品牌标记同一墨线语言）。 */
const ICON_BOOK = `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.3 3.6 8 2.3l5.7 1.3v9.1L8 11.4l-5.7 1.3V3.6Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 2.3v9.1" stroke="currentColor" stroke-width="1.5"/></svg>`;

/** 真实表单控件：把项目绑定写到真实 input/select 上（Bootstrap 控件的外层 div 只持有节点 ID）。 */
function bindControl(html: string, tag: string, attrs: string, ariaLabel: string, label: string): string {
  return openTag(html, tag, open => open
    .replace(/\baria-label="[^"]*"/, `aria-label="${ariaLabel}"`)
    .replace(new RegExp(`^<${tag}\\b`), `<${tag} ${attrs}`), label);
}

/* 首页 / 手机端：lp-start 用 shadcn/ui 按钮承接主行动；次要行动用 Native 按钮；导航新增教学入口。 */
function homeWithKits(html: string): string {
  const start = kit('kit-shadcn-button', 'lp-start', { text: '预约演示' });
  const secondary = kit('kit-native-button', 'lp-hero-product', { text: '了解 M1 机器人' }, '次要');
  let out = replacePattern(
    html,
    /<div class="hero-actions" data-ds-id="lp-hero-actions">[\s\S]*?<\/div>/,
    `<div class="hero-actions" data-ds-id="lp-hero-actions">${start}${secondary}</div>`,
    '首页首屏行动区',
  );
  const learn = `<button type="button" class="learn-link" data-ds-id="lp-learn" aria-label="组件教学：查看内置组件的业务使用教学" title="内置组件怎么搭 · 组件教学">${ICON_BOOK}<span>组件教学</span></button>`;
  out = replaceOnce(
    out,
    '<button type="button" class="nav-cta" data-ds-id="lp-nav-book">',
    `${learn}<button type="button" class="nav-cta" data-ds-id="lp-nav-book">`,
    '首页导航',
  );
  return withKitCss(out, BUTTON_KIT_CSS + HOME_KIT_CSS);
}

/* 产品页（默认与 long 状态页同构）：主 CTA 用 Bootstrap 官方 .btn-primary；返回用 Native 按钮。 */
function productWithKits(html: string): string {
  const book = kit('kit-bootstrap-button', 'lp-product-book', { text: '预约演示' });
  const home = kit('kit-native-button', 'lp-product-home', { text: '返回首页' }, '次要');
  let out = replacePattern(
    html,
    /<div class="info-actions" data-ds-id="lp-product-actions">[\s\S]*?<\/div>/,
    `<div class="info-actions" data-ds-id="lp-product-actions">${book}${home}</div>`,
    '产品页操作区',
  );
  return withKitCss(out, BUTTON_KIT_CSS + PRODUCT_KIT_CSS);
}

/* 预约表单：文本/选择/同意控件分别来自三个内置库，全部保持原有 data-ds-bind 与校验链路。 */
function bookWithKits(html: string): string {
  // 姓名：shadcn/ui 输入框（根元素即真实 input，绑定直接落在根上）
  let name = kit('kit-shadcn-input', 'lp-field-name', { text: '如：陈工' });
  name = bindControl(name, 'input', 'data-ds-bind="lead.name" autocomplete="name" aria-required="true"', '姓名', '姓名输入框');
  must(name, 'data-ds-bind="lead.name"', '姓名输入框');
  name = must(name, 'aria-label="姓名"', '姓名输入框');

  // 公司：Native 输入框
  let company = kit('kit-native-input', 'lp-field-company', { text: '如：苏州明启精密' });
  company = bindControl(company, 'input', 'data-ds-bind="lead.company" autocomplete="organization"', '公司', '公司输入框');
  company = must(company, 'data-ds-bind="lead.company"', '公司输入框');

  // 联系电话：Bootstrap 官方 .form-control；外层 div[data-ds-bs] 持有节点 ID，真实 input 承载绑定与 tel 类型
  let phone = kit('kit-bootstrap-input', 'lp-field-phone', { text: '手机或座机' });
  phone = openTag(phone, 'input', open => open
    .replace(/\btype="[^"]*"/, 'type="tel"')
    .replace(/\baria-label="[^"]*"/, 'aria-label="联系电话"')
    .replace(/^<input\b/, '<input data-ds-bind="lead.phone" inputmode="tel" autocomplete="tel" aria-required="true"'), '联系电话输入框');
  phone = must(phone, 'type="tel"', '联系电话输入框');
  phone = must(phone, 'data-ds-bind="lead.phone"', '联系电话输入框');

  // 意向机型：Native 选择器；保留原三个 value 与 lp-opt-* 节点
  let interest = kit('kit-native-select', 'lp-field-interest', { text: 'M1 标准版', slot: 'M1-L 长臂版' });
  interest = bindControl(interest, 'select', 'data-ds-bind="lead.interest"', '意向机型', '意向机型选择器');
  const options = '<option value="M1 标准版" data-ds-id="lp-opt-std">M1 标准版 · 12 kg / 1,300 mm</option>'
    + '<option value="M1-L 长臂版" data-ds-id="lp-opt-long">M1-L 长臂版 · 8 kg / 1,800 mm</option>'
    + '<option value="尚未确定" data-ds-id="lp-opt-tbd">尚未确定，需要选型建议</option>';
  interest = replacePattern(
    interest,
    /<option\b[^>]*>M1 标准版<\/option>\s*<option\b[^>]*>M1-L 长臂版<\/option>/,
    options,
    '意向机型选项',
  );

  // 项目需求：Native 输入框
  let note = kit('kit-native-input', 'lp-field-note', { text: '如：3C 装配上下料，节拍要求 3 s' });
  note = bindControl(note, 'input', 'data-ds-bind="lead.note"', '项目需求（选填）', '项目需求输入框');
  note = must(note, 'data-ds-bind="lead.note"', '项目需求输入框');

  // 同意开关：Bootstrap 官方 .form-switch；外层容器保留节点 ID，内层 checkbox 承载 lead.consent
  let consent = kit('kit-bootstrap-check', 'lp-field-consent', {
    text: '我同意墨线使用以上信息联系我安排演示（演示数据，不会真实提交或外发）。',
  });
  consent = openTag(consent, 'input', open => open.replace(/^<input\b/, '<input data-ds-bind="lead.consent"'), '同意开关');
  consent = must(consent, 'data-ds-bind="lead.consent"', '同意开关');

  // 提交预约：shadcn/ui 按钮；点击/回车仍走 lp-book-submit 与 lp-book-form 的原连线
  const submit = kit('kit-shadcn-button', 'lp-book-submit', { text: '提交预约' });

  let out = replacePattern(html, /<input\b[^>]*\bdata-ds-id="lp-field-name"[^>]*>/, name, '姓名输入框');
  out = replacePattern(out, /<input\b[^>]*\bdata-ds-id="lp-field-company"[^>]*>/, company, '公司输入框');
  out = replacePattern(out, /<input\b[^>]*\bdata-ds-id="lp-field-phone"[^>]*>/, phone, '联系电话输入框');
  out = replacePattern(out, /<select\b[^>]*\bdata-ds-id="lp-field-interest"[^>]*>[\s\S]*?<\/select>/, interest, '意向机型选择器');
  out = replacePattern(out, /<input\b[^>]*\bdata-ds-id="lp-field-note"[^>]*>/, note, '项目需求输入框');
  out = replacePattern(
    out,
    /<label class="consent" data-ds-id="lp-f-consent">[\s\S]*?<\/label>/,
    `<div class="consent" data-ds-id="lp-f-consent">${consent}</div>`,
    '同意声明',
  );
  out = replacePattern(
    out,
    /<button type="button" class="btn btn-primary btn-lg" data-ds-id="lp-book-submit">[\s\S]*?<\/button>/,
    submit,
    '提交预约按钮',
  );
  return withKitCss(out, BUTTON_KIT_CSS + BOOK_KIT_CSS);
}

/* 回执页：主行动 shadcn/ui 按钮；「返回修改预约」用 Bootstrap 官方 outline 按钮（墨色幽灵）。 */
function successWithKits(html: string): string {
  const home = kit('kit-shadcn-button', 'lp-success-home', { text: '返回首页' });
  const back = kit('kit-bootstrap-button', 'lp-success-back', { text: '返回修改预约' }, '次要');
  const out = replacePattern(
    html,
    /<div class="receipt-actions" data-ds-id="lp-receipt-actions">[\s\S]*?<\/div>/,
    `<div class="receipt-actions" data-ds-id="lp-receipt-actions">${home}${back}</div>`,
    '回执操作区',
  );
  return withKitCss(out, BUTTON_KIT_CSS);
}

/* ------------------------------------------------------------------ 品牌桥接样式（只补充尺寸、颜色、焦点与状态反馈） */
function withKitCss(html: string, css: string): string {
  const at = html.indexOf('</style>');
  if (at < 0) fail('页面缺少样式锚点');
  const end = at + '</style>'.length;
  return html.slice(0, end) + `<style data-ds-kits="landing">${css}</style>` + html.slice(end);
}

/* 选择器只用 data-ds-id / data-ds-bs 与库自身的类名：既避免误伤旧页面，也避免把内置组件
 * 的 data-ds-component 标记写进样式文本而被 registerKits 误判成「用到了该组件」。 */
const SHADCN_BUTTON_SEL = ':is([data-ds-id="lp-start"],[data-ds-id="lp-book-submit"],[data-ds-id="lp-success-home"])';
const NATIVE_BUTTON_SEL = ':is([data-ds-id="lp-hero-product"],[data-ds-id="lp-product-home"])';

const BUTTON_KIT_CSS = `
${SHADCN_BUTTON_SEL}{--primary:var(--accent);display:inline-flex!important;align-items:center;justify-content:center!important;min-height:48px!important;height:48px;padding:0 24px!important;border-radius:8px!important;font-family:var(--font-body)!important;font-size:15px!important;font-weight:600!important;line-height:1!important;letter-spacing:.03em!important;white-space:nowrap;transition:background-color .18s,color .18s,transform .18s var(--ease),box-shadow .18s var(--ease)!important}
${SHADCN_BUTTON_SEL}:hover{--button-bg:var(--accent-press);transform:translateY(-1px)}
${SHADCN_BUTTON_SEL}:active{transform:translateY(0) scale(.985)}
${SHADCN_BUTTON_SEL}:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
${NATIVE_BUTTON_SEL}{--primary:var(--ink);display:inline-flex!important;align-items:center;justify-content:center!important;min-height:48px!important;height:48px;padding:0 22px!important;border-radius:8px!important;background:transparent!important;color:var(--ink)!important;border:1px solid var(--ink)!important;font-family:var(--font-body)!important;font-size:15px!important;font-weight:600!important;line-height:1!important;letter-spacing:.03em!important;white-space:nowrap;cursor:pointer;transition:background-color .18s,color .18s,border-color .18s,transform .18s var(--ease)!important}
${NATIVE_BUTTON_SEL}:hover{background:var(--ink)!important;color:var(--paper)!important;transform:translateY(-1px)}
${NATIVE_BUTTON_SEL}:active{transform:translateY(0) scale(.985)}
${NATIVE_BUTTON_SEL}:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
[data-ds-bs]:has(>.btn){display:inline-flex;max-width:100%;min-width:0}
[data-ds-bs] .btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 22px;border-radius:8px;font-family:var(--font-body);font-size:15px;font-weight:600;line-height:1;letter-spacing:.03em;white-space:nowrap}
[data-ds-bs] .btn-primary{--bs-btn-color:#fff;--bs-btn-bg:var(--accent);--bs-btn-border-color:var(--accent);--bs-btn-hover-color:#fff;--bs-btn-hover-bg:var(--accent-press);--bs-btn-hover-border-color:var(--accent-press);--bs-btn-active-color:#fff;--bs-btn-active-bg:var(--accent-press);--bs-btn-active-border-color:var(--accent-press);--bs-btn-focus-shadow-rgb:232,69,28}
[data-ds-bs] .btn-outline-primary{--bs-btn-color:var(--ink);--bs-btn-border-color:var(--ink);--bs-btn-hover-color:var(--paper);--bs-btn-hover-bg:var(--ink);--bs-btn-hover-border-color:var(--ink);--bs-btn-active-color:var(--paper);--bs-btn-active-bg:var(--ink);--bs-btn-active-border-color:var(--ink);--bs-btn-focus-shadow-rgb:20,24,28}
[data-ds-bs] .btn:focus-visible{outline:2px solid var(--ink);outline-offset:3px;box-shadow:none}
@media (prefers-reduced-motion:reduce){${SHADCN_BUTTON_SEL}:hover,${SHADCN_BUTTON_SEL}:active,${NATIVE_BUTTON_SEL}:hover,${NATIVE_BUTTON_SEL}:active{transform:none}}
`;

const HOME_KIT_CSS = `
[data-ds-id="lp-home-top"]>.learn-link{margin-left:auto}
[data-ds-id="lp-home-top"]>.nav-cta{margin-left:0}
.learn-link{display:inline-flex;align-items:center;gap:6px;flex:none;height:36px;padding:0 11px;border:1px solid var(--border);border-radius:8px;background:transparent;color:var(--text);font:600 13px/1 var(--font-body);letter-spacing:.04em;white-space:nowrap;cursor:pointer;transition:background-color .18s,border-color .18s,color .18s,transform .18s var(--ease)}
.learn-link svg{width:15px;height:15px;flex:none;color:var(--accent);transition:transform .2s var(--ease)}
.learn-link:hover{background:var(--surface);border-color:var(--ink);transform:translateY(-1px)}
.learn-link:hover svg{transform:translateY(-1px) rotate(-6deg)}
.learn-link:active{transform:translateY(0) scale(.98)}
@media (max-width:760px){[data-ds-id="lp-home-top"]{gap:8px}.learn-link{height:34px;padding:0 8px;font-size:12.5px}.learn-link svg{width:14px;height:14px}}
@media (max-width:360px){.learn-link span{display:none}}
@media (prefers-reduced-motion:reduce){.learn-link:hover,.learn-link:active,.learn-link:hover svg{transform:none}}
`;

const PRODUCT_KIT_CSS = `
@media (max-width:760px){.info-actions>[data-ds-bs],.info-actions>[data-ds-id="lp-product-home"]{flex:1 1 auto}.info-actions>[data-ds-bs] .btn,.info-actions>[data-ds-id="lp-product-home"]{width:100%}}
`;

const BOOK_KIT_CSS = `
.book .field input[data-ds-id],.book .field [data-ds-bs]{width:100%;min-width:0}
.field [data-ds-bs]{display:block;min-width:0}
.field [data-ds-id="lp-field-name"]{--primary:var(--focus);height:44px;background:var(--surface)!important;border-color:var(--border)!important;border-radius:8px!important;font-family:var(--font-body)!important;font-size:14.5px!important}
.field [data-ds-id="lp-field-name"]:focus{background:#fff!important;border-color:var(--ink)!important;box-shadow:0 0 0 3px rgba(232,69,28,.18)!important}
.consent{cursor:default}
.consent [data-ds-id="lp-field-consent"]{flex:1 1 auto;min-width:0}
.consent .form-check{display:flex;align-items:flex-start;gap:10px;min-height:0;margin:0;padding-left:0;font-size:12.5px;line-height:1.6;color:var(--text-soft)}
.consent .form-check .form-check-input{float:none;flex:none;width:34px;height:18px;margin:2px 0 0;cursor:pointer}
.consent .form-check .form-check-input:checked{background-color:var(--ink);border-color:var(--ink)}
.consent .form-check .form-check-input:focus{border-color:var(--ink);box-shadow:0 0 0 3px rgba(232,69,28,.2)}
.consent .form-check .form-check-label{padding-top:1px;cursor:pointer;color:var(--text-soft)}
.form-actions>[data-ds-id="lp-book-submit"]{min-height:54px!important;height:54px;padding:0 28px!important;font-size:16px!important}
@media (max-width:760px){.form-actions>[data-ds-id="lp-book-submit"]{flex:1 1 auto}}
`;

/* ------------------------------------------------------------------ 设计契约补记：记录内置组件在业务页的真实使用方式 */
const KIT_DESIGN = `## 内置组件库的业务使用（shadcn/ui 适配库 · Bootstrap 官方 · Native）

内置组件同样由真实内置 catalog 定义、经 renderInstance 生成实例后进入业务页面，不是附加样板：只用到的组件定义登记进工程组件库，Bootstrap 页面由 registerKits 注入官方离线 CSS（@scope 限定在 [data-ds-bs] 内）。所有内置实例保留原原型节点 ID、连线与表单绑定，继续走原有路由、校验与模拟数据。

- 首页 lp-home（手机端 lp-mobile 经 linkedTo="lp-home" 共享同一份响应式源码）
  - lp-start = kit-shadcn-button（文字「预约演示」）：首屏唯一主行动，直接可点、不依赖脚本；品牌桥接把配色/尺寸对齐墨线（橙红底、48px 高、8px 圆角、墨线正文体），保留 shadcn 的弱投影与悬停/按压反馈。
  - lp-hero-product = kit-native-button（次要变体）：原生按钮承载幽灵行动，与项目组件共用墨色描边规范；底部行动区仍用 lp-cmp-button。
  - lp-learn = 首页顶栏「组件教学」入口（真实按钮，桌面与手机端均可见），点击导航到教学画布 lp-kit-a，由教学模块创建画布，本模块只声明连线 lp-l-learn。
- 产品页 lp-product（默认与 long 状态页同时替换）
  - lp-product-book = kit-bootstrap-button（官方 .btn.btn-primary）：外层 [data-ds-bs] 容器持有节点 ID，点击内部按钮沿 composedPath 冒泡命中；用官方按钮变量把主色改为墨线橙红，悬停/按下沿用 Bootstrap 官方状态。
  - lp-product-home = kit-native-button（次要变体）。
- 预约页 lp-book
  - lp-field-name = kit-shadcn-input（data-ds-bind="lead.name"，保留 autocomplete 与 aria-required，输入即清除错误）。
  - lp-field-phone = kit-bootstrap-input（官方 .form-control）：外层 div 持有节点 ID，type="tel"、inputmode 与 data-ds-bind="lead.phone" 写在内层真实 input 上。
  - lp-field-company / lp-field-note = kit-native-input；lp-field-interest = kit-native-select（保留 M1 标准版 / M1-L 长臂版 / 尚未确定 三个 value 与 lp-opt-* 节点）。
  - lp-field-consent = kit-bootstrap-check（官方 .form-switch）：外层容器保留节点 ID，内层 checkbox 承载 data-ds-bind="lead.consent"；.consent 改为 div 容器以避免嵌套 label。
  - lp-book-submit = kit-shadcn-button（点击与回车仍先校验后跳转，错误条与已填内容保留）；lp-book-back 保持原 .btn.btn-ghost。
- 回执页 lp-success
  - lp-success-home = kit-shadcn-button；lp-success-back = kit-bootstrap-button 次要变体（官方 .btn-outline-primary 调成墨色幽灵按钮），「返回修改预约」的返回动作不变。
- 共用规则与注意
  - 既有项目组件 lp-cmp-button / lp-cmp-tag / lp-cmp-metric 与规范板实例全部保留，可在组件面板继续统一维护；saveMain 仍会同步首页底部与规范板。
  - Bootstrap 控件有外层 div[data-ds-bs]：品牌样式通过 [data-ds-id] 与库自身类名（.btn / .form-control / .form-check）定位，不依赖原来的 .lp-cmp-btn / .btn-lg；表单绑定必须写在真实 input/select 控件上，点击连线写在持有节点 ID 的外层。
  - 每页注入的 <style data-ds-kits="landing"> 只做品牌桥接（尺寸、颜色、焦点环、悬停/按下反馈）；库的类名、结构、官方 CSS 与实例元数据保持原样。可在组件面板重渲染内置实例，但重渲染表单控件后需保留 data-ds-bind 与选项值。
  - 焦点环统一 2px、偏移 3px；prefers-reduced-motion 下关闭按钮位移；不新增脚本、外链或真实后端。新增控件同样属于演示界面，演示数据标注不变。`;

/* ------------------------------------------------------------------ 入口：原地转换已深拷贝的 landingDemo() */
export function useLandingKits(p: Project): void {
  const home = frameOf(p, 'lp-home');
  // 幂等保护：已经接入过内置组件的工程直接返回，便于测试与主控重复调用。
  if (home.html.includes('data-ds-kits="landing"')) return;

  home.html = homeWithKits(home.html);
  // 关联视口直接保持同一份源码与 linkedTo 原串（'lp-home'），由主控规范化阶段继续同步。
  for (const frame of framesOf(p)) {
    if (frame.linkedTo === 'lp-home') frame.html = homeWithKits(frame.html);
  }

  const product = frameOf(p, 'lp-product');
  product.html = productWithKits(product.html);
  if (product.states) {
    for (const key of Object.keys(product.states)) product.states[key] = productWithKits(product.states[key]);
  }

  const book = frameOf(p, 'lp-book');
  book.html = bookWithKits(book.html);

  const success = frameOf(p, 'lp-success');
  success.html = successWithKits(success.html);

  // 教学入口：真实原型连线，节点 lp-learn 在首页顶栏；教学画布 lp-kit-a 由教学模块创建。
  if (!p.links.some(link => link.id === 'lp-l-learn')) {
    p.links.push({
      id: 'lp-l-learn', from: 'lp-home', trigger: 'click', action: 'navigate', to: 'lp-kit-a',
      elementId: 'lp-learn', transition: 'fade', duration: 260,
    });
  }

  // 设计契约里记录业务使用方式；保留原有全部章节。
  p.design = `${p.design}\n\n${KIT_DESIGN}`;
}

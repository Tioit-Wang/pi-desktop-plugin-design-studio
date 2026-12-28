// 墨线 INKLINE · 企业落地页示例的页面源码（离线 HTML + CSS + 原创内联 SVG）。
// 这里只负责"长什么样"和"页面里有什么节点"；工程、链接、流程与画板在 landing.ts 里组装。
import { renderInstance, type Instance } from '../components/instances';
import type { ComponentDef } from '../model';
import { BASE_CSS, HOME_CSS, PRODUCT_CSS, BOOK_CSS, SUCCESS_CSS, SPEC_CSS } from './landing-css';

/* ------------------------------------------------------------------ 素材（ASCII SVG → base64，Node 与浏览器通用） */
const MARK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#14181C"/><path d="M8.5 22.5L22.5 8.5" fill="none" stroke="#E8451C" stroke-width="4" stroke-linecap="round"/><circle cx="22.5" cy="22.5" r="3.5" fill="#F4F0E7"/></svg>';
const JOINT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="25" fill="none" stroke="#14181C" stroke-width="6"/><circle cx="32" cy="32" r="10" fill="#E8451C"/><path d="M32 7V19M32 45V57M7 32H19M45 32H57" fill="none" stroke="#14181C" stroke-width="6" stroke-linecap="round"/></svg>';
const b64 = (ascii: string) => 'data:image/svg+xml;base64,' + btoa(ascii);
export const ASSET_MARK = b64(MARK_SVG);
export const ASSET_JOINT = b64(JOINT_SVG);
export const DEMO_ASSETS = [
  { id: 'lp-asset-mark', name: '墨线 · 品牌标记', kind: 'svg' as const, data: ASSET_MARK, tags: ['品牌', '标记'], favorite: true },
  { id: 'lp-asset-joint', name: '一体化关节模组 · 图标', kind: 'svg' as const, data: ASSET_JOINT, tags: ['产品', '图标'] },
];

/* ------------------------------------------------------------------ 可复用组件（项目组件库，真实实例由 renderInstance 生成） */
export const COMPONENTS: ComponentDef[] = [
  {
    id: 'lp-cmp-button', name: '行动按钮', library: '项目组件', version: 1,
    description: '每屏唯一主行动；幽灵变体用于次级行动；禁用态不响应指针。',
    props: { label: '预约演示' },
    html: `<button type="button" class="lp-cmp-btn" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;height:48px;padding:0 22px;border:1px solid var(--btn-bd,var(--accent,#E8451C));border-radius:8px;background:var(--btn-bg,var(--accent,#E8451C));color:var(--btn-fg,#fff);font:600 15px/1 var(--font-body,'Microsoft YaHei',sans-serif);letter-spacing:.03em;white-space:nowrap;cursor:pointer">{{label}}<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`,
    variants: {
      幽灵: `<button type="button" class="lp-cmp-btn lp-cmp-btn-ghost" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;height:48px;padding:0 22px;border:1px solid var(--btn-bd,var(--ink,#14181C));border-radius:8px;background:var(--btn-bg,transparent);color:var(--btn-fg,var(--ink,#14181C));font:600 15px/1 var(--font-body,'Microsoft YaHei',sans-serif);letter-spacing:.03em;white-space:nowrap;cursor:pointer">{{label}}<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`,
    },
  },
  {
    id: 'lp-cmp-tag', name: '技术标签', library: '项目组件', version: 1,
    description: '描边变体用于技术标签，墨色变体用于年份或状态标记。',
    props: { label: '六轴力控' },
    html: `<span style="display:inline-flex;align-items:center;gap:8px;height:30px;padding:0 12px;border:1px solid var(--ink,#14181C);border-radius:999px;background:var(--tag-bg,transparent);color:var(--tag-fg,var(--ink,#14181C));font:600 11.5px/1 var(--font-body,'Microsoft YaHei',sans-serif);letter-spacing:.08em;white-space:nowrap"><i style="display:block;width:6px;height:6px;border-radius:50%;background:var(--tag-dot,var(--accent,#E8451C));flex:none"></i>{{label}}</span>`,
    variants: {
      墨色: `<span style="display:inline-flex;align-items:center;gap:8px;height:30px;padding:0 12px;border:1px solid var(--ink,#14181C);border-radius:999px;background:var(--tag-bg,var(--ink,#14181C));color:var(--tag-fg,var(--paper,#F4F0E7));font:600 11.5px/1 var(--font-body,'Microsoft YaHei',sans-serif);letter-spacing:.08em;white-space:nowrap"><i style="display:block;width:6px;height:6px;border-radius:50%;background:var(--tag-dot,var(--accent,#E8451C));flex:none"></i>{{label}}</span>`,
    },
  },
  {
    id: 'lp-cmp-metric', name: '规格指标', library: '项目组件', version: 1,
    description: '数值与标签成对出现；单位交给正文体，橙红变体只用于关键指标。',
    props: { value: '±0.02 mm', label: '重复定位精度' },
    html: `<div style="display:flex;flex-direction:column;gap:6px;min-width:108px"><strong style="font:600 30px/1 var(--font-display,'Bahnschrift',sans-serif);letter-spacing:-.01em;color:var(--metric-ink,var(--ink,#14181C));white-space:nowrap">{{value}}</strong><span style="font:12px/1.4 var(--font-body,'Microsoft YaHei',sans-serif);letter-spacing:.05em;color:var(--muted,#6E6B62)">{{label}}</span></div>`,
    variants: {
      橙红: `<div style="display:flex;flex-direction:column;gap:6px;min-width:108px"><strong style="font:600 30px/1 var(--font-display,'Bahnschrift',sans-serif);letter-spacing:-.01em;color:var(--metric-ink,var(--accent,#E8451C));white-space:nowrap">{{value}}</strong><span style="font:12px/1.4 var(--font-body,'Microsoft YaHei',sans-serif);letter-spacing:.05em;color:var(--muted,#6E6B62)">{{label}}</span></div>`,
    },
  },
];

export type Place = { values?: Record<string, string>; variant?: string; state?: '默认' | '禁用' | '选中' };
/** 真实实例：交给引擎的 renderInstance 渲染，再把随机 el- 子节点 ID 收敛为确定性的 lp- 前缀。 */
export function place(id: string, defId: string, opts: Place = {}): string {
  const def = COMPONENTS.find(c => c.id === defId);
  if (!def) throw Error('未知组件：' + defId);
  const options: Instance = { values: opts.values ?? {}, variant: opts.variant ?? '', state: opts.state ?? '默认' };
  const html = renderInstance(structuredClone(def), options, COMPONENTS, id);
  let n = 0;
  return html.replace(/data-ds-id="el-[^"]+"/g, () => `data-ds-id="${id}-${++n}"`);
}

/* ------------------------------------------------------------------ 图标 */
const ICON_ARROW = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_CHECK = `<svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2 7.4l3.2 3.2L12 3.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_CHECK_BIG = `<svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M5 14.6l6 6L23.4 7.6" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_ALERT = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.6" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.6v4.2M8 11.2v.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
const ICON_GEAR = `<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><circle cx="24" cy="24" r="9" stroke="currentColor" stroke-width="2.6"/><circle cx="24" cy="24" r="3" fill="currentColor"/><path d="M24 6v6M24 36v6M6 24h6M36 24h6M11.3 11.3l4.2 4.2M32.5 32.5l4.2 4.2M36.7 11.3l-4.2 4.2M15.5 32.5l-4.2 4.2" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`;
const ICON_PROBE = `<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M4 24h12M16 24l9-11h11M25 24l9 11h10M36 13v22" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="24" r="3.2" fill="currentColor"/></svg>`;
const ICON_FLASK = `<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M19 6h10M21 6v12L11 38a4.6 4.6 0 0 0 4 7h18a4.6 4.6 0 0 0 4-7L27 18V6M15.5 31h17" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="22" cy="36.5" r="2" fill="currentColor"/><circle cx="28" cy="38.5" r="1.4" fill="currentColor"/></svg>`;

const mark = (size = 30) => `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#14181C"/><path d="M8.5 22.5L22.5 8.5" fill="none" stroke="#E8451C" stroke-width="4" stroke-linecap="round"/><circle cx="22.5" cy="22.5" r="3.5" fill="#F4F0E7"/></svg>`;

/* ------------------------------------------------------------------ 原创主视觉：M1 六轴协作机器人（内联 SVG） */
const HERO_ART = `<svg data-ds-id="lp-art-svg" class="hero-svg" viewBox="0 0 620 560" role="img" aria-label="墨线 M1 六轴协作机器人示意图：深墨底座、橙红上臂与夹爪正在夹取一件精密环件">
<defs><pattern id="lpHeroGrid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#14181C" stroke-opacity=".07" stroke-width="1"/></pattern></defs>
<rect x="0" y="0" width="620" height="560" rx="18" fill="url(#lpHeroGrid)"/>
<circle cx="384" cy="252" r="216" fill="none" stroke="#14181C" stroke-opacity=".2" stroke-width="1.2" stroke-dasharray="2 9"/>
<circle cx="384" cy="252" r="180" fill="#E8451C"/>
<path d="M384 30V52M384 452V474M162 252H184M584 252H606" fill="none" stroke="#14181C" stroke-width="1.5" stroke-opacity=".5"/>
<path d="M40 424h22M40 424v-22M580 92h-22M580 92v22" fill="none" stroke="#14181C" stroke-width="1.5" stroke-opacity=".45"/>
<path d="M28 512H592" fill="none" stroke="#14181C" stroke-width="1.5"/>
<path d="M60 506v12M120 506v12M180 506v12M240 506v12M300 506v12M360 506v12M420 506v12M480 506v12M540 506v12" fill="none" stroke="#14181C" stroke-width="1.2" stroke-opacity=".4"/>
<ellipse cx="296" cy="514" rx="206" ry="10" fill="#14181C" opacity=".1"/>
<path d="M288 368L357.5 188L531 342" fill="none" stroke="#14181C" stroke-width="2.2" stroke-dasharray="3 8" stroke-linecap="round" opacity=".48"/>
<circle cx="357.5" cy="188" r="7" fill="none" stroke="#14181C" stroke-width="2.2" stroke-dasharray="3 6" opacity=".5"/>
<circle cx="531" cy="342" r="7" fill="none" stroke="#14181C" stroke-width="2.2" stroke-dasharray="3 6" opacity=".5"/>
<rect x="186" y="466" width="204" height="46" rx="12" fill="#14181C"/>
<rect x="206" y="454" width="164" height="16" rx="8" fill="#2E353B"/>
<rect x="238" y="487" width="100" height="4" rx="2" fill="#3A424A"/>
<circle cx="222" cy="492" r="3.4" fill="#E8451C"/><circle cx="354" cy="492" r="3.4" fill="#E8451C"/>
<path d="M288 458V392" fill="none" stroke="#14181C" stroke-width="60" stroke-linecap="round"/>
<path d="M270 438V400" fill="none" stroke="#FBF9F4" stroke-width="5" stroke-linecap="round" opacity=".22"/>
<path d="M288 368L178 204" fill="none" stroke="#E8451C" stroke-width="52" stroke-linecap="round"/>
<path d="M283 352L188 216" fill="none" stroke="#FBF9F4" stroke-width="4" stroke-linecap="round" opacity=".32"/>
<path d="M178 204L404 150" fill="none" stroke="#14181C" stroke-width="36" stroke-linecap="round"/>
<path d="M204 195L388 152" fill="none" stroke="#FBF9F4" stroke-width="4" stroke-linecap="round" opacity=".18"/>
<circle cx="178" cy="204" r="38" fill="#FBF9F4" stroke="#14181C" stroke-width="9"/>
<circle cx="178" cy="204" r="25" fill="none" stroke="#14181C" stroke-width="1.5" opacity=".22"/>
<circle cx="178" cy="204" r="13" fill="#E8451C"/>
<circle cx="288" cy="368" r="36" fill="#FBF9F4" stroke="#14181C" stroke-width="8"/>
<circle cx="288" cy="368" r="13" fill="#E8451C"/>
<circle cx="404" cy="150" r="32" fill="#14181C"/>
<circle cx="404" cy="150" r="20" fill="none" stroke="#E8451C" stroke-width="6"/>
<circle cx="404" cy="150" r="6.5" fill="#FBF9F4"/>
<path d="M482 228L404 150" fill="none" stroke="#2E353B" stroke-width="26" stroke-linecap="round"/>
<path d="M482 228L404 150" fill="none" stroke="#4A535C" stroke-width="4" stroke-linecap="round" opacity=".6"/>
<path d="M460.8 249.2L503.2 206.8" fill="none" stroke="#14181C" stroke-width="12" stroke-linecap="round"/>
<path d="M460.8 249.2L484.8 273.2" fill="none" stroke="#14181C" stroke-width="8" stroke-linecap="round"/>
<path d="M503.2 206.8L527.2 230.9" fill="none" stroke="#14181C" stroke-width="8" stroke-linecap="round"/>
<circle cx="482" cy="228" r="15" fill="#14181C"/><circle cx="482" cy="228" r="5" fill="#FBF9F4"/>
<circle cx="513" cy="259" r="27" fill="#14181C"/>
<circle cx="513" cy="259" r="15.5" fill="#F3EEE4"/>
<circle cx="513" cy="259" r="21.5" fill="none" stroke="#E8451C" stroke-width="3" stroke-dasharray="34 101" stroke-linecap="round" transform="rotate(-40 513 259)"/>
<path d="M60 84h16M68 76v16M540 468h14M547 461v14" fill="none" stroke="#14181C" stroke-width="1.5" opacity=".45"/>
</svg>`;

/* 深色技术底座插画：工作空间与运动学示意 */
const TECH_ART = `<svg data-ds-id="lp-tech-svg" class="tech-svg" viewBox="0 0 560 420" role="img" aria-label="M1 工作空间与运动学示意：机械臂在半径 1300 毫米的包络内运动">
<defs><pattern id="lpTechGrid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0V36" fill="none" stroke="#F4F0E7" stroke-opacity=".07" stroke-width="1"/></pattern></defs>
<rect width="560" height="420" rx="16" fill="url(#lpTechGrid)"/>
<circle cx="300" cy="236" r="186" fill="none" stroke="#F4F0E7" stroke-opacity=".14" stroke-width="1.2"/>
<path d="M110 236A190 190 0 0 1 366 72" fill="none" stroke="#E8451C" stroke-width="2.6" stroke-dasharray="5 9" stroke-linecap="round"/>
<path d="M366 72l-14 3M366 72l-4 13" fill="none" stroke="#E8451C" stroke-width="2.6" stroke-linecap="round"/>
<text class="svg-lab" x="378" y="66" fill="#F4F0E7" fill-opacity=".72">WORKSPACE R 1300 mm</text>
<path d="M60 360H500" fill="none" stroke="#F4F0E7" stroke-opacity=".32" stroke-width="1.2"/>
<path d="M100 354v12M164 354v12M228 354v12M292 354v12M356 354v12M420 354v12" fill="none" stroke="#F4F0E7" stroke-opacity=".3" stroke-width="1.2"/>
<path d="M184 262L108 196L236 96" fill="none" stroke="#F4F0E7" stroke-opacity=".38" stroke-width="2.4" stroke-dasharray="4 8" stroke-linecap="round"/>
<rect x="128" y="336" width="112" height="24" rx="6" fill="#F4F0E7"/>
<rect x="132" y="342" width="30" height="4" rx="2" fill="#E8451C"/>
<rect x="156" y="312" width="56" height="28" rx="6" fill="#F4F0E7" opacity=".92"/>
<path d="M184 318V262" fill="none" stroke="#F4F0E7" stroke-width="42" stroke-linecap="round"/>
<path d="M184 262L282 138" fill="none" stroke="#F4F0E7" stroke-width="36" stroke-linecap="round"/>
<path d="M198 247L271 156" fill="none" stroke="#14181C" stroke-width="10" stroke-linecap="round" opacity=".92"/>
<path d="M282 138L432 196" fill="none" stroke="#F4F0E7" stroke-width="28" stroke-linecap="round"/>
<path d="M300 143L414 187" fill="none" stroke="#14181C" stroke-width="8" stroke-linecap="round" opacity=".92"/>
<path d="M432 196L474 262" fill="none" stroke="#F4F0E7" stroke-width="20" stroke-linecap="round"/>
<circle cx="282" cy="138" r="24" fill="#14181C" stroke="#F4F0E7" stroke-width="6"/>
<circle cx="282" cy="138" r="7" fill="#E8451C"/>
<circle cx="184" cy="262" r="30" fill="#14181C" stroke="#F4F0E7" stroke-width="7"/>
<circle cx="184" cy="262" r="8" fill="#E8451C"/>
<circle cx="432" cy="196" r="18" fill="#14181C" stroke="#E8451C" stroke-width="5"/>
<circle cx="432" cy="196" r="5" fill="#F4F0E7"/>
<circle cx="474" cy="262" r="11" fill="#E8451C" stroke="#14181C" stroke-width="4"/>
<text class="svg-lab" x="214" y="328" fill="#F4F0E7" fill-opacity=".62">J1</text>
<text class="svg-lab" x="136" y="268" fill="#F4F0E7" fill-opacity=".62">J2</text>
<text class="svg-lab" x="296" y="118" fill="#F4F0E7" fill-opacity=".62">J3</text>
<text class="svg-lab" x="450" y="182" fill="#F4F0E7" fill-opacity=".62">J4</text>
<text class="svg-lab" x="492" y="276" fill="#F4F0E7" fill-opacity=".62">J6</text>
<path d="M478 238h16M486 230v16" fill="none" stroke="#F4F0E7" stroke-opacity=".5" stroke-width="1.4"/>
</svg>`;

/* 产品页技术图纸：侧视尺寸图（M1 / M1-L 仅臂展标注与包络弧不同） */
function stageArt(long: boolean): string {
  const r = long ? 262 : 240;
  const sx = (232 + 0.4695 * r).toFixed(1), sy = (252 - 0.8829 * r).toFixed(1);
  const ex = (232 + 0.848 * r).toFixed(1), ey = (252 + 0.5299 * r).toFixed(1);
  return `<svg data-ds-id="lp-stage-svg" class="stage-svg" viewBox="0 0 560 430" role="img" aria-label="墨线 ${long ? 'M1-L' : 'M1'} 侧视结构尺寸图，标注关节 J1 至 J6、臂展 ${long ? '1800' : '1300'} 毫米与工作包络">
<defs><pattern id="lpStageGrid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="#14181C" stroke-opacity=".055" stroke-width="1"/></pattern></defs>
<rect width="560" height="430" rx="14" fill="url(#lpStageGrid)"/>
<path d="M14 34V14H34M526 14H546V34M546 396V416H526M34 416H14V396" fill="none" stroke="#14181C" stroke-width="1.6" stroke-opacity=".55"/>
<circle cx="232" cy="252" r="${r}" fill="none" stroke="#14181C" stroke-opacity=".14" stroke-width="1.2"/>
<path d="M${sx} ${sy}A${r} ${r} 0 0 1 ${ex} ${ey}" fill="none" stroke="#14181C" stroke-opacity=".55" stroke-width="1.4" stroke-dasharray="3 7"/>
<path d="M${ex} ${ey}l-11-5M${ex} ${ey}l1.5-11.5" fill="none" stroke="#14181C" stroke-opacity=".65" stroke-width="1.4" stroke-linecap="round"/>
<rect x="150" y="360" width="170" height="24" rx="6" fill="#14181C"/>
<rect x="186" y="326" width="92" height="38" rx="8" fill="#14181C"/>
<path d="M232 330V254" fill="none" stroke="#14181C" stroke-width="48" stroke-linecap="round"/>
<path d="M232 252L318 96" fill="none" stroke="#14181C" stroke-width="40" stroke-linecap="round"/>
<path d="M232 252L318 96" fill="none" stroke="#EAE4D7" stroke-width="22" stroke-linecap="round"/>
<path d="M247 236L305 118" fill="none" stroke="#E8451C" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 9"/>
<path d="M318 96L452 196" fill="none" stroke="#14181C" stroke-width="30" stroke-linecap="round"/>
<path d="M318 96L452 196" fill="none" stroke="#EAE4D7" stroke-width="14" stroke-linecap="round"/>
<path d="M335 110L436 185" fill="none" stroke="#E8451C" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="2 9"/>
<path d="M452 196L496 270" fill="none" stroke="#14181C" stroke-width="18" stroke-linecap="round"/>
<circle cx="232" cy="252" r="34" fill="#EAE4D7" stroke="#14181C" stroke-width="8"/>
<circle cx="232" cy="252" r="9" fill="#E8451C"/>
<circle cx="318" cy="96" r="30" fill="#EAE4D7" stroke="#14181C" stroke-width="7"/>
<circle cx="318" cy="96" r="9" fill="#E8451C"/>
<circle cx="452" cy="196" r="24" fill="#14181C"/>
<circle cx="452" cy="196" r="12" fill="none" stroke="#E8451C" stroke-width="4.5"/>
<circle cx="496" cy="270" r="13" fill="#14181C"/>
<path d="M496 270L504 286" fill="none" stroke="#14181C" stroke-width="8" stroke-linecap="round"/>
<circle cx="505" cy="290" r="6" fill="#E8451C"/>
<path d="M150 406H506" fill="none" stroke="#14181C" stroke-width="1.2"/>
<path d="M150 398V414M506 398V414" fill="none" stroke="#14181C" stroke-width="1.2"/>
<rect x="264" y="394" width="128" height="22" rx="4" fill="#EAE4D7"/>
<text class="svg-lab" x="328" y="409" text-anchor="middle" fill="#14181C">REACH ${long ? '1800 mm' : '1300 mm'}</text>
<text class="svg-lab" x="284" y="340" fill="#14181C" fill-opacity=".72">J1</text>
<text class="svg-lab" x="190" y="268" fill="#14181C" fill-opacity=".72">J2</text>
<text class="svg-lab" x="334" y="82" fill="#14181C" fill-opacity=".72">J3</text>
<text class="svg-lab" x="480" y="190" fill="#14181C" fill-opacity=".72">J4</text>
<text class="svg-lab" x="518" y="286" fill="#14181C" fill-opacity=".72">J6</text>
<path d="M64 60h16M72 52v16" fill="none" stroke="#14181C" stroke-width="1.4" stroke-opacity=".5"/>
<text class="svg-lab" x="64" y="88" fill="#14181C" fill-opacity=".55">SIDE VIEW / 1:8</text>
</svg>`;
}

/* ------------------------------------------------------------------ 头部 / 页脚 */
type Page = 'home' | 'product' | 'book' | 'success';
function header(page: Page): string {
  const brand = `<button type="button" class="brand" data-ds-id="lp-nav-brand" aria-label="墨线机器人 · ${page === 'home' ? '回到顶部' : '返回首页'}">${mark(30)}<span class="brand-cn">墨线</span><span class="brand-en">INKLINE ROBOTICS</span></button>`;
  const tel = `<p class="head-tel" data-ds-id="lp-head-tel">咨询热线 400-820-0196 · 示例号码</p>`;
  if (page === 'home') return `<header class="site-head" data-ds-id="lp-home-top">${brand}<nav class="nav" aria-label="主导航" data-ds-id="lp-nav"><button type="button" class="nav-link" data-ds-id="lp-nav-product">产品 M1</button><button type="button" class="nav-link" data-ds-id="lp-nav-scenes">应用场景</button><button type="button" class="nav-link" data-ds-id="lp-nav-tech">技术底座</button></nav><button type="button" class="nav-cta" data-ds-id="lp-nav-book">预约演示${ICON_ARROW}</button></header>`;
  if (page === 'product') return `<header class="site-head" data-ds-id="lp-product-head">${brand}<nav class="nav" aria-label="主导航" data-ds-id="lp-nav"><span class="nav-link" aria-current="page" data-ds-id="lp-nav-current">产品 M1</span><button type="button" class="nav-link" data-ds-id="lp-nav-book">预约演示</button></nav><button type="button" class="nav-cta" data-ds-id="lp-nav-home">返回首页</button></header>`;
  if (page === 'book') return `<header class="site-head" data-ds-id="lp-book-head">${brand}<nav class="nav" aria-label="主导航" data-ds-id="lp-nav"><button type="button" class="nav-link" data-ds-id="lp-nav-product">产品 M1</button><span class="nav-link" aria-current="page" data-ds-id="lp-nav-current">预约演示</span></nav>${tel}</header>`;
  return `<header class="site-head" data-ds-id="lp-success-head">${brand}<nav class="nav" aria-label="主导航" data-ds-id="lp-nav"><button type="button" class="nav-link" data-ds-id="lp-nav-product">产品 M1</button><button type="button" class="nav-link" data-ds-id="lp-nav-book">预约演示</button></nav>${tel}</header>`;
}

/* ------------------------------------------------------------------ 首页 */
export function homeHtml(): string {
  return `<style>${BASE_CSS + HOME_CSS}</style>
<span class="top-anchor" data-ds-id="lp-home-top-anchor" aria-hidden="true"></span>
${header('home')}
<main data-ds-id="lp-home-main">
<section class="hero" data-ds-id="lp-hero">
  <div class="hero-copy" data-ds-id="lp-hero-copy">
    <p class="eyebrow" data-ds-id="lp-eyebrow"><i></i>M1 系列 · 六轴力控协作机器人</p>
    <h1 data-ds-id="lp-title">把精密运动<br>交给<span class="accent">墨线</span></h1>
    <p class="lede" data-ds-id="lp-lede">额定负载 12 kg，重复定位精度 ±0.02 mm。自研一体化关节与力控算法，让装配、检测与实验室自动化，像使用一件仪器那样简单。</p>
    <div class="hero-actions" data-ds-id="lp-hero-actions">${place('lp-start', 'lp-cmp-button', { values: { label: '预约演示' } })}${place('lp-hero-product', 'lp-cmp-button', { values: { label: '了解 M1 机器人' }, variant: '幽灵' })}</div>
    <ul class="hero-note" data-ds-id="lp-hero-note"><li>自研关节模组</li><li>整机 24.5 kg</li><li>支持拖动示教</li></ul>
  </div>
  <div class="art" data-ds-id="lp-art">${HERO_ART}<div class="tag-precision" data-ds-id="lp-tag-precision"><span class="mono">重复定位精度</span><b>±0.02 <small>mm</small></b></div><p class="tag-fig" data-ds-id="lp-tag-fig"><i></i>FIG. 01 — M1 / 六轴协作机器人</p></div>
  <div class="hero-specs" data-ds-id="lp-home-specs">
    <div class="spec" data-ds-id="lp-spec-a"><b>±0.02 <small>mm</small></b><span>重复定位精度</span></div>
    <div class="spec" data-ds-id="lp-spec-b"><b>12 <small>kg</small></b><span>额定负载</span></div>
    <div class="spec" data-ds-id="lp-spec-c"><b>1,300 <small>mm</small></b><span>最大臂展</span></div>
    <div class="spec" data-ds-id="lp-spec-d"><b>0.5 <small>N</small></b><span>力控分辨率</span></div>
  </div>
</section>
<section class="section" data-ds-id="lp-home-scenes" aria-label="应用场景">
  <div class="sec-head" data-ds-id="lp-scenes-head">
    <div data-ds-id="lp-scenes-title"><p class="eyebrow" data-ds-id="lp-scenes-eyebrow"><i></i>01 / 应用场景</p><h2 data-ds-id="lp-scenes-h2">一条产线，三种精度</h2></div>
    <p class="sec-note" data-ds-id="lp-scenes-note">从 3C 装配到实验室取样，M1 用同一套关节模组覆盖 12 kg 以内的轻量工序，换线只需更换末端工具与程序。</p>
  </div>
  <div class="scenes" data-ds-id="lp-scenes-grid">
    <article class="scene" data-ds-id="lp-scene-1">
      <div class="scene-top" data-ds-id="lp-scene-1-top"><span class="mono">01</span><span class="scene-ico" data-ds-id="lp-scene-1-ico">${ICON_GEAR}</span></div>
      <h3 data-ds-id="lp-scene-1-h">3C 精密装配</h3>
      <p data-ds-id="lp-scene-1-p">力控贴装与螺丝锁付一次完成，节拍 3.2 s，锁付良率稳定在 99.5% 以上。</p>
      <dl class="scene-meta" data-ds-id="lp-scene-1-meta"><div><dt>节拍</dt><dd>≤ 3.2 s</dd></div><div><dt>适配</dt><dd>M1 标准版</dd></div></dl>
    </article>
    <article class="scene" data-ds-id="lp-scene-2">
      <div class="scene-top" data-ds-id="lp-scene-2-top"><span class="mono">02</span><span class="scene-ico" data-ds-id="lp-scene-2-ico">${ICON_PROBE}</span></div>
      <h3 data-ds-id="lp-scene-2-h">汽车电子检测</h3>
      <p data-ds-id="lp-scene-2-p">拖动示教 15 分钟完成路径示教，配合视觉完成接插件插拔与 EOL 下线检测。</p>
      <dl class="scene-meta" data-ds-id="lp-scene-2-meta"><div><dt>重复定位</dt><dd>±0.02 mm</dd></div><div><dt>适配</dt><dd>M1 标准版</dd></div></dl>
    </article>
    <article class="scene" data-ds-id="lp-scene-3">
      <div class="scene-top" data-ds-id="lp-scene-3-top"><span class="mono">03</span><span class="scene-ico" data-ds-id="lp-scene-3-ico">${ICON_FLASK}</span></div>
      <h3 data-ds-id="lp-scene-3-h">实验室自动化</h3>
      <p data-ds-id="lp-scene-3-p">1,800 mm 臂展覆盖整排样品台，自动完成取样、分装与归档，夜间可连续运行。</p>
      <dl class="scene-meta" data-ds-id="lp-scene-3-meta"><div><dt>臂展</dt><dd>1,800 mm</dd></div><div><dt>适配</dt><dd>M1-L 长臂版</dd></div></dl>
    </article>
  </div>
</section>
<section class="band" data-ds-id="lp-home-tech" aria-label="技术底座">
  <div class="tech" data-ds-id="lp-tech-grid">
    <div class="tech-copy" data-ds-id="lp-tech-copy">
      <p class="eyebrow" data-ds-id="lp-tech-eyebrow"><i></i>02 / 技术底座</p>
      <h2 data-ds-id="lp-tech-h2">硬件的精度，<br>来自每一层的自研。</h2>
      <p class="tech-lede" data-ds-id="lp-tech-lede">从一体化关节模组到 2 kHz 力控闭环，M1 的关键部件全部由墨线自主设计，让整机在轻量化与刚性之间取得平衡。</p>
      <ul class="tech-list" data-ds-id="lp-tech-list">
        <li data-ds-id="lp-tech-1"><span class="mono">A</span><strong>一体化关节模组</strong><span>扭矩密度提升 38%，中空走线，单模组更换不超过 10 分钟。</span><em>6 轴</em></li>
        <li data-ds-id="lp-tech-2"><span class="mono">B</span><strong>2 kHz 力控闭环</strong><span>接触力分辨率 0.5 N，碰撞即停，支持拖动示教。</span><em>0.5 N</em></li>
        <li data-ds-id="lp-tech-3"><span class="mono">C</span><strong>整机安全设计</strong><span>圆形无夹点结构，防护等级 IP54，可与人协作工位并排部署。</span><em>IP54</em></li>
      </ul>
    </div>
    <div class="tech-art" data-ds-id="lp-tech-art">${TECH_ART}<p class="tech-cap" data-ds-id="lp-tech-cap">FIG. 03 — 工作空间与运动学示意 · 演示数据</p></div>
  </div>
</section>
<section class="cta-band" data-ds-id="lp-home-cta" aria-label="预约演示">
  <div data-ds-id="lp-cta-copy"><p class="eyebrow" data-ds-id="lp-cta-eyebrow"><i></i>下一步</p><h2 data-ds-id="lp-cta-h2">把下一道工序，交给 M1。</h2><p class="cta-note" data-ds-id="lp-cta-note">告诉我们你的工序与节拍，应用工程师会带着样机与评估清单上门。</p></div>
  <div class="cta-actions" data-ds-id="lp-cta-actions">${place('lp-home-book', 'lp-cmp-button', { values: { label: '预约演示' } })}${place('lp-home-product', 'lp-cmp-button', { values: { label: '查看产品参数' }, variant: '幽灵' })}</div>
</section>
</main>
<footer class="site-foot" data-ds-id="lp-foot">
  <div class="foot-brand" data-ds-id="lp-foot-brand"><img src="${ASSET_MARK}" alt="墨线机器人标识" width="30" height="30" data-ds-id="lp-foot-mark"><div><strong>墨线机器人 INKLINE</strong><p data-ds-id="lp-foot-line">让精密运动成为每一座工厂的基础能力。上海 · 苏州 · 深圳。</p></div></div>
  <div class="foot-col" data-ds-id="lp-foot-col-1"><h4 class="mono">快速入口</h4><button type="button" class="foot-link" data-ds-id="lp-foot-product">产品 M1 · 规格与图纸</button><button type="button" class="foot-link" data-ds-id="lp-foot-book">预约现场演示</button></div>
  <div class="foot-col" data-ds-id="lp-foot-col-2"><h4 class="mono">联系（示例）</h4><p>400-820-0196</p><p>hello@inkline.example</p><p>工作日 09:00 – 18:00</p></div>
  <div class="foot-bottom" data-ds-id="lp-foot-bottom"><span>© 2026 墨线机器人 INKLINE ROBOTICS</span><span>概念演示 · 产品、指标、价格与联系方式均为虚构示例，仅用于交互演示</span></div>
</footer>`;
}

/* ------------------------------------------------------------------ 产品页（默认状态 / 长臂版状态） */
export type Model = 'std' | 'long';
const MODELS = {
  std: {
    code: 'M1', name: '墨线 M1', variant: 'M1 标准版', tagline: '精度，是一种克制。',
    lede: '为 3C 装配与检测工位设计的标准臂长机型。12 kg 负载、±0.02 mm 重复定位精度，在 1.3 m 工作半径内完成贴装、锁付与上下料。',
    specs: [['额定负载', '12', 'kg'], ['最大臂展', '1,300', 'mm'], ['重复定位精度', '±0.02', 'mm'], ['整机重量', '24.5', 'kg']],
    price: '168,000', stageHead: '结构尺寸 / M1', foot: ['REACH 1300 mm', 'PAYLOAD 12 kg', 'MASS 24.5 kg'],
  },
  long: {
    code: 'M1-L', name: '墨线 M1-L', variant: 'M1-L 长臂版', tagline: '更远一步，同样稳。',
    lede: '加长前臂，把臂展扩展到 1,800 mm，覆盖整排样品台与宽幅工位。8 kg 负载，适合实验室自动化与大型面板检测。',
    specs: [['额定负载', '8', 'kg'], ['最大臂展', '1,800', 'mm'], ['重复定位精度', '±0.03', 'mm'], ['整机重量', '26.8', 'kg']],
    price: '189,000', stageHead: '结构尺寸 / M1-L', foot: ['REACH 1800 mm', 'PAYLOAD 8 kg', 'MASS 26.8 kg'],
  },
} as const;

export function productHtml(model: Model): string {
  const m = MODELS[model];
  const specs = m.specs.map(([dt, v, u], i) => `<div data-ds-id="lp-ks-${i + 1}"><dt>${dt}</dt><dd>${v} <small>${u}</small></dd></div>`).join('');
  return `<style>${BASE_CSS + PRODUCT_CSS}</style>
${header('product')}
<main data-ds-id="lp-product-main">
<section class="product" data-ds-id="lp-product-hero">
  <div class="stage" data-ds-id="lp-product-stage">
    <div class="stage-top" data-ds-id="lp-stage-top"><span class="mono">FIG. 02 — ${m.stageHead}</span><span class="chip-static" data-ds-id="lp-stage-chip">六轴 · 中空关节</span></div>
    ${stageArt(model === 'long')}
    <div class="stage-foot" data-ds-id="lp-stage-foot"><span class="mono">${m.foot[0]}</span><span class="mono">${m.foot[1]}</span><span class="mono">${m.foot[2]}</span></div>
  </div>
  <div class="info" data-ds-id="lp-product-info">
    <p class="eyebrow" data-ds-id="lp-product-eyebrow"><i></i>${m.variant} / 六轴力控协作机器人</p>
    <div class="seg" role="group" aria-label="选择机型" data-ds-id="lp-product-seg">
      <button type="button" class="seg-btn" data-ds-id="lp-model-std" aria-pressed="${model === 'std'}">M1 标准版</button>
      <button type="button" class="seg-btn" data-ds-id="lp-model-long" aria-pressed="${model === 'long'}">M1-L 长臂版</button>
    </div>
    <h1 data-ds-id="lp-product-title">${m.name}</h1>
    <p class="tagline" data-ds-id="lp-product-tagline">${m.tagline}</p>
    <p class="info-lede" data-ds-id="lp-product-lede">${m.lede}</p>
    <dl class="key-specs" data-ds-id="lp-product-keyspecs">${specs}</dl>
    <div class="info-buy" data-ds-id="lp-product-buy">
      <div class="price" data-ds-id="lp-product-price"><span class="mono">参考价 · 含税（示例）</span><b>¥ ${m.price} <small>起</small></b></div>
      <div class="info-actions" data-ds-id="lp-product-actions">${place('lp-product-book', 'lp-cmp-button', { values: { label: '预约演示' } })}${place('lp-product-home', 'lp-cmp-button', { values: { label: '返回首页' }, variant: '幽灵' })}</div>
    </div>
    <p class="form-foot" data-ds-id="lp-product-foot">交付周期 6–8 周 · 含控制柜、示教器与 2 天现场培训 · 价格与参数为演示数据</p>
  </div>
</section>
<section class="product-band" data-ds-id="lp-product-band" aria-label="技术要点">
  <div data-ds-id="lp-pb-1"><span class="mono">01 / 关节</span><b>自研一体化关节模组</b><p>扭矩密度提升 38%，中空走线；单模组更换不超过 10 分钟，维护不用整机返厂。</p></div>
  <div data-ds-id="lp-pb-2"><span class="mono">02 / 控制</span><b>2 kHz 力控闭环</b><p>接触力分辨率 0.5 N，碰撞即停；支持拖动示教与柔顺装配，换线只改程序与末端工具。</p></div>
  <div data-ds-id="lp-pb-3"><span class="mono">03 / 安全</span><b>整机安全设计</b><p>圆形无夹点结构与 IP54 防护，可与人协作工位并排部署，降低围栏与场地改造成本。</p></div>
</section>
</main>`;
}

/* ------------------------------------------------------------------ 预约表单页 */
export function bookHtml(): string {
  return `<style>${BASE_CSS + BOOK_CSS}</style>
${header('book')}
<main class="book" data-ds-id="lp-book-main">
  <div class="book-copy" data-ds-id="lp-book-copy">
    <p class="eyebrow" data-ds-id="lp-book-eyebrow"><i></i>预约演示 / BOOK A DEMO</p>
    <h1 data-ds-id="lp-book-title">带一台 M1，<br>到你的产线做验证。</h1>
    <p class="lede" data-ds-id="lp-book-lede">90 分钟现场或远程演示：我们带来样机、末端工具与评估清单，只讨论你正在跑的那道工序。</p>
    <ul class="assure" data-ds-id="lp-book-assure">
      <li data-ds-id="lp-as-1"><span class="assure-ico" data-ds-id="lp-as-1-ico">${ICON_CHECK}</span><div><strong>90 分钟 · 现场或远程</strong><span>工程师带样机到场，按真实工件试跑。</span></div></li>
      <li data-ds-id="lp-as-2"><span class="assure-ico" data-ds-id="lp-as-2-ico">${ICON_CHECK}</span><div><strong>一对一选型建议</strong><span>M1 标准版与 M1-L 长臂版可现场对比。</span></div></li>
      <li data-ds-id="lp-as-3"><span class="assure-ico" data-ds-id="lp-as-3-ico">${ICON_CHECK}</span><div><strong>48 小时内出具评估报告</strong><span>包含节拍测算、工具清单与部署周期。</span></div></li>
    </ul>
    <p class="mono-note" data-ds-id="lp-book-note"><i></i><span>DEMO DATA · 演示提交只保存在当前预览会话，不会上传或发送；带 * 为必填项。</span></p>
  </div>
  <form class="form-card" data-ds-id="lp-book-form" novalidate>
    <div class="form-head" data-ds-id="lp-form-head"><h2 data-ds-id="lp-form-title">填写预约信息</h2><span class="mono" data-ds-id="lp-form-time">约 1 分钟</span></div>
    <p class="alert" role="alert" hidden data-ds-if="invalid" data-ds-id="lp-form-alert">${ICON_ALERT}<span>请先填写<strong>姓名</strong>与<strong>联系电话</strong>，我们好为你安排演示时间；已填内容会保留。</span></p>
    <div class="fgrid" data-ds-id="lp-fgrid">
      <label class="field" data-ds-id="lp-f-name"><span>姓名<em>*</em></span><input type="text" data-ds-id="lp-field-name" data-ds-bind="lead.name" placeholder="如：陈工" autocomplete="name" aria-required="true"></label>
      <label class="field" data-ds-id="lp-f-company"><span>公司</span><input type="text" data-ds-id="lp-field-company" data-ds-bind="lead.company" placeholder="如：苏州明启精密" autocomplete="organization"></label>
      <label class="field" data-ds-id="lp-f-phone"><span>联系电话<em>*</em></span><input type="tel" data-ds-id="lp-field-phone" data-ds-bind="lead.phone" placeholder="手机或座机" autocomplete="tel" inputmode="tel" aria-required="true"></label>
      <label class="field" data-ds-id="lp-f-interest"><span>意向机型</span><span class="select-wrap" data-ds-id="lp-interest-wrap"><select data-ds-id="lp-field-interest" data-ds-bind="lead.interest"><option value="M1 标准版" data-ds-id="lp-opt-std">M1 标准版 · 12 kg / 1,300 mm</option><option value="M1-L 长臂版" data-ds-id="lp-opt-long">M1-L 长臂版 · 8 kg / 1,800 mm</option><option value="尚未确定" data-ds-id="lp-opt-tbd">尚未确定，需要选型建议</option></select></span></label>
      <label class="field field-full" data-ds-id="lp-f-note"><span>项目需求（选填）</span><input type="text" data-ds-id="lp-field-note" data-ds-bind="lead.note" placeholder="如：3C 装配上下料，节拍要求 3 s"></label>
    </div>
    <fieldset class="slot-set" data-ds-id="lp-f-slot">
      <legend data-ds-id="lp-slot-legend">演示时间<small>（示例排期，任选其一）</small></legend>
      <div class="slot-row" data-ds-id="lp-slot-row">
        <button type="button" class="chip" data-ds-id="lp-slot-wed"><span class="chip-dot" data-ds-id="lp-slot-wed-dot"><span class="chip-on" data-ds-if="lead.slot == 周三 10:00" data-ds-id="lp-slot-wed-on"><svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.6 6.4l2.8 2.8 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></span><span>周三 10:00</span></button>
        <button type="button" class="chip" data-ds-id="lp-slot-thu"><span class="chip-dot" data-ds-id="lp-slot-thu-dot"><span class="chip-on" data-ds-if="lead.slot == 周四 14:00" hidden data-ds-id="lp-slot-thu-on"><svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.6 6.4l2.8 2.8 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></span><span>周四 14:00</span></button>
        <button type="button" class="chip" data-ds-id="lp-slot-fri"><span class="chip-dot" data-ds-id="lp-slot-fri-dot"><span class="chip-on" data-ds-if="lead.slot == 周五 10:00" hidden data-ds-id="lp-slot-fri-on"><svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.6 6.4l2.8 2.8 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></span><span>周五 10:00</span></button>
      </div>
    </fieldset>
    <label class="consent" data-ds-id="lp-f-consent"><input type="checkbox" data-ds-id="lp-field-consent" data-ds-bind="lead.consent"><span>我同意墨线使用以上信息联系我安排演示。<em>（演示数据，不会真实提交或外发）</em></span></label>
    <div class="form-actions" data-ds-id="lp-form-actions">
      <button type="button" class="btn btn-primary btn-lg" data-ds-id="lp-book-submit">提交预约${ICON_ARROW}</button>
      <button type="button" class="btn btn-ghost" data-ds-id="lp-book-back">返回首页</button>
    </div>
    <p class="form-foot" data-ds-id="lp-form-foot">点击「提交预约」或按回车提交；回执页提供「返回修改预约」，已填内容会保留。</p>
  </form>
</main>`;
}

/* ------------------------------------------------------------------ 预约成功 / 回执页 */
export function successHtml(): string {
  return `<style>${BASE_CSS + SUCCESS_CSS}</style>
${header('success')}
<main class="done" data-ds-id="lp-done-main">
  <div class="done-copy" data-ds-id="lp-done-copy">
    <div class="seal" data-ds-id="lp-seal" aria-hidden="true">${ICON_CHECK_BIG}</div>
    <p class="eyebrow" data-ds-id="lp-done-eyebrow"><i></i>预约已收到 / REQUEST RECEIVED</p>
    <h1 data-ds-id="lp-done-title">已经为你，<br>留好演示工位。</h1>
    <p class="lede" data-ds-id="lp-done-lede">应用工程师会在 1 个工作日内按你留下的电话确认演示形式、到场人数与设备清单。</p>
    <div class="done-steps" data-ds-id="lp-done-steps">
      <div data-ds-id="lp-step-1"><span class="mono">STEP 01</span><strong>电话确认</strong><span>确认演示形式、到场人数与设备清单。</span></div>
      <div data-ds-id="lp-step-2"><span class="mono">STEP 02</span><strong>现场演示</strong><span>90 分钟，按真实工件与节拍试跑。</span></div>
      <div data-ds-id="lp-step-3"><span class="mono">STEP 03</span><strong>评估报告</strong><span>48 小时内给出节拍测算与工具清单。</span></div>
    </div>
  </div>
  <aside class="receipt" data-ds-id="lp-receipt" aria-label="演示预约回执（示例数据）">
    <div class="receipt-head" data-ds-id="lp-receipt-head"><div><span class="mono">预约回执 / DEMO</span><h2 data-ds-id="lp-receipt-title">演示预约单</h2></div><span class="pill" data-ds-id="lp-receipt-pill"><i></i>待确认</span></div>
    <dl class="rlist" data-ds-id="lp-receipt-list">
      <div class="rrow" data-ds-id="lp-r-1"><dt>预约人</dt><dd><span data-ds-bind="lead.name">陈工</span><span class="dim" hidden data-ds-if="!lead.name">未填写</span></dd></div>
      <div class="rrow" data-ds-id="lp-r-2"><dt>公司</dt><dd><span data-ds-bind="lead.company">苏州明启精密（示例）</span><span class="dim" hidden data-ds-if="!lead.company">未填写</span></dd></div>
      <div class="rrow" data-ds-id="lp-r-3"><dt>联系电话</dt><dd><span data-ds-bind="lead.phone">138 0000 0000（示例）</span><span class="dim" hidden data-ds-if="!lead.phone">未填写</span></dd></div>
      <div class="rrow" data-ds-id="lp-r-4"><dt>意向机型</dt><dd data-ds-bind="lead.interest">M1 标准版</dd></div>
      <div class="rrow" data-ds-id="lp-r-5"><dt>演示时间</dt><dd data-ds-bind="lead.slot">周三 10:00</dd></div>
      <div class="rrow" data-ds-id="lp-r-6"><dt>项目需求</dt><dd><span data-ds-bind="lead.note">3C 装配上下料，节拍要求 3 s</span><span class="dim" hidden data-ds-if="!lead.note">未填写</span></dd></div>
    </dl>
    <div class="receipt-actions" data-ds-id="lp-receipt-actions">${place('lp-success-home', 'lp-cmp-button', { values: { label: '返回首页' } })}${place('lp-success-back', 'lp-cmp-button', { values: { label: '返回修改预约' }, variant: '幽灵' })}</div>
    <p class="receipt-note" data-ds-id="lp-receipt-note">回执编号 M1-DEMO-0314。以上内容取自本次演示会话中填写的模拟数据（lead.*），可在表单页修改后重新提交；不会发送短信或邮件。</p>
  </aside>
</main>`;
}

/* ------------------------------------------------------------------ 组件与设计规范板（1280 × SPEC_HEIGHT） */
export const SPEC_HEIGHT = 1000;
export function specHtml(): string {
  const swatches: [string, string, string, string][] = [
    ['暖白', '--paper', '#F4F0E7', '背景'], ['纸白', '--surface', '#FBF9F4', '卡片'], ['沙白', '--surface-2', '#EAE4D7', '图纸底'], ['线', '--border', 'rgba(20,24,28,.14)', '描边'],
    ['深墨', '--ink', '#14181C', '标题'], ['石墨', '--ink-2', '#2E353B', '正文'], ['暖灰', '--muted', '#6E6B62', '辅助'], ['橙红', '--accent', '#E8451C', '强调'],
  ];
  const sw = swatches.map(([name, token, hex, use], i) => `<div class="sw" data-ds-id="lp-sw-${i + 1}"><i style="background:${hex}" data-ds-id="lp-sw-${i + 1}-chip"></i><div><b>${name} · ${use}</b><code>${token} ${hex}</code></div></div>`).join('');
  const widths = [4, 8, 12, 16, 24, 32, 48, 64];
  const scale = widths.map((w, i) => `<span><i style="width:${w + 14}px"${i === 7 ? ' class="hot"' : ''}></i>${w}</span>`).join('');
  return `<style>${SPEC_CSS}</style>
<main class="sheet" data-ds-id="lp-spec-sheet">
  <header class="sheet-head" data-ds-id="lp-sheet-head">
    <div class="sheet-brand" data-ds-id="lp-sheet-brand">${mark(34)}<div><strong>墨线 · 官网设计规范</strong><span>INKLINE / WEB DESIGN CONTRACT — V1.0 · 概念演示</span></div></div>
    <span class="spec-tag" data-ds-id="lp-sheet-tag">组件与令牌 · 1280 画板</span>
  </header>
  <section data-ds-id="lp-sheet-colors">
    <h2 data-ds-id="lp-sheet-colors-h"><span class="idx">01</span>色彩 · 暖白、深墨与橙红</h2>
    <div class="swatches" data-ds-id="lp-swatches">${sw}</div>
  </section>
  <div class="spec-cols" data-ds-id="lp-sheet-cols">
    <section class="spec-block" data-ds-id="lp-sheet-type">
      <h2 data-ds-id="lp-sheet-type-h"><span class="idx">02</span>字体与层级</h2>
      <p class="type-display" data-ds-id="lp-type-display">把精密运动交给墨线</p>
      <div class="type-rows" data-ds-id="lp-type-rows">
        <div class="type-row" data-ds-id="lp-type-1"><b>展示 / 标题</b><span>Bahnschrift → PingFang SC / 微软雅黑 · 800 · 字距 -0.03em · clamp 46–86px</span></div>
        <div class="type-row" data-ds-id="lp-type-2"><b>正文 / 导语</b><span>PingFang SC / 微软雅黑 · 400–500 · 15–16px · 行高 1.6–1.8 · 每段不超过 3 行</span></div>
        <div class="type-row" data-ds-id="lp-type-3"><b>编号 / 图注</b><span>JetBrains Mono / Consolas · 10–12px · 字距 0.14–0.2em · 只用于编号、图注与单位</span></div>
      </div>
    </section>
    <section class="spec-block" data-ds-id="lp-sheet-rhythm">
      <h2 data-ds-id="lp-sheet-rhythm-h"><span class="idx">03</span>节奏、圆角与动效</h2>
      <div class="scale" data-ds-id="lp-scale" aria-label="间距刻度 4 至 64 像素">${scale}</div>
      <div class="radii" data-ds-id="lp-radii"><span style="border-radius:4px">radius-s · 4</span><span style="border-radius:12px">radius-m · 12</span><span style="border-radius:24px">radius-l · 24</span></div>
      <p class="rhythm-note" data-ds-id="lp-rhythm-note">间距取 4 的倍数、以 8 为主；控件高 48px，导航高 72px。过渡 180–260ms，缓动 cubic-bezier(.2,.8,.2,1)，仅用于悬停、按下与状态切换；prefers-reduced-motion 下降为 0.01ms。</p>
    </section>
  </div>
  <section data-ds-id="lp-sheet-comps">
    <h2 data-ds-id="lp-sheet-comps-h"><span class="idx">04</span>组件与状态 · 项目组件库的真实实例（修改主组件将同步各页面）</h2>
    <div class="comp-grid" data-ds-id="lp-comp-grid">
      <div class="comp-card" data-ds-id="lp-comp-button"><code>lp-cmp-button</code><b>行动按钮 · 默认 / 幽灵 / 禁用</b><div class="comp-stage" inert aria-label="按钮组件静态样例" data-ds-id="lp-stage-button">${place('lp-inst-btn-1', 'lp-cmp-button', { values: { label: '预约演示' } })}${place('lp-inst-btn-2', 'lp-cmp-button', { values: { label: '查看参数' }, variant: '幽灵' })}${place('lp-inst-btn-3', 'lp-cmp-button', { values: { label: '本周已约满' }, state: '禁用' })}</div><p>主按钮每屏仅一个，用于 lp-start 等主行动；禁用态透明度 0.55 且不响应指针。</p></div>
      <div class="comp-card" data-ds-id="lp-comp-tag"><code>lp-cmp-tag</code><b>技术标签 · 描边 / 墨色</b><div class="comp-stage" inert aria-label="标签组件静态样例" data-ds-id="lp-stage-tag">${place('lp-inst-tag-1', 'lp-cmp-tag', { values: { label: '六轴力控' } })}${place('lp-inst-tag-2', 'lp-cmp-tag', { values: { label: 'M1 · 2026' }, variant: '墨色' })}</div><p>描边变体用于技术标签，墨色变体用于年份或状态；圆点固定为橙红。</p></div>
      <div class="comp-card" data-ds-id="lp-comp-metric"><code>lp-cmp-metric</code><b>规格指标 · 默认 / 橙红</b><div class="comp-stage metrics-stage" inert aria-label="指标组件静态样例" data-ds-id="lp-stage-metric">${place('lp-inst-metric-1', 'lp-cmp-metric', { values: { value: '±0.02 mm', label: '重复定位精度' } })}${place('lp-inst-metric-2', 'lp-cmp-metric', { values: { value: '12 kg', label: '额定负载' }, variant: '橙红' })}${place('lp-inst-metric-3', 'lp-cmp-metric', { values: { value: '1,300 mm', label: '最大臂展' } })}</div><p>数值用展示字体，单位与标签交给正文体；橙红变体只用于最关键的一项。</p></div>
      <div class="comp-card" data-ds-id="lp-comp-assets"><code>lp-asset-mark / lp-asset-joint</code><b>项目素材 · data:image/svg+xml</b><div class="assets-stage" data-ds-id="lp-stage-assets"><figure data-ds-id="lp-fig-mark"><img src="${ASSET_MARK}" alt="墨线品牌标记素材" width="46" height="46" data-ds-id="lp-asset-img-mark"><figcaption>品牌标记</figcaption></figure><figure data-ds-id="lp-fig-joint"><img src="${ASSET_JOINT}" alt="一体化关节模组图标素材" width="46" height="46" data-ds-id="lp-asset-img-joint"><figcaption>关节模组图标</figcaption></figure></div><p>两张素材均为离线内联 SVG，通过素材库校验；品牌标记已用于首页页脚。</p></div>
    </div>
  </section>
  <section data-ds-id="lp-sheet-rules">
    <div class="rules" data-ds-id="lp-rules">
      <div class="rule" data-ds-id="lp-rule-do"><h3><i></i>Do · 坚持</h3><ul><li>一屏只讲一件事：大字标题给结论，细线图纸与指标给证据。</li><li>橙红只做单点强调：每屏最多一个实心橙红按钮，其余用深墨或幽灵按钮。</li><li>表单先校验后跳转：错误用文字说明并保留已填内容，焦点环始终可见。</li></ul></div>
      <div class="rule dont" data-ds-id="lp-rule-dont"><h3><i></i>Don't · 避免</h3><ul><li>不用渐变卡片、玻璃拟态或大面积橙红铺底来制造"科技感"。</li><li>不用 emoji 代替图标，不放没有去向的装饰按钮。</li><li>不在首屏堆长段说明；演示数据必须明确标注为示例。</li></ul></div>
    </div>
  </section>
</main>`;
}

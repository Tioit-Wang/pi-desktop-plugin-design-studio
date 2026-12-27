// 墨线 INKLINE · 首页「应用场景」案例卡片的摄影层（landing-art）。
// 只增强传入的 landingDemo() 深拷贝：为 lp-scene-1/2/3 加入 474×316 的离线 WebP 摄影、
// 图版标签与纸白装裱；保留原首屏 SVG 机械臂、全部业务文字、节点 ID、连线与响应式规则。
// 无脚本、无外链；三张图同时登记进项目素材库（kind:image），img 可选中、可编辑。
import { framesOf, type Asset, type Frame, type Project } from '../model';
import { art } from './art.generated';

type SceneArt = {
  scene: 1 | 2 | 3;
  assetId: string;
  assetName: string;
  tags: string[];
  src: string;
  plate: string;
  label: string;
  alt: string;
};

/** 三张 474×316 机械臂应用摄影：场景顺序、素材登记信息与图注（演示图片）。 */
export const LANDING_SCENE_ART: readonly SceneArt[] = [
  {
    scene: 1,
    assetId: 'lp-asset-scene-assembly',
    assetName: '应用场景摄影 · 3C 精密装配',
    tags: ['应用场景', '装配', '摄影'],
    src: art.assembly,
    plate: 'PLATE 01',
    label: '装配工位',
    alt: '3C 精密装配工位：机械臂在产线上完成贴装与锁付作业的演示图片',
  },
  {
    scene: 2,
    assetId: 'lp-asset-scene-inspection',
    assetName: '应用场景摄影 · 汽车电子检测',
    tags: ['应用场景', '检测', '摄影'],
    src: art.inspection,
    plate: 'PLATE 02',
    label: '检测工位',
    alt: '汽车电子检测工位：机械臂配合视觉完成接插件下线检测的演示图片',
  },
  {
    scene: 3,
    assetId: 'lp-asset-scene-lab',
    assetName: '应用场景摄影 · 实验室自动化',
    tags: ['应用场景', '实验室', '摄影'],
    src: art.lab,
    plate: 'PLATE 03',
    label: '实验取样',
    alt: '实验室自动化场景：机械臂在样品台前完成取样与分装的演示图片',
  },
];

const STYLE_KEY = 'inkline-scenes';
const STYLE_OPEN = `<style data-ds-art="${STYLE_KEY}">`;

/** 只扩展 .scene--art；所有尺寸沿用 4/8px 节奏与既有令牌，断点与 landing-css 的 960 / 760 对齐。 */
const ART_CSS = `
/* 墨线 INKLINE · 应用场景摄影卡片（landing-art 注入）。摄影装在纸白卡片内，文字节点与顺序不变。 */
.scene.scene--art{padding:12px 12px 22px;min-height:0}
.scene--art .scene-shot{min-width:0;margin:0}
.scene--art .scene-frame{position:relative;aspect-ratio:474/316;border-radius:12px;overflow:hidden;background:var(--surface-2)}
.scene--art .scene-frame::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(20,24,28,.12);pointer-events:none}
.scene--art .scene-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 50%;transition:transform .52s var(--ease)}
.scene--art:hover .scene-img{transform:scale(1.03)}
.scene--art .scene-plate{display:flex;align-items:center;gap:8px;margin-top:10px;padding:0 2px;font-family:var(--font-mono);font-size:9.5px;font-weight:500;line-height:1.5;letter-spacing:.16em;color:var(--text-soft);white-space:nowrap}
.scene--art .scene-plate i{flex:none;width:6px;height:6px;background:var(--accent)}
.scene--art .scene-plate b{font-weight:600;color:var(--ink);letter-spacing:.16em}
.scene--art .scene-body{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;padding:16px 12px 0}
.scene--art .scene-top{align-items:center}
.scene--art .scene-top>.mono{display:inline-flex;align-items:center;gap:10px;padding-top:0;font-weight:600;color:var(--ink)}
.scene--art .scene-top>.mono::after{content:"";display:block;width:24px;height:1px;background:rgba(20,24,28,.24)}
.scene--art .scene-ico{width:44px;height:44px;border-radius:12px}
.scene--art .scene-ico svg{width:24px;height:24px}
.scene--art h3{margin-top:14px}
.scene--art p{margin:8px 0 18px}
.scene--art .scene-meta{gap:24px;padding-top:14px}
@media (max-width:760px){.scene.scene--art{padding:10px 10px 18px}.scene--art .scene-frame{border-radius:14px}.scene--art .scene-plate{margin-top:10px;padding:0 4px;font-size:9px;letter-spacing:.14em}.scene--art .scene-body{padding:14px 8px 0}.scene--art .scene-ico{width:40px;height:40px;border-radius:11px}.scene--art .scene-ico svg{width:22px;height:22px}.scene--art h3{margin-top:12px}.scene--art .scene-meta{gap:20px;padding-top:14px}}
@media (min-width:601px) and (max-width:960px){.scene.scene--art{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);align-items:center;padding:12px}.scene--art .scene-frame{border-radius:12px}.scene--art .scene-body{padding:2px 10px 2px 20px}.scene--art .scene-meta{flex-wrap:wrap;gap:10px 24px}}
@media (prefers-reduced-motion:reduce){.scene--art .scene-img{transition:none}.scene--art:hover .scene-img{transform:none}}
`;

function fail(message: string): never {
  throw Error(`landing-art: ${message}`);
}

/** 图版标签（局部编号 + 工位名）：纸白 / 墨色 / 橙红方点，无遮罩、无渐变。 */
function plateHtml(spec: SceneArt): string {
  const id = `lp-scene-${spec.scene}`;
  return `<figure class="scene-shot" data-ds-id="${id}-shot">`
    + `<div class="scene-frame" data-ds-id="${id}-frame">`
    + `<img class="scene-img" src="${spec.src}" alt="${spec.alt}" width="474" height="316" decoding="async" data-ds-id="${id}-photo">`
    + `</div>`
    + `<figcaption class="scene-plate" data-ds-id="${id}-plate"><i aria-hidden="true"></i><b>${spec.plate}</b>${spec.label}</figcaption>`
    + `</figure>`;
}

/** 就地增强一张 .scene 案例卡片：摄影置顶，原 scene-top / 标题 / 描述 / 指标原样保留并包入 scene-body。 */
function decorateScene(article: string, spec: SceneArt): string {
  const id = `lp-scene-${spec.scene}`;
  const open = `<article class="scene" data-ds-id="${id}">`;
  if (!article.startsWith(open)) fail(`${id} 卡片开头与预期不符`);
  const top = `<div class="scene-top" data-ds-id="${id}-top">`;
  if (article.indexOf(top) < 0) fail(`${id} 缺少 scene-top 锚点`);
  if (article.indexOf(top, article.indexOf(top) + top.length) >= 0) fail(`${id} 的 scene-top 锚点不唯一`);
  const close = article.lastIndexOf('</article>');
  if (close < 0) fail(`${id} 缺少 </article>`);
  const head = article.slice(0, open.length).replace(open, `<article class="scene scene--art" data-ds-id="${id}">`);
  const body = article.slice(open.length, close);
  return `${head}\n      ${plateHtml(spec)}\n      <div class="scene-body" data-ds-id="${id}-body">${body}</div>\n    </article>` + article.slice(close + '</article>'.length);
}

/** 增强首页源码：三张卡片依次换装，样式表追加在页面既有 </style> 之后、<main> 之前。 */
function decorateHome(html: string): string {
  if (html.includes(STYLE_OPEN)) return html;
  let out = html;
  for (const spec of LANDING_SCENE_ART) {
    const re = new RegExp(`<article class="scene" data-ds-id="lp-scene-${spec.scene}">[\\s\\S]*?<\\/article>`, 'g');
    const hits = out.match(re);
    if (!hits || hits.length !== 1) fail(`lp-scene-${spec.scene} 命中 ${hits ? hits.length : 0} 次（期望 1 次）`);
    out = out.replace(re, article => decorateScene(article, spec));
  }
  const mainAt = out.indexOf('<main');
  const styleEnd = mainAt > 0 ? out.lastIndexOf('</style>', mainAt) : -1;
  if (styleEnd < 0) fail('首页缺少样式锚点');
  const at = styleEnd + '</style>'.length;
  return out.slice(0, at) + `${STYLE_OPEN}${ART_CSS}</style>` + out.slice(at);
}

function assetOf(spec: SceneArt): Asset {
  return { id: spec.assetId, name: spec.assetName, kind: 'image', data: spec.src, tags: [...spec.tags] };
}

/**
 * 将三张 474×316 应用摄影接入墨线首页「应用场景」案例卡片，并登记为项目素材。
 * 在 landingDemo → useLandingKits → addLandingGuide 之后、registerKits 之前调用；
 * 幂等：重复调用不会重复插图或重复登记素材；lp-mobile 等关联视口与 lp-home 共享同一份源码。
 */
export function addLandingArt(p: Project): void {
  const frames = framesOf(p);
  const home: Frame | undefined = frames.find(frame => frame.id === 'lp-home');
  if (!home) fail('工程缺少 lp-home 画布');
  // 素材库：唯一 lp- ID、中文素材名与标签；三张图均为完整 data:image/webp;base64（离线）。
  const known = new Set(p.assets.map(asset => asset.id));
  for (const spec of LANDING_SCENE_ART) {
    if (known.has(spec.assetId)) continue;
    p.assets.push(assetOf(spec));
    known.add(spec.assetId);
  }
  if (home.html.includes(STYLE_OPEN)) return;
  const next = decorateHome(home.html);
  home.html = next;
  // 直接关联到 lp-home 的视口（lp-mobile）保持同一串响应式源码，与主控后续 linkedTo 同步一致。
  for (const frame of frames) {
    if (frame !== home && frame.linkedTo === 'lp-home') frame.html = next;
  }
  if (home.states) {
    for (const key of Object.keys(home.states)) home.states[key] = decorateHome(home.states[key]);
  }
}

export default addLandingArt;

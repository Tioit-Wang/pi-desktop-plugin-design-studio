import { framesOf, type Asset, type Project } from '../model';
import { art } from './art.generated';

/* ------------------------------------------------------------------ *
 * 澜图履约中台 · 商品缩略图（4 张离线 WebP，各 132×132）
 * 真实施加在静态可读的行快照上：总览「订单快查」、总览「搜索」状态、
 * 订单列表「全部」及三个状态页。每行只取与自身 SKU 文案匹配的素材，
 * 不按行号猜测；详情 / 抽屉 / 结果页由 data-ds-bind 回写所选订单，
 * 保持纯文字，避免静态图与实际 SKU 不符。
 * 只追加素材、缩略图节点与一段页面 CSS，不改既有 ID / 链接 / 条件。
 * ------------------------------------------------------------------ */

type Product = {
  key: 'tea' | 'coffee' | 'aroma' | 'teaware';
  assetId: string;
  name: string;
  alt: string;
  /** 行内 SKU 文案的起始词，必须与订单数据中的商品名一致 */
  sku: string;
  data: string;
  tags: string[];
};

const PRODUCTS: Product[] = [
  { key: 'tea', assetId: 'ad-asset-tea', name: '商品图 · 冷萃茶礼盒', alt: '冷萃茶礼盒商品缩略图', sku: '冷萃茶礼盒', data: art.tea, tags: ['商品图', '缩略图', '冷萃茶礼盒', '订单'] },
  { key: 'coffee', assetId: 'ad-asset-coffee', name: '商品图 · 挂耳咖啡', alt: '挂耳咖啡商品缩略图', sku: '挂耳咖啡', data: art.coffee, tags: ['商品图', '缩略图', '挂耳咖啡', '订单'] },
  { key: 'aroma', assetId: 'ad-asset-aroma', name: '商品图 · 原木香薰', alt: '原木香薰礼盒商品缩略图', sku: '原木香薰', data: art.aroma, tags: ['商品图', '缩略图', '原木香薰', '订单'] },
  { key: 'teaware', assetId: 'ad-asset-teaware', name: '商品图 · 便携茶具', alt: '便携茶具套装商品缩略图', sku: '便携茶具', data: art.teaware, tags: ['商品图', '缩略图', '便携茶具', '订单'] },
];

const MARK = '/* ad-art-thumbs */';

/** 冷白底、1px 冷灰景深环；28px 用于行内快查 / 提醒，30px 用于表格。 */
const CSS = `${MARK}
.art-th{display:block;flex:none;object-fit:cover;border-radius:9px;background:var(--surface-2,#f7f9fe);box-shadow:0 0 0 1px rgba(17,26,51,.08)}
.art-th-28{width:28px;height:28px}
.art-th-30{width:30px;height:30px}
.art-rem{margin-top:2px;box-shadow:0 0 0 1px rgba(17,26,51,.08),0 0 0 3px var(--warn-bg,#fdf1dd)}
.qrow .qs{display:flex;align-items:center;gap:8px;min-width:0}
.qrow .qs .art-t,.tbl .c-sku .art-t{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tbl .c-sku .art-cell{display:flex;align-items:center;gap:8px;min-width:0}
@media(max-width:1340px){.tbl .c-sku{display:table-cell}}`;

const DESIGN_MARK = '商品缩略图（离线 WebP，按行内 SKU 文案匹配）：';
const DESIGN_NOTE = `${DESIGN_MARK}总览「订单快查」、搜索匹配结果、订单列表及「待审核 / 待发货 / 已发货」状态页把 4 张 132×132 商品图裁为 28–30px、9px 圆角嵌入行内；素材库登记 ad-asset-tea / ad-asset-coffee / ad-asset-aroma / ad-asset-teaware，每行只显示与自身 SKU 一致的图片，绑定回写的详情 / 抽屉 / 结果页保持纯文字。`;

const productOf = (text: string): Product | undefined =>
  PRODUCTS.find(product => text.trim().startsWith(product.sku));

const thumb = (product: Product, id: string, size: 28 | 30, mod = ''): string =>
  `<img class="art-th art-th-${size}${mod ? ` ${mod}` : ''}" data-ds-id="${id}" src="${product.data}" width="${size}" height="${size}" alt="${product.alt}">`;

/**
 * 就地装饰一页静态 HTML。已含标记（幂等）或没有目标行时原样返回。
 * - 快查 / 搜索命中行：button.qrow 内 span.qs → 缩略图 + 可省略的 SKU 文本
 * - 订单列表行：td.c-sku → 缩略图 + 可省略的 SKU 文本（保留列宽与行高节奏）
 * - 总览提醒：标题前缀命中商品的 .rem 条目把通用图标换成对应商品图（保留警示色细环）
 * 每处都要求行内同时存在订单号与可识别 SKU，不匹配则跳过而不是猜测。
 */
function decorate(html: string): string {
  if (html.includes(MARK) || !html.includes('data-ds-id="ad-')) return html;
  let next = html;

  next = next.replace(/<button\b([^>]*\bclass="qrow"[^>]*)>([\s\S]*?)<\/button>/g, (all, attrs: string, inner: string) => {
    const rowId = /data-ds-id="(ad-(?:qk|hit)-\d+)"/.exec(attrs)?.[1];
    if (!rowId || inner.includes('class="art-th') || !/SO-\d+/.test(inner)) return all;
    const sku = /<span class="qs">([^<]+)<\/span>/.exec(inner);
    const product = sku ? productOf(sku[1]) : undefined;
    if (!sku || !product) return all;
    const id = rowId.replace(/^ad-/, 'ad-art-');
    const cell = `<span class="qs">${thumb(product, id, 28)}<span class="art-t">${sku[1]}</span></span>`;
    return `<button${attrs}>${inner.replace(sku[0], cell)}</button>`;
  });

  next = next.replace(/<tr>([\s\S]*?)<\/tr>/g, (all, inner: string) => {
    const rowId = /data-ds-id="(ad-o-\d+)"/.exec(inner)?.[1];
    if (!rowId || inner.includes('class="art-th') || !/SO-\d+/.test(inner)) return all;
    const cell = /<td class="c-sku">([^<]+)<\/td>/.exec(inner);
    const product = cell ? productOf(cell[1]) : undefined;
    if (!cell || !product) return all;
    const id = rowId.replace(/^ad-o-/, 'ad-art-o-');
    const content = `<td class="c-sku"><span class="art-cell">${thumb(product, id, 30)}<span class="art-t">${cell[1]}</span></span></td>`;
    return `<tr>${inner.replace(cell[0], content)}</tr>`;
  });

  next = next.replace(/<div class="rem">([\s\S]*?)<\/div><\/div>/g, (all, inner: string) => {
    if (inner.includes('class="art-th')) return all;
    const title = /<b>([^<]+)<\/b>/.exec(inner)?.[1] ?? '';
    const product = productOf(title.split(' · ')[0]);
    const icon = /<span class="ri">[\s\S]*?<\/span>/.exec(inner);
    if (!product || !icon) return all;
    const id = `ad-art-rem-${product.key}`;
    return `<div class="rem">${inner.replace(icon[0], thumb(product, id, 28, 'art-rem'))}</div></div>`;
  });

  if (next === html) return html;
  return next.includes('</head>') ? next.replace('</head>', `<style>${CSS}</style></head>`) : next;
}

/**
 * 在 adminDemo → useAdminKits → addAdminGuide 之后、registerKits 之前调用。
 * 幂等：素材按固定 ad- 标识补齐，页面已含缩略图标记时不再改写。
 */
export function addAdminArt(p: Project): void {
  const known = new Map(p.assets.map(asset => [asset.id, asset]));
  for (const product of PRODUCTS) {
    const asset = { id: product.assetId, name: product.name, kind: 'image' as const, data: product.data, tags: [...product.tags] };
    const existing = known.get(asset.id);
    if (existing) {
      if (existing.data !== asset.data) Object.assign(existing, asset);
      continue;
    }
    p.assets.push(asset as Asset);
  }

  for (const frame of framesOf(p)) {
    frame.html = decorate(frame.html);
    const states = frame.states;
    if (states) for (const key of Object.keys(states)) states[key] = decorate(states[key]);
  }

  if (!p.design.includes(DESIGN_MARK)) p.design = `${p.design ? `${p.design}\n` : ''}${DESIGN_NOTE}`;
}

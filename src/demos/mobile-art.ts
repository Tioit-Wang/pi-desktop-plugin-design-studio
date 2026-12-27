import type {Asset, Frame, Project} from '../model'
import {art} from './art.generated'

/**
 * 城浪 CITYWAVE · 手机软件（手机参考）· 主控生图后的精修。
 *
 * 只改「画面从哪里来」，不改信息与交互：
 * - 发现页「浦江夜航」主海报与浅色详情页海报换成真实 WebP（art.cruise），标题、价格圈、标签仍是可编辑的文字叠加；
 * - 热榜里「暗房显影」「梧桐市集」两张小卡换成 art.cinema / art.market；
 * - 深色详情与选场次页的小插画保留原创内联 SVG：cruise 只用在同一场活动的两处主视觉，不再铺到第三处；
 * - 其余画布、组件、链接、流程、数据与所有既有 data-ds-id 原样保留。
 *
 * 精修点：照片自带深蓝 / 向日黄 / 青绿，与城浪既有粗墨线、硬投影、黄蓝徽标同色系。
 * 因此不改容器尺寸（海报仍 252 / 292 高，缩略图仍 76×84），只补两层压暗渐变保证叠加文字对比度，
 * 把直接压在亮部的日期牌与编号改为墨线描边的深蓝底胶囊，避免半透明底在黄月亮上失读。
 */

const DISCOVER = 'mb-f-discover'
const LIGHT = 'mb-f-detail'

/** 图片节点 ID：全局唯一、可选中，均带中文 alt。 */
const HERO = 'mb-art-hero'
const DETAIL = 'mb-art-detail'
const CINEMA = 'mb-art-cinema'
const MARKET = 'mb-art-market'

/** 素材 ID：与既有 mb-a-logo / mb-a-qr 同一命名空间，全局唯一。 */
const A_CRUISE = 'mb-a-art-cruise'
const A_CINEMA = 'mb-a-art-cinema'
const A_MARKET = 'mb-a-art-market'

/** 三张离线 WebP 素材（kind: image）；同一数据地址只注册一次。 */
const artAssets = (): Asset[] => [
  {id: A_CRUISE, name: '浦江夜航 · 丝网印主海报', kind: 'image', data: art.cruise, tags: ['海报', '夜游', '主视觉'], favorite: true},
  {id: A_CINEMA, name: '暗房显影 · 胶片体验展缩略图', kind: 'image', data: art.cinema, tags: ['缩略图', '展览', '胶片']},
  {id: A_MARKET, name: '梧桐市集 · 夏日手作场缩略图', kind: 'image', data: art.market, tags: ['缩略图', '市集', '手作']}
]

const photo = (id: string, src: string, alt: string, width: number, height: number): string =>
  `<img class="art-photo" data-ds-id="${id}" src="${src}" alt="${alt}" width="${width}" height="${height}" decoding="async">`

const HERO_PHOTO = photo(HERO, art.cruise, '浦江夜航主海报：深蓝江面、青绿水波与向日黄圆月下的夜游船', 600, 400)
const DETAIL_PHOTO = photo(DETAIL, art.cruise, '浦江夜航丝网印海报：深蓝夜空、青绿波纹与向日黄圆月', 600, 400)
const CINEMA_PHOTO = photo(CINEMA, art.cinema, '暗房显影 · 胶片体验展海报缩略图', 228, 152)
const MARKET_PHOTO = photo(MARKET, art.market, '梧桐市集 · 夏日手作场海报缩略图', 228, 152)

/**
 * 发现页：主海报满铺裁切 + 顶部与底部两段压暗；日期牌改实底墨线胶囊；热榜缩略图满铺裁切。
 * 追加在原样式表末尾，靠同优先级后置覆盖原 SVG 版式，不删改任何既有规则。
 */
const DISCOVER_CSS = `.hero>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 46%;pointer-events:none;user-select:none;filter:saturate(1.06) contrast(1.03)}.hero:after{background:linear-gradient(180deg,rgba(9,18,54,.62) 0,rgba(9,18,54,.18) 15%,rgba(9,18,54,0) 30%),linear-gradient(180deg,rgba(9,18,54,0) 40%,rgba(9,18,54,.8) 64%,rgba(9,18,54,.96) 84%,#091236 100%)}.hero-top em{box-shadow:2px 2px 0 var(--ink)}.hero-top i{border:2px solid var(--ink);background:var(--navy);color:var(--teal);box-shadow:2px 2px 0 var(--ink)}.hero-txt em{text-shadow:0 1px 0 var(--ink)}.hero-txt b{text-shadow:2px 2px 0 var(--ink),0 2px 16px rgba(9,18,54,.72)}.hero-txt small{color:var(--paper);text-shadow:0 1px 0 var(--ink)}.thumb>img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 46%;filter:saturate(1.06) contrast(1.04)}`

/** 浅色详情页：海报满铺裁切；编号 NO.01 从亮部裸字改为墨线深蓝胶囊；标题与副文案加描边和暗角。 */
const DETAIL_CSS = `.poster>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:52% 46%;pointer-events:none;user-select:none;filter:saturate(1.06) contrast(1.03)}.poster:after{background:linear-gradient(180deg,rgba(9,18,54,.58) 0,rgba(9,18,54,.16) 13%,rgba(9,18,54,0) 28%),linear-gradient(180deg,rgba(9,18,54,0) 38%,rgba(9,18,54,.72) 58%,rgba(9,18,54,.95) 80%,#091236 100%)}.ptag{box-shadow:2px 2px 0 var(--ink)}.pnum{top:13px;right:12px;display:inline-flex;align-items:center;height:28px;padding:0 10px;border:2px solid var(--ink);border-radius:999px;background:var(--navy);color:var(--teal);box-shadow:2px 2px 0 var(--ink)}.ptxt em{text-shadow:0 1px 0 var(--ink)}.ptxt h1{text-shadow:3px 3px 0 var(--ink),0 2px 18px rgba(9,18,54,.75)}.ptxt p{color:var(--paper);text-shadow:0 1px 0 var(--ink)}`

/** 只替换一处；模式失配立即报错，避免静默留下旧 SVG 或只换了一半素材。 */
function swap(html: string, pattern: RegExp, insert: (match: RegExpExecArray) => string, label: string): string {
  const match = pattern.exec(html)
  if (!match) throw Error(`手机软件生图精修：未找到${label}`)
  return html.slice(0, match.index) + insert(match) + html.slice(match.index + match[0].length)
}

/** 按固定次数替换（热榜两张卡一次换完，各自按标签取图）。 */
function swapAll(html: string, pattern: RegExp, insert: (match: RegExpExecArray) => string, count: number, label: string): string {
  const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g')
  const matches = Array.from(html.matchAll(re))
  if (matches.length !== count) throw Error(`手机软件生图精修：${label}应命中 ${count} 处，实际 ${matches.length} 处`)
  let out = '', cursor = 0
  for (const m of matches) {
    out += html.slice(cursor, m.index) + insert(m)
    cursor = m.index + m[0].length
  }
  return out + html.slice(cursor)
}

/** 在样式表末尾追加规则（文档仅一个 head 内 style，故取第一个 </style>）。 */
const appendCss = (html: string, css: string, label: string): string =>
  swap(html, /<\/style>/, () => css + '</style>', label)

/**
 * 给「手机软件（手机参考）」工程换上新生成的三张海报。
 * 主控顺序：mobileDemo → addMobileGuide → addMobileArt → registerKits；重复调用不再追加素材。
 */
export function addMobileArt(p: Project): void {
  if (!Array.isArray(p.assets)) p.assets = []
  if (p.assets.some(a => a.id === A_CRUISE || a.id === A_CINEMA || a.id === A_MARKET)) return
  const frames = p.boards.flatMap(b => b.frames)
  const frame = (id: string): Frame => {
    const found = frames.find(f => f.id === id)
    if (!found) throw Error(`手机软件生图精修：缺少画布 ${id}`)
    return found
  }
  const discover = frame(DISCOVER)
  const light = frame(LIGHT)

  // 发现页：主海报（仅替换按钮内原先的内联 SVG，按钮本身与其 aria-label 不变）
  discover.html = swap(discover.html,
    /(<button type="button" class="hero"[^>]*>)[\s\S]*?(<span class="hero-top">)/,
    m => m[1] + HERO_PHOTO + m[2], '发现页主海报')
  // 热榜两张小卡：只替换 <article class="row"> 里缩略图容器内的 SVG，文案、收藏按钮与行结构保持原样
  discover.html = swapAll(discover.html,
    /(<article class="row"><span class="thumb">)<svg\b[\s\S]*?<\/svg>(<\/span><span class="rtxt"><em class="rtag">)(展览 · 西岸|市集 · 徐汇)(<\/em>)/,
    m => m[1] + (m[3] === '展览 · 西岸' ? CINEMA_PHOTO : MARKET_PHOTO) + m[2] + m[3] + m[4], 2, '热榜缩略图')
  discover.html = appendCss(discover.html, DISCOVER_CSS, '发现页样式表')

  // 浅色详情页：只换海报插画；深色详情（mb-f-dark）继续使用原创 SVG
  light.html = swap(light.html,
    /(<section class="poster">)[\s\S]*?(<span class="ptag">)/,
    m => m[1] + DETAIL_PHOTO + m[2], '浅色详情页海报')
  light.html = appendCss(light.html, DETAIL_CSS, '浅色详情页样式表')

  p.assets.push(...artAssets())
}

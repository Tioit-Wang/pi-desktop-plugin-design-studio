import type { ComponentDef } from '../model';

type Kit = { id: string; name: string; platform: string; color: string; radius: number; height: number; font: number; detail: string };
const web = 'Web', mobile = '移动', all = '跨端';
export const kits: Kit[] = [
  { id: 'native', name: 'Native', platform: web, color: '#2563eb', radius: 4, height: 34, font: 14, detail: '浏览器原生控件' },
  { id: 'bootstrap', name: 'Bootstrap', platform: web, color: '#0d6efd', radius: 6, height: 38, font: 16, detail: '官方 CSS · 无 JS 插件' },
  { id: 'shadcn', name: 'shadcn/ui', platform: web, color: '#18181b', radius: 6, height: 36, font: 14, detail: '中性色 · 弱投影' },
  { id: 'antd', name: 'Ant Design', platform: web, color: '#1677ff', radius: 6, height: 32, font: 14, detail: '紧凑表单 · 蓝色主操作' },
  { id: 'element', name: 'Element Plus', platform: web, color: '#409eff', radius: 4, height: 32, font: 14, detail: '细边框 · 轻量反馈' },
  { id: 'mui', name: 'Material / MUI', platform: all, color: '#1976d2', radius: 4, height: 36, font: 14, detail: '悬浮投影 · 大写按钮' },
  { id: 'fluent', name: 'Fluent', platform: web, color: '#0f6cbd', radius: 4, height: 32, font: 14, detail: '底沿描边 · 分层表面' },
  { id: 'arco', name: 'Arco Design', platform: web, color: '#165dff', radius: 2, height: 32, font: 14, detail: '浅底 · 小圆角' },
  { id: 'naive', name: 'Naive UI', platform: web, color: '#168553', radius: 3, height: 34, font: 14, detail: '绿色强调 · 窄描边' },
  { id: 'framework7', name: 'Framework7', platform: mobile, color: '#007aff', radius: 8, height: 40, font: 16, detail: '整行列表 · 导航层级' },
  { id: 'ionic', name: 'Ionic', platform: mobile, color: '#0054e9', radius: 8, height: 44, font: 15, detail: '触控按钮 · 列表分隔' },
  { id: 'vant', name: 'Vant', platform: mobile, color: '#1989fa', radius: 2, height: 44, font: 14, detail: '通栏操作 · 紧凑单元格' },
  { id: 'ant-mobile', name: 'Ant Design Mobile', platform: mobile, color: '#1677ff', radius: 4, height: 46, font: 17, detail: '大字号 · 大触控面' },
  { id: 'konsta', name: 'Konsta UI', platform: mobile, color: '#6750a4', radius: 24, height: 44, font: 14, detail: '胶囊操作 · 分组卡片' },
  { id: 'ios', name: '自研 iOS', platform: mobile, color: '#007aff', radius: 13, height: 50, font: 17, detail: '分组列表 · Web 表达，非 UIKit' },
  { id: 'macos', name: '自研 macOS', platform: web, color: '#006fe6', radius: 6, height: 26, font: 13, detail: '桌面工具栏 · Web 表达，非 AppKit' },
];

export function catalog(kit: Kit): ComponentDef[] {
  const { id, name, color, radius, height, font } = kit;
  const bs = id === 'bootstrap', native = id === 'native';
  function control(kind: string, label: string, html: string, props: Record<string, string>, alt?: string): ComponentDef {
    const wrap = (code: string) => bs ? `<div data-ds-bs="" data-bs-theme="light">${code}</div>` : code;
    return { id: `kit-${id}-${kind}`, name: label, library: name, version: 1, html: wrap(html), props,
      variants: alt ? { 次要: wrap(alt) } : {}, description: kit.detail };
  }
  const narrow = kit.platform === mobile;
  const size = `box-sizing:border-box;font:400 ${font}px/1.4 system-ui,sans-serif;min-height:${height}px;border-radius:${radius}px;padding:0 ${narrow ? 18 : 14}px;max-width:100%;`;
  const accent = `var(--primary,${color})`;
  const surface = ['arco','ios','konsta'].includes(id) ? 'background:#f2f3f5;border:1px solid transparent' : `background:white;border:1px solid ${id === 'element' ? '#dcdfe6' : '#d4d4d8'}`;
  const effect = id === 'mui' ? 'box-shadow:0 2px 4px #0003;text-transform:uppercase;letter-spacing:.05em;' : id === 'macos' ? 'background-image:linear-gradient(#fff3,transparent);box-shadow:0 1px 2px #0003;' : ['antd','shadcn','fluent'].includes(id) ? 'box-shadow:0 1px 2px #0002;' : '';
  const button = (outline: boolean) => {
    const style = outline ? `background:white;color:${accent};border:1px solid ${accent};` : `background:var(--button-bg,${accent});color:white;border:0;${effect}`;
    const attr = bs ? `class="btn btn-${outline ? 'outline-' : ''}primary"` : `style="${size}${style}cursor:pointer;font-weight:500;${narrow ? 'width:100%;' : ''}"`;
    return `<button type="button" ${native && !outline ? '' : attr}>{{text}}</button>`;
  };
  const input = bs ? 'class="form-control"' : native ? '' : `style="${size}${surface};outline-color:${accent};width:100%;color:#202125;${id === 'fluent' ? 'border-bottom-color:#777;' : ''}"`;
  const check = bs ? '<label class="form-check form-switch"><input class="form-check-input" type="checkbox" role="switch"><span class="form-check-label">{{text}}</span></label>' : `<label style="display:flex;gap:10px;align-items:center;min-height:${height}px;font:${font}px system-ui;cursor:pointer"><input type="checkbox" style="accent-color:${accent};width:${narrow ? 20 : 16}px;height:${narrow ? 20 : 16}px"><span>{{text}}</span></label>`;
  const controls = [
    control('button', '按钮', button(false), { text: '继续' }, button(true)),
    control('input', '输入框', `<input ${input} type="text" aria-label="{{text}}" placeholder="{{text}}">`, { text: '请输入内容' }),
    control('check', bs ? '开关' : '复选框', check, { text: '接收通知' }),
    control('select', '选择器', `<select ${bs ? 'class="form-select"' : input} aria-label="选择"><option>{{text}}</option><option>{{slot}}</option></select>`, { text: '按时间排序', slot: '按名称排序' }),
  ];
  if (bs) controls.push(control('range', '滑块', '<input type="range" class="form-range" aria-label="进度" min="0" max="100" value="{{number}}">', { number: '45' }));
  else if (narrow) controls.push(control('cell', '列表单元格', `<details style="${size}${surface};padding:12px 16px;color:#18181b"><summary style="cursor:pointer;line-height:1.7">{{text}}</summary><div style="padding-top:8px;color:#61616a;font-size:.88em">{{slot}}</div></details>`, { text: '配送方式', slot: '工作日送达' }));
  else controls.push(control('card', '内容卡片', `<article style="${size}${surface};${effect}padding:16px;color:#202125"><strong>{{text}}</strong><p style="margin:8px 0 0;color:#666">{{slot}}</p></article>`, { text: '最近更新', slot: '所有内容已同步' }));
  if (id === 'ios') controls.push(control('segment','分段选择',
    '<div style="display:flex;align-items:center;padding:2px;gap:2px;border-radius:10px;background:#7676801f;font:600 13px system-ui;color:#17171a"><label style="flex:1;text-align:center;padding:6px 14px;border-radius:8px;background:white;box-shadow:0 1px 4px #0002"><input type="checkbox" checked style="accent-color:#007aff"> {{text}}</label><label style="flex:1;text-align:center;padding:6px 14px"><input type="checkbox" style="accent-color:#007aff"> {{slot}}</label></div>',
    { text:'照片',slot:'视频' }));
  if (id === 'macos') controls.push(control('toolbar','窗口工具栏',
    '<header style="display:flex;gap:7px;align-items:center;background:linear-gradient(#fafafa,#ececec);border:1px solid #d4d4d4;border-radius:10px 10px 0 0;padding:12px;font:600 13px system-ui;color:#38383a"><span style="width:11px;height:11px;background:#ff6059;border-radius:50%"></span><span style="width:11px;height:11px;background:#ffbd44;border-radius:50%"></span><span style="width:11px;height:11px;background:#28c840;border-radius:50%"></span><strong style="margin:0 12px">{{text}}</strong><input type="search" placeholder="{{slot}}" style="min-width:0;width:100px;border:1px solid #ccc;border-radius:6px;padding:4px 7px;margin-left:auto"></header>',
    { text:'资料库',slot:'搜索' }));
  return controls;
}

/** Select complete upstream blocks, not recreated declarations. @scope keeps reboot and
 * unrelated classes out of the editor and the rest of the user's page. */
export function bootstrapSheet(source: string, license: string, version: string) {
  const slice = (start: string, end: string) => {
    const from = source.indexOf(`\n${start}`), to = source.indexOf(`\n${end}`, from + 1);
    if (from < 0 || to < 0) throw Error('本地 Bootstrap 版本不兼容，无法插入');
    return source.slice(from, to);
  };
  if (!source.includes(`v${version} `) || !license.includes('The Bootstrap Authors')) throw Error('缺少 Bootstrap 版本或许可证');
  const css = slice(':root,','[data-bs-theme=dark] {').replace(':root,', ':scope,') + slice('.form-control {','.form-floating {') + slice('.btn {','.btn-secondary {') + slice('.btn-outline-primary {','.btn-outline-secondary {');
  return `<style data-ds-bootstrap="${version}">/*! Bootstrap v${version} · scoped CSS subset\n${license} */\n@scope ([data-ds-bs]) { :scope,:scope * { box-sizing:border-box } :scope {font:16px/1.5 system-ui;color:var(--bs-body-color)} ${css} }</style>`;
}

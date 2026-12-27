# Design Studio 0.1.0 · 导出和回收站补验

2026-12-27 UTC，Windows x64 10.0.26300，Node 22.19.0，Playwright 1.66.1，Chrome 159.0.8154.113，PI-Desktop 0.25.2-beta.6 / Electron 43.6.0。

最终包 2541767 字节，SHA-256 `41abaa61c0a0c569fa6aa92cd04b468d18dc01fad8d5100a2a246cba62c216de`。PluginCheck → PluginPack → `node scripts/verify-builtin.mjs`，归档、运行目录及内置版本共 20 文件完全一致。以下仅列补验，首轮见 [Electron](electron.md) 和 [Chrome](browser.md)，不重复计数。

[全量单测](unit.md) 283/283，严格类型检查通过。回收站为可恢复的软删除，不销毁外部文件；取消确认不改变工程。缓存清理从渲染队列中移除离屏 Warm 画布，保留活动和可见文档；删除过期历史是独立操作。

## Chrome 补验

`STUDIO_PORT=5398 npm run e2e -- e2e/home.spec.ts e2e/exchange.spec.ts e2e/system/board-stress.spec.ts e2e/history-ui.spec.ts e2e/system/horizontal-scroll.spec.ts e2e/system/scrollbars.spec.ts --reporter=line --workers=3`

画板专项增加二次移出视野后显式清缓存，核对实际驻留数降至 1、活动 iframe 保持连接，返回后原稿重新显示。下列为实际运行的用例：

```text
2026-12-27T13:22:35Z
[1/28] e2e\home.spec.ts:3:1 › DS-20 DS-10 空白项目、重命名、复制、搜索、归档恢复和移除
[2/28] e2e\history-ui.spec.ts:3:1 › DS-09 DS-48 命名交付基准，视觉、结构、源码比较与单画布恢复撤销
[3/28] e2e\exchange.spec.ts:21:1 › DS-45 静态目录保留相对样式和页面导航，原目录不变，脚本不执行
[4/28] e2e\exchange.spec.ts:39:1 › DS-45 第三方格式在确认前说明转换和有损范围
[5/28] e2e\history-ui.spec.ts:41:1 › DS-10 DS-09 空白名称不可保存，同版本不覆盖，存储分析不删除记录
[6/28] e2e\exchange.spec.ts:49:1 › DS-46 倍率 PNG 实际像素、局部导出、整板 PDF 页数
[7/28] e2e\system\board-stress.spec.ts:80:1 › DS-12 六类辅助对象：排版、换行、色块、反向箭头和参考图都留在画板层
[8/28] e2e\home.spec.ts:45:1 › DS-21 DS-20 窄屏、键盘取消、视图记忆与模板起步
[9/28] e2e\exchange.spec.ts:76:1 › DS-47 脱离宿主离线打开 HTML、查看器并演示，工程 ZIP 再导入
[10/28] e2e\system\board-stress.spec.ts:139:1 › DS-12 混合分区按中心归组，折叠平移、撤销重做、解散再恢复不吞邻居
[11/28] e2e\system\horizontal-scroll.spec.ts:64:5 › 360×650 › 浮动工具栏：横滚往返后点击末项打开添加元素菜单
[12/28] e2e\exchange.spec.ts:93:1 › DS-48 固定交付基准后添加文字，只下载有关页面差异
[13/28] e2e\system\board-stress.spec.ts:182:1 › DS-12 非整数倍率下调整尺寸、键盘微调与取消编辑，撤销不回退镜头
[14/28] e2e\system\horizontal-scroll.spec.ts:80:5 › 360×650 › 工程标签：横滚切到首项，再横滚点击末项切回
[15/28] e2e\system\scrollbars.spec.ts:62:5 › 360×650 › 首页模板中心：滚至末卡并打开新建对话框
[16/28] e2e\system\board-stress.spec.ts:217:1 › DS-15 远离视口时编辑过的长页保留滚动和 DOM，冷画布卸载，返回后重建
[17/28] e2e\system\scrollbars.spec.ts:70:5 › 360×650 › 组件抽屉：滚至末段并插入实例
[18/28] e2e\system\horizontal-scroll.spec.ts:64:5 › 1400×650 › 浮动工具栏：横滚往返后点击末项打开添加元素菜单
[19/28] e2e\system\board-stress.spec.ts:268:1 › DS-15 关联源编辑与撤销只重载两份文档，解除关联后只更新原稿
[20/28] e2e\system\scrollbars.spec.ts:80:5 › 360×650 › 组件抽屉：空库无多余滚动
[21/28] e2e\system\horizontal-scroll.spec.ts:80:5 › 1400×650 › 工程标签：横滚切到首项，再横滚点击末项切回
[22/28] e2e\system\scrollbars.spec.ts:94:5 › 360×650 › 长属性：滚至末项并展开 HTML 属性
[23/28] e2e\system\board-stress.spec.ts:312:1 › DS-15 主题切换只刷新实际引用品牌变量的画布，不相关变量提交不重载
[24/28] e2e\system\scrollbars.spec.ts:62:5 › 1400×760 › 首页模板中心：滚至末卡并打开新建对话框
[25/28] e2e\system\board-stress.spec.ts:336:1 › DS-15 连续缩放跨越预览阈值，点击预览晋升活动页，另一页回到可交互级
[26/28] e2e\system\scrollbars.spec.ts:70:5 › 1400×760 › 组件抽屉：滚至末段并插入实例
[27/28] e2e\system\scrollbars.spec.ts:80:5 › 1400×760 › 组件抽屉：空库无多余滚动
[28/28] e2e\system\scrollbars.spec.ts:94:5 › 1400×760 › 长属性：滚至末项并展开 HTML 属性
  28 passed (25.4s)
2026-12-27T13:23:02Z
```

## Electron 补验

真实临时目录授权、工程读写、窗口和下载。普通单张透明 PNG、WebP 的空白位置 RGBA 为 [0,0,0,0]，80×48 的半透明红色裁剪逐像素 [255,0,0,128]，取消透明后白底 [255,255,255,255]。白底长图另验宿主分片拼接。工程删除取消后对比清单，确认后刷新再恢复，清缓存后核对存储分析和目录树。模拟旧包仅版本不同。

### resources

`node scripts/electron/resources.mjs`

```text
2026-12-27T13:25:04Z
Reader Chrome 159.0.8154.113 Electron 43.6.0
PASS DS-32: extraction without libraries, shared dependency, duplicate, priority, inheritance, disable, component board
PASS DS-34 UI / DS-35: theme chains and cycle guards, Bootstrap CSS, native interactions, Vant adaptation, downloaded HTML
PASS DS-38: atomic batch and deduplication, font fallback UI, icon aliases, replacement, deletion guard, reload, global asset
PASS DS-45/47: format loss summaries, rejected inputs, snippet, directory, asset and offline ZIP navigation, sources unchanged
PASS DS-46: unsliced PNG/WebP alpha, 50% alpha element crop, white host background when unchecked
PASS DS-38/46: real font omission and refusal, host crop pixels, labels, JPEG/WebP, vector SVG, duplicate names, multipage PDF, slicing, size rejection
PASS DS-40/53 inventory: 41 offline records, 16 component lists, 11 templates/guides
PASS DS-36/40: edited mobile shop, template round trip, original untouched, upgrade preview, incompatible/license/path/link rejection
PASS DS-47/53: exported HTML, prototype, read-only viewer zoom, boards, playback, corrupted ZIP rejection and reimport playback
PASS DS-48/53: read-only ordinary Agent read pinned V1 after V2, changed-only ZIP and indirect dependencies, workspace unchanged
PASS DS-34: expert read the saved DESIGN.md and resolved button token through the native reference
2026-12-27T13:25:42Z
exit=0
```

### projects

`node scripts/electron/projects.mjs`

```text
2026-12-27T13:24:18Z
Isolated runtime: { electron: '43.6.0', chrome: '150.0.7871.250' }
PASS DS-20/10: blank creation, validation, rename, copy, search, archive, restore and non-destructive removal
PASS DS-06/09/10: migration, offline HTML, named comparisons, single-page restore/undo, protected assets, damaged page isolation
PASS DS-07/08: drag undo/redo, concurrent element merge, source draft and same-field conflict
PASS DS-11: independent tabs, clipboard copy, zoom, source cursors and unchanged delivery files across restart
PASS DS-03/50: directory isolation, invalidated grant, fresh authorization and untrusted import with intact originals
PASS DS-08/50: interrupted writer, authorized recovery, idempotent reopen, two further saves and full reload
2026-12-27T13:25:04Z
exit=0
```

### capture

`node scripts/electron/capture.mjs`

```text
2026-12-27T13:25:42Z
Zoom 1.25 live crop: { x: 801, y: 187, width: 32, height: 32 } #b65b16
PASS hidden window rejected, same live pixels after show
PASS DS-05/46: 560px scroll, live PNG before/after, viewport and child isolation, rate/overlap guard, all 476160 long-page pixels match six bands
2026-12-27T13:25:55Z
exit=0
```

### scrollbars

`node scripts/electron/scrollbars.mjs`

```text
2026-12-27T13:24:00Z
light {
  range: 788,
  overflowX: 0,
  gutter: 6,
  bar: '6px',
  thumb: 'rgba(0, 0, 0, 0)',
  doc: [ 0, 0 ]
}
captured scroll-light-idle
captured scroll-light
captured scroll-light-bottom
captured scroll-light-focus
dark {
  range: 788,
  overflowX: 0,
  gutter: 6,
  bar: '6px',
  thumb: 'rgba(0, 0, 0, 0)',
  doc: [ 0, 0 ]
}
captured scroll-dark-idle
captured scroll-dark
captured scroll-dark-bottom
captured scroll-dark-focus
PASS DS-21: native light/dark thumb pixels, top/bottom, scroll isolation, zero short-content gutter [ [ 1032, 2064 ], [ 1032, 2064 ] ]
2026-12-27T13:24:18Z
exit=0
```

### manual

`node scripts/electron/manual.mjs`

```text
2026-12-27T13:23:45Z
PASS DS-13/22/24/25: linked responsive frames, atomic mixed edit, lock inheritance, source selection
PASS DS-21/26/51: blank login, layers, source, keyboard, native chat focus, resize, dock and disk reopen
PASS DS-18: imported script disabled, denied, explicitly allowed in isolated preview, then reset
2026-12-27T13:23:59Z
exit=0
```

### install

`node scripts/electron/install.mjs dist/runtime/dist/*.piplug dist/previous/dist/*.piplug`

```text
2026-12-27T13:23:33Z
PluginPack 0.1.0 sha256=41abaa61c0a0c569fa6aa92cd04b468d18dc01fad8d5100a2a246cba62c216de; simulated previous 0.1.0-simulated.1 (same runtime)
Installed 0.1.0-simulated.1; upgraded=false
Installed 0.1.0; upgraded=true
Reopened saved artboard via sidebar
Reopened saved artboard via command
Installed 0.1.0-simulated.1; upgraded=true
Reopened saved artboard via command
Installed 0.1.0; upgraded=true
Reopened saved artboard via command
PASS DS-01/54: install, upgrade, disable/enable, simulated rollback, restore, uninstall; 11 external project files unchanged
2026-12-27T13:23:45Z
exit=0
```

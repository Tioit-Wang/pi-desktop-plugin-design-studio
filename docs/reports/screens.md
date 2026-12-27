# Design Studio 0.1.0 · 界面实录

2026-12-27，Windows x64，PI-Desktop 0.25.2-beta.6 内置构建；以下是合成测试工程的真实窗口截图。运行时间及断言见 [Electron 日志](electron.md)、[浏览器用例](browser.md)。

## 滚动条有没有真的画出来？

修复前，属性栏可滚动 788 px，但悬停与静置的滑块区域没有一个像素改变。现在仅在工坊外壳设置原生滚动条，改变滚动容器上的 CSS 变量触发 Chromium 重绘，不改用户画稿、沙箱或导出页。系统强制颜色模式沿用系统规则，不在本次截图范围。

![浅色和深色，依次为静置、悬停、滚至底部](screens/scroll-compare.png)

原始窗口 1320×740，每格按实测区域 (1013,137) 裁出 307×603，1:1 未放大，未额外描画滑块。左右对比每栏最右侧。静置时透明，悬停、聚焦或滚动时出现，滚动结束且焦点指针都离开后隐藏。长内容预留 6px，显示时不挤动布局；空库没有预留空槽。

| 原始 PNG | 静置 | 悬停 | 键盘聚焦 | 滚到底 |
|---|---|---|---|---|
| 浅色 | [原图](screens/scroll-light-idle.png) | [原图](screens/scroll-light.png) | [原图](screens/scroll-light-focus.png) | [原图](screens/scroll-light-bottom.png) |
| 深色 | [原图](screens/scroll-dark-idle.png) | [原图](screens/scroll-dark.png) | [原图](screens/scroll-dark-focus.png) | [原图](screens/scroll-dark-bottom.png) |

- `node scripts/electron/scrollbars.mjs`：指针停在栏外，首控件聚焦后按 Tab，浅深色均与静置相差 1,032 像素；悬停同为 1,032，顶部与底部相差 2,064。按住滑块向下拖 100px，两种主题均滚动 230px，反向拖回 0。滚轮到底时末项可见，画板倍率不变。窗口根级两个方向的溢出均为 0。见 [测量值](scrollbars.json)、[短内容](screens/scroll-short.png)。
- [Chrome 纵向专项](scroll-browser.md)：360×650、1400×760，模板中心、展开管理库、空库和长属性栏。通过滚轮抵达末项后用屏幕坐标点击，避免自动滚入视口导致误判。
- [Chrome 横向专项](scroll-horizontal.md)：360px 宽时浮动工具栏可横滚 69px，四个工程标签可横滚 198px；首尾实际可点，画布位置、尺寸和倍率不变。1400px 宽时两处范围均为 0。大幅越界手势可能触发 Chrome 历史导航，详见专项记录。

## 编辑与恢复

![三画布工作台，局部文本修改后](screens/studio-edited.png)

[初稿](screens/studio.png) · [切为深色](screens/studio-dark.png) · [撤销](screens/studio-undo.png) · [模板中心](screens/gallery.png) · [测量值](visual.json)

每个比较区域 136,950 像素。编辑目标改变 739 像素，相邻画布变化 0；切换工作台主题后画稿变化 0，撤销与原稿差异 0。重做、保存并重新打开后验证编辑仍在。

[工程首页](screens/home.png) · [响应式双画布](screens/editor.png) · [源码分屏](screens/source.png) · [版本对比](screens/history.png) · [独立演示](screens/presentation.png)

## 宿主协作与离线交付

![发送前的原生草稿和引用](screens/composer.png)

[专家与子代理光标](screens/cursors.png) · [资源抽屉](screens/resources.png) · [独立 Chrome 离线原型](screens/mobile.png)

协作使用本机模型协议夹具，原生输入框、授权、工具、渲染与持久化由真实宿主执行。移动商品详情截自离线导出的原型，不是系统原生控件。详见 [协作](collaboration.md) 和 [资源及交付](resources.md)。

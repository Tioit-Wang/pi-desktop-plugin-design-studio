# 编辑器手工操作与独立演示同步验证

2026-12-27，本机时间 UTC+08:00。两个 Electron 场景通过，局部单测 **46/46** 通过（新增 20，跳过 0）。下方另列一个在 HTML 片段上复现的产品问题，未修改产品。

## 环境与复现

Windows x64 10.0.26300，显示器 2560 × 1440，Node.js v22.19.0，Playwright 1.66.1，Electron 43.6.0。运行目录为 `pi-desktop-plugin-design-studio/`。使用现有 `scripts/electron/boot.mjs` 启动本地已构建的 PI-Desktop 和随附插件，每次独立配置、数据目录和项目。仅使用合成 HTML、CSS、流程数据与本地输入；不发起聊天或模型调用。没有重建、安装或改动宿主。

| 成功运行时间 | 命令 | 结果 |
| --- | --- | --- |
| 19:31:43–19:32:00 | `node scripts/electron/presentation.mjs` | 退出 0；演示显示版本 14 → 15 → 16 |
| 19:34:10–19:34:11 | `node --import tsx --test --test-reporter=spec tests/editor-boundaries.test.ts tests/editor.test.ts tests/prototype.test.ts tests/presentation.test.ts tests/shell.test.ts` | 46 通过，0 失败 |
| 19:35:28–19:36:08 | `node scripts/electron/manual.mjs` | 退出 0；关联视口、手工登录页、保存重开和沙箱检查均通过 |

新增测试 `tests/editor-boundaries.test.ts` 还通过独立严格 TypeScript 检查（`--noEmit`），三个脚本均通过 `node --check`。单测覆盖失效选择、非连续与嵌套编组、分区与关联副本、样式及草稿边界、跨板删除引用清理、定时与键盘分派、数据动作顺序、模拟数据上限、浮层返回、历史容量和动画阈值。

## 可见结果与截图

截图来自 Playwright 对实际 Studio WebContentsView 或独立演示窗口的整页视口抓取，未拼接。截图前校验 iframe 内容、可见范围与同步状态，截图后解码 PNG 核对尺寸及非空像素。画面为通过编辑器输入的本地路线样例，不是 UI 替身。

- [编辑器双画布 · 1920 × 1160](screens/editor.png)：第二画板中创建 390 × 844 手机稿及 820 × 844 关联平板稿。实测卡片在手机纵排、平板同排。平板多选将混合圆角改成 `6 * 3`，两个 iframe 的计算值均为 18px；单次撤销同时恢复 8px、12px，重做恢复 18px。手机编组并锁定后子级属性禁用，平板出现同一锁定结构；解锁、解组后两端恢复输入框和按钮。手机编辑占位文字，平板编辑标题，双向生效；字号步进到 46px 后 Esc 回到 36px。
- [源码分屏 · 1920 × 1160](screens/source.png)：定位到手机标题，CodeMirror、图层和实际画布同时可见，源码包含更新的标题和占位文字、状态为“已同步”。截图后继续输入未闭合草稿，从平板改标题；手机源码提示“草稿未覆盖新版本”，“应用”禁用，预览仍显示“周末去山野”。还原到有效版本后源码与预览再次一致。
- [独立演示窗 · 1600 × 1060](screens/presentation.png)：原生窗口中显示桌面设备、浏览路线、版本 16、查询“青湖环线”和“已加入周末计划”。在原型面板配置 `page.query` 条件及 `page.saved` 切换，用 Enter 激活按钮：空查询不生效，有查询才显示确认。编辑器内嵌预览保留另一流程和输入。暂停时收到待同步提示但仍显示版本 14、初稿与原输入；恢复后显示版本 15，保留流程、设备、方向和外框，重置本次输入；继续编辑自动到版本 16。无效草稿及移出、停靠不改变演示内容或运行数据。同版本重新演示只复用一个窗口，回到所选手机流程并清空输入。

## 调试期间发现与最终复验

**后续已修复。** `src/document/cascade.ts` 的隐式根不再继承选中节点的父指针。`tests/fragment-cascade.test.ts` 使用有限时的独立进程检查片段、仅 body、仅 html 和完整文档：修复前前两项超时，修复后 4/4 通过。Chrome `e2e/document.spec.ts` 已在无根片段上实际选择、改字、撤销、切换兄弟图层，检查计算颜色与文本。以下为发现时的记录。

调试时，含后代选择器且省略 `html`、`body` 的 HTML 片段在选中部分后代图层时卡住。独立限时探针 `inspectStyles('<style>article i{color:red}</style><main data-ds-id="m"><i data-ds-id="i">A</i></main>', 'i')` 3 秒未返回（退出 124）。`src/document/cascade.ts:62–67` 构造隐式父节点时复制目标的 `parent`，可能形成祖先环，`:40–43` 的查找无法终止。上述通过场景使用带显式 `html/head/body` 的完整文档；不代表此片段问题已通过。此项仅记录，未改产品或把会卡住的探针并入常规单测。

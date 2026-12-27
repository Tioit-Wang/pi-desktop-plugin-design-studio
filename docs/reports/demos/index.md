# 设计工坊 0.2.0｜预置项目与组件实战

[安装包](../../../dist/releases/0.2.0/pi.design.studio-0.2.0.piplug) · [使用方法](../../../README.md) · [Chrome 全量 JSON](chrome.json) · [真实内置 Electron 逐步日志](starters.txt) · [真实旧版升级记录](install.txt) · [文件清单及哈希](package.json) · [0.1.0 工作包基线](../evidence/index.md)

**验收结果**：插件单测复跑 [398/398](unit.tap.txt)，Chrome [88/88](chrome.json)，内置 Electron [示例专项](starters.txt)和下方 10 套功能回归均通过。另用真实 0.1.0 包完成安装、升级和回滚。这里的通过只覆盖所列操作，不代表宿主全仓或所有性能目标通过。

## 打开就能操作

[宽屏首页](screens/home-wide.png) · [窄屏实测](screens/chrome-narrow.png) · [浅色滚动条](screens/home-light-hover.png) · [深色滚到底](screens/home-dark-bottom.png) · [10 张裁切素材](screens/art-contact.png) · [提示词及素材说明](../../../src/demos/art/README.md)

每个工程首屏都是可编辑画稿。打开「预览」，从「预览流程」选择组件实战，可在两页间来回切换并进入对应业务。企业首页还有教学入口。这里的预约、报名和订单履约是本地模拟，不向外部服务提交。要保留初始版本，先从项目操作中复制一份。

示例边界：中台发货会把运单号和承运商带到回执，但订单列表是演示快照，不会按发货结果重新分组。编辑主组件时，默认页面的实例会更新，关联视口共用源画布；另存的替代状态 HTML 不会跟着改写。

| 项目 / 从宿主磁盘提取的清单 | 画板 / 画布 / 流程 | 内置实例 | 实际使用范围 |
|---|---:|---:|---|
| [企业落地页](landing-inventory.json) | 4 / 8 / 4 | 38 | 官网、产品、预约和回执 4 张独立业务画布，以及响应式视口和教学；shadcn/ui、Bootstrap、Native |
| [手机软件（手机参考）](mobile-inventory.json) | 3 / 11 / 6 | 13 | 城浪主流程保留原创组件；另用 Vant、Ionic、自研 iOS 做控件陈列与提醒设置 |
| [企业中台](admin-inventory.json) | 4 / 10 / 4 | 51 | 总览、订单、详情、异常详情、发货、结果、异常工作台 7 张业务画布和教学；Ant Design、Element Plus、Bootstrap |

计数方法：`starter-inventory.mjs` 从内置插件在隔离私有目录落盘的 `project.json`、组件索引、画板和 HTML 读取。`instances` 是各画布默认画面中的 `kit-*` 根节点数，包含关联视口展示，不含替代状态的重复节点；`builtins` 是项目内使用的内置定义数。`business` 排除关联视口、教程和未放置内置实例的画布。每份 JSON 列出具体节点、库名、引用 ID、参数、变体、动作、图片用途和文件校验值。共 11 个画板、29 张画布、14 条命名流程、102 个内置实例。内置目录本身包含 16 套、82 个控件，并非每个项目使用全部控件。

Bootstrap 5.3.9 使用带 MIT 授权文本的官方 CSS 子集，作用域限制在对应组件内；其他框架名称表示内置 HTML 设计适配，不声称加载了官方 React、Vue 或原生 SDK。查 [许可说明](../../licenses.md)、[生成器](../../../scripts/demo-bootstrap.mjs)、[控件目录](../../../src/components/catalog.ts)。

## 真实界面与业务路线

下列页面图均由 [Electron 专项脚本](../../../scripts/electron/starters.mjs) 从工作面板截取，预览截图仅截取实际播放器设备区域。窄屏为 Playwright Chrome 360 × 650；素材总览是切图拼版，不是操作截图。

| 项目 | 业务操作 | 教学与编辑 |
|---|---|---|
| 企业落地页 | [设计画板](screens/landing-board.png) · [首页](screens/landing-start.png) · [应用摄影](screens/landing-applications.png) · [切换机型](screens/landing-long.png) · [空表单校验](screens/landing-error.png) · [信息回执](screens/landing-success.png) · [手机端](screens/landing-responsive.png) | [认识组件](screens/landing-kit-a.png) → [实际预约](screens/landing-kit-b.png) → [填写联动](screens/landing-kit-edited.png) · [修改实例](screens/landing-playground.png) |
| 手机软件 | [设计画板](screens/mobile-board.png) · [发现](screens/mobile-start.png) · [热榜滚动及收藏](screens/mobile-hotlist.png) · [浮层筛选](screens/mobile-filter.png) · [选场次和人数](screens/mobile-booking.png) · [成功](screens/mobile-success.png) · [票夹](screens/mobile-tickets.png) · [退订空态](screens/mobile-empty.png) · [深色详情](screens/mobile-dark.png) | [控件陈列](screens/mobile-kit-a.png) → [预约提醒](screens/mobile-kit-b.png) → [操作反馈](screens/mobile-kit-edited.png) |
| 企业中台 | [设计画板](screens/admin-board.png) · [总览](screens/admin-start.png) · [搜索](screens/admin-search.png) · [订单与商品图](screens/admin-orders.png) · [审核](screens/admin-detail.png) · [发货校验](screens/admin-error.png) · [完成](screens/admin-success.png) · [异常处理](screens/admin-exception-success.png) · [规范](screens/admin-components.png) | [三库对比](screens/admin-kit-a.png) → [配送练习](screens/admin-kit-b.png) → [操作后重置](screens/admin-kit-edited.png) · [修改实例](screens/admin-playground.png) |

补充操作截图：落地页 [产品](screens/landing-product.png) → [预约表单](screens/landing-form.png) · [手机预约](screens/landing-responsive-form.png)；手机软件 [活动详情](screens/mobile-detail.png)；中台 [正常发货](screens/admin-shipping.png) 或 [异常列表](screens/admin-exceptions.png) → [异常详情](screens/admin-exception-detail.png) → [补发](screens/admin-exception-shipping.png) · [重开工程](screens/admin-reopened.png)。本页共收录 52 张 Electron 截图、1 张 Chrome 窄屏截图与 1 张素材拼版。

## 验证与边界

- [类型检查](typecheck.txt)与[离线构建](build.txt)。宿主是同级工作树 `host-design-studio`，独立分支 `feat/design-studio-builtin-df5ee548`。没有合并进主分支，也不替用户安装到个人配置。
- [插件单测完整 TAP](unit.tap.txt)：`DS_REQUIRE_RUNTIME=1 npm test`，398 通过，失败、取消、跳过、待办均为 0。[第一次并行运行](unit-first.tap.txt) 397/398，第 87 项本应捕获实时黄色元素，却返回了安全重渲染的蓝色元素。原断言保留，[单独运行](capture-only.tap.txt) 3/3 和全量重跑均通过；未确定首次失败的原因。另见下面真实宿主截图回归。
- [Chrome 原始 JSON](chrome.json)：88 项符合预期，0 失败、0 跳过、0 flaky。覆盖双窗口竞争、旧 IndexedDB 用户和坏记录、示例编辑与移除、窄屏滚动、三个项目文件下载和断网播放，以及两个企业实例修改与教学流程往返。
- [内置宿主专项](starters.txt)：三份工程真实打开，首次预置不写业务项目，应用覆盖后能撤销、重做、保存并继续跳转。独立进程重启后对比所有工程文件并核对归档、恢复与移除。深浅色首页内容滚动范围 267 px，均无根页面或水平溢出；6 px 槽中从静置到悬停变化 2068 个像素，从顶部到底部变化 1556 个像素。见 [交互断言](../../../scripts/electron/starter-journeys.mjs)、[组件断言](../../../scripts/electron/starter-kits.mjs)。
- [升级与回滚](install.txt)：用归档 0.1.0 包创建同名本地项目及外部工程，实际安装 0.2.0，禁用/启用，退回旧包，再恢复和卸载。对比同名项目和外部 11 个文件，未覆盖原工程。清空私有数据不在保留保证内。
- [安装包核对](package.json)：3,451,532 字节，20 个文件与内置目录逐字节相同。SHA-256 `120ce0cec92ddfdb2065f81bf36e58c34dab96bcf23aa2175c04cd32b0d14b34`。PluginCheck 无错误；高风险权限需授权，静态检查还提示 `fs.read`、`fs.write` 未匹配其常规调用，目录授权仍使用这两项。
- 原 54 个工作包属于 0.1.0 基线。这里是追加需求的独立报告，不以本次插件回归代替宿主全仓测试。复跑命令见 [README](../../../README.md)。
- [TODO 原始台账](../../../TODO.md) · [同步后的逐项结果](ledger.txt) · [数据库](../../tasks.sqlite)：54/54 已验收，覆盖 130 个需求编号，236 条需求映射、111 条依赖，SQLite 完整性及外键检查通过。新版示例与素材没有另算进这 54 项。

## 内置 Electron 功能回归（0.2.0）

Windows x64，PI-Desktop 0.25.2-beta.6，Electron 43.6.0，Chromium 150.0.7871.250。以下各套在隔离配置下串行运行，日志包含命令、UTC 开始时间、断言结果、退出码及用时。协作使用本地回环模型协议，验证宿主交互，不评估在线模型质量。

| 原始记录 | 实际验证 |
|---|---|
| [入口与保存](regression/smoke.txt) | 打开内置工坊，新建、编辑、撤销、保存和重开 |
| [外部修改与撤销](regression/external-undo.txt) | 5 次外部编辑、35 次提交后还原原始磁盘 HTML |
| [项目与恢复](regression/projects.txt) | 归档、版本恢复、隔离坏页、并发合并与冲突、目录失效、异常中断后恢复 |
| [编辑器](regression/manual.txt) | 关联视口、混合编辑、锁定继承、图层与源码、键盘焦点、导入脚本授权隔离 |
| [独立演示](regression/presentation.txt) | 停靠、草稿、条件动作、跨窗口同步及连续三次版本渲染 |
| [协作](regression/collaboration.txt) | 专家与普通会话、原生引用及附件、双光标、拒绝、停止与按组撤销 |
| [资源和交付](regression/resources.txt) | 组件、主题、字体、模板与许可，透明像素、PDF、切片、离线 ZIP 回放及差异交付 |
| [视觉回归](regression/visual.txt) · [像素 JSON](regression/visual.json) | 目标变化 739 像素；相邻画布、切换主题及还原后的差异均为 0，重开验证通过 |
| [宿主截图](regression/capture.txt) | 1.25 倍裁切、滚动 560 px、隐藏与恢复、越界与限流；长页 476,160 个像素逐点匹配 |
| [滚动条](regression/scrollbars.txt) · [像素 JSON](regression/scrollbars.json) | 两主题面板静置透明，悬停、聚焦各变化 1,032 像素，首尾变化 2,064 像素，拖动滚动 230 px；短内容不留空槽 |

首页实拍对照（不是面板测试的像素统计）：浅色 [静置](screens/home-light.png) → [悬停](screens/home-light-hover.png) → [末项](screens/home-light-bottom.png)；深色 [静置](screens/home-dark.png) → [悬停](screens/home-dark-hover.png) → [末项](screens/home-dark-bottom.png)。另见 [360 px 窄屏](screens/chrome-narrow.png)。

[首页滚动条六态对比图](regression/home-scroll-comparison.png)：每张原图取最右 148 × 714 px，原尺寸并排，无调色。左三列浅色，右三列深色，每组从左到右为静置、悬停、滚至末项。用 PNG 解码器独立复算两主题最右 6 px（上下各排除 2 px），均与宿主日志中的 2,068 和 1,556 像素相符。该对比图是上述六张截图的裁切拼版，不额外计次。

## 按需求定位测试

在 [本版 TAP](unit.tap.txt) 搜索 `ok 序号 -`。下表是 398 项中的子集，不重复计数。Chrome 列列出的 4 项企业专项均一次通过，已计入 88 项。

| 需求 | 单测与原始记录编号 | 界面操作与证据 |
|---|---|---|
| 预置、重启与保护用户数据 | 348、349、382 起 · [预置测试](../../../tests/starter-projects.test.ts) | [Chrome](../../../e2e/starters.spec.ts) · [内置宿主](../../../scripts/electron/starters.mjs) · [真实升级](install.txt) |
| 离线切图、源文件一致和重开 | 354–360 · [图片测试](../../../tests/starter-art.test.ts) | 在三个项目清单内检索 `pictures` 下的 `sha256`、`uses` 和 `alt` |
| 真实控件与按需注入 | 111–116 · [组件注册测试](../../../tests/demo-kit.test.ts) | [落地页首屏实例](screens/landing-playground.png) · [中台首屏实例](screens/admin-playground.png) |
| 修改实例与主组件后保留原 ID、数据绑定、显示条件、名称 | 210–215 · [6 项绑定回归](../../../tests/instance-bindings.test.ts) | [实现](../../../src/components/instances.ts)：同位置同标签继承，仅保留三类语义；主组件显式声明优先 |
| 手机双页教学、开关与下拉联动、返回回填 | 238–244 · [7 项移动控件测试](../../../tests/mobile-guide.test.ts) | [控件陈列（7 个）](screens/mobile-kit-a.png) → [预约提醒（6 个）](screens/mobile-kit-b.png) → [操作后](screens/mobile-kit-edited.png)；在 [宿主日志](starters.txt) 查找 `PASS library walkthrough mobile`，两页往返后进入发现页 |
| 业务页使用、继承、变体、主组件、撤销、跨页、离线往返和项目隔离 | 落地页 361–370，中台 371–380，跨项目 381 · [21 项测试](../../../tests/starter-libraries.test.ts) | 在 [Chrome JSON](chrome.json) 查找 `starter-libraries.spec.ts`：[两项实例编辑、两项下载后断网播放](../../../e2e/starter-libraries.spec.ts)；在 [宿主日志](starters.txt) 查找 `PASS Playground` |

## 0.2.0 性能实测（DS-49）

**内置版四档工程交互均达标；整机启动至工坊首页未达标。** 每档用新进程和隔离数据目录。首开从点击确认导入到画布与图层可见，重开从点击工程卡到首屏，不含文件解析和启动宿主。每档实测 20 次选中和属性编辑，无关画布重载均为 0；末张修改后保存、关闭重开三轮，含一次首页重载。300 张不全量挂载。点击画布数查看原始采样。

| 画布数 | 首开 / 重开 ms | 选中 / 属性 P95 ms | 平移 / 缩放 FPS | Electron 进程启动至工坊首页 s |
|---|---:|---:|---:|---:|
| [10](performance/electron-10.json) | 342.5 / 217.9 | 13.7 / 23.0 | 84.5 / 79.6 | 4.933 |
| [50](performance/electron-50.json) | 505.1 / 122.1 | 18.4 / 22.4 | 83.1 / 77.6 | 5.279 |
| [100](performance/electron-100.json) | 876.5 / 168.0 | 17.5 / 24.6 | 81.3 / 73.5 | 5.107 |
| [300](performance/electron-300.json) | 1930.0 / 184.3 | 27.0 / 33.3 | 83.6 / 68.2 | 4.939 |

- [采样脚本](../../../scripts/electron/performance.mjs)：`node --import tsx scripts/electron/performance.mjs 10 50 100 300`。首开 ≤3 s、重开 ≤2 s、选中 ≤50 ms、属性 ≤100 ms，平移和缩放在 10/50 张时 ≥60 FPS，在 100/300 张时 ≥45 FPS。最右列包含宿主启动与导航，四次都超过 3 s，也高于 [0.1.0 记录](../performance.md) 的 3.64–3.92 s；未单独测出各环节的耗时，不能归因于某个模块。
- Chrome 159 / Vite 开发态：`STUDIO_PORT=5348 npm run e2e`，3 workers。原始附件：[10](performance/browser-10.json)、[50](performance/browser-50.json)、[100](performance/browser-100.json)、[300](performance/browser-300.json)。10 张时选中 P95 为 55.2 ms，超过 50 ms；其他表内项目达标。浏览器计时从页面导航开始，不直接与内置版比较。功能用例通过不表示性能预算全部达标。

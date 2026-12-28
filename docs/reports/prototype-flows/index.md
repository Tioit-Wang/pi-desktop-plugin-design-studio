# 0.2.2 · 原型与预览联动

PI-Desktop 内置插件，Windows x64，隔离工程。以下为真实 Electron 插件视图截图；业务步骤截图仅截取预览设备区域，非合成图。

|示例|旧版误报 → 新版|跳转与浮层|原型对照|预览|
|---|---:|---:|---|---|
|手机软件|50 → 0|26|[旧](before/mobile-prototype.png) / [新](mobile-prototype.png)|[发现](mobile-preview.png) · [筛选](mobile-filter.png) · [预约](mobile-booking.png) · [票夹](mobile-tickets.png) · [规范](mobile-spec.png) · [令牌](mobile-tokens.png)|
|企业中台|64 → 0|67|[旧](before/admin-prototype.png) / [新](admin-prototype.png)|[总览](admin-preview.png) · [发货](admin-shipping.png) · [结果](admin-success.png) · [异常处理](admin-exception-success.png) · [返回详情](admin-exception-after-shipment.png)|
|企业落地页|31 → 0|26|[旧](before/landing-prototype.png) / [新](landing-prototype.png)|[首页](landing-preview.png) · [预约结果](landing-success.png) · [手机教学 A](landing-phone-kit-a.png) / [B](landing-phone-kit-b.png)|

旧版有 255 条交互，其中 145 条返回、关闭、重启、数据变更、滚动、状态切换被误当成跳转。只修复渲染后 110 条有效画布路径全部保留。再完善示例后共 292 条交互，119 条画布路径；24 个数字按钮逐一点击，均能展开并关闭，未检测到按钮相互重叠。跨板按工程查找，真断链仍提示。通用修复对旧工程生效，示例内容更新仅用于新初始化的工程，不覆盖已有文件。

- [旧版复现](before/result.json) / [新版流程](result.json) / [画板实测](boards.txt)：插件宽 1350 px，11 板逐条比对路径 ID 和按钮矩形，29 张画布逐张检查交互数量与断链提示。14 个流程交替使用播放流程和顶部预览，校验启动画布、默认设备、重启、切换流程并返回编辑器；比较预览前后工程文件树。返回定位所选流程入口，不把播放中的临时状态写回工程。
- [业务走查](journeys.txt)：手机收藏、筛选浮层 Esc 关闭重开、场次、1–6 张票价联动、订单回显、取消恢复、深色返回、规范与令牌往返、分段互斥；中台搜索、订单筛选、详情、抽屉 Esc、取消重置、空白运单拦截、仓库与承运商回写、异常发货后返回详情；官网品牌回顶、型号、预约校验、填写、回显、返回和 390 px 双页教学。三组组件教学均双向切页并返回业务页，另测 shadcn/ui 和 Ant Design 按钮覆盖、撤销重做、保存及预览跳转。包含首页深浅主题滚动条像素变化。覆盖全部流程入口与上述业务分支，不等同于穷举全部输入组合。
- [安装升级和回滚](upgrade.txt)：与 0.2.1 归档包互换，11 个外部工程文件不变。

复验：在插件根目录执行 `npm run build -- --builtin --upgrade-fixture`，再执行 `node scripts/electron/prototype-flows.mjs` 和 `node scripts/electron/starters.mjs`。单测 `node --import tsx --test tests/prototype-routes.test.ts`；浏览器 `npm run e2e -- e2e/prototype-bundle.spec.ts e2e/prototype.spec.ts e2e/board.spec.ts`。安装包与内置文件校验见[包清单](../package.json.txt)。

## 回归记录

类型检查通过，单测 427/427、Chrome E2E 90/90。Electron 另测总览、450 px 聊天分栏、独立演示同步及保存重开。[测试摘要与并行性能采样](checks.txt)：10 画布选中 P95 76.9 ms、缩放 50.1 fps，300 画布选中 P95 53.6 ms，未达到 50 ms / 60 fps（10 画布）和 50 ms（300 画布）的目标。功能回归通过不代表所有性能指标达标。

# 设计工坊 · Design Studio 0.2.4

[0.2.2 原型与预览联动验收](docs/reports/prototype-flows/index.md) · 仅跳转和打开浮层绘制画布连线，点击数字可逐条重连或删除。切换流程会定位启动画布；在预览里选择另一流程，返回后编辑器同步定位。

[0.2.1 总览与宿主分栏验收](docs/reports/overview/index.md) · [手机示例前后对照](docs/reports/overview/mobile-compare.png)

在本地会话中打开设计工坊，左侧栏自动收起，聊天区保留 450 px，工作面板占用剩余空间。可以拖动分隔条或重新展开侧栏；切至普通标签恢复原布局。新版示例布局适用于新建的示例数据，不覆盖已保存工程。

## 首次打开就能体验的三个项目

在工作面板里打开「设计工坊」，从「最近项目」直接进入示例。点顶部「预览」，在「预览流程」切换路线；点「返回设计」检查画板、图层、主组件、样式令牌和批注。三套演示都使用离线素材和虚构数据，不会发出预约、订票或物流请求。

| 项目 | 建议体验路线 |
|---|---|
| 企业落地页 | 从墨线机器人首页滚到应用场景，查看产品并切换机型；预约时先空提交，再填姓名、电话和时段，核对回执。切到手机流程看同一源码的响应式布局。 |
| 手机软件（手机参考） | 在城浪筛选活动、收藏夜游，进入详情选场次和人数，核对票价；查看票夹、退订、恢复，再试深色详情。 |
| 企业中台 | 在澜图搜索 `SO-24817`，查看待审核订单，打开发货表单，先留空运单号，再填入模拟运单；也可从异常订单或组件规范开始。 |

### 用示例学习组件库

在「预览流程」选组件实战路线，先在第一页对比控件，再到第二页操作，试试返回或跳到真实业务。企业落地页演示 shadcn/ui 和 Bootstrap，企业中台演示 Ant Design、Element Plus 和 Bootstrap，手机项目保留原创城浪界面，另有 Vant 和自研 iOS 的移动控件练习。

1. 回到「设计」，在落地页首页从图层选择「预约演示」，或在中台总览选择「处理待审核订单」。
2. 打开「资源 → 组件」。核对「浏览组件库」、底部的引用 ID 和实例参数。改「文字」或切到「次要」变体，先看 Playground，再点「应用覆盖」。只有当前实例应改变；点「插入实例」则新增一个。
3. 重新预览，点修改后的按钮，检查预约或订单页面是否仍能打开。需要整体复用时，先复制工程，再试「编辑主组件」和「生成组件画板」。

内置目录共 16 套、82 个控件。Bootstrap 5.3.9 使用带 MIT 声明的作用域官方 CSS 子集，交互使用原生 HTML 和原型引擎，不加载 Bootstrap JS。shadcn/ui、Ant Design、Element Plus、Vant 等是设计工坊的可编辑 HTML 适配，并非安装和执行对应的 React/Vue 框架。具体来源与分发范围见[许可矩阵](docs/licenses.md)。

示例是**可直接编辑并保存的本地项目**，不是模板封面。首次使用或从 0.1.0 升级时按项目 ID 补齐，不覆盖同名用户项目；已编辑、已归档或主动移除的示例不会在重启时重置。宿主中的示例存放在插件私有区，不在业务工程里创建目录。浏览器开发环境另存于当前站点的 IndexedDB。建议先复制再改；想临时隐藏请移入回收站，需要带走请导出工程 ZIP。清空插件或站点数据会同时清除相应的本地工程和初始化记录。

[0.2.0 示例验收与截图](docs/reports/demos/index.md) · [0.1.0 验收总表](docs/reports/acceptance.md) · [历史界面实录](docs/reports/screens.md) · [工作包](TODO.md) · [资源许可](docs/licenses.md)

## 安装与兼容

最低正式版预定为 PI-Desktop 0.26.0（尚未发布），清单声明 `>=0.26.0`。当前以具备下列接口的开发构建联调；0.26.0 发布后须用正式包复验并同步市场最低版本。参见[工程恢复](docs/project-recovery.md)、[原型数据](docs/prototype-data.md)和[性能复测](docs/performance.md)。

| 环境 | 用途及限制 |
|---|---|
| 配套开发宿主 | 使用包含 `1497c1b4e` 编辑器接口的 PI-Desktop 主线构建（本次联调基线 `e24af6967`）。已有同 ID 内置版时只启用一份；否则按下面的步骤加载 `dist/runtime`。从侧栏或命令“设计工坊：打开”进入。|
| 外部安装 | 用 PluginPack 从当前 `dist/runtime` 生成 `pi.design.studio-0.2.4.piplug`，在配套宿主的插件管理中核对来源和权限后安装。仓库中的 0.2.2 是历史包，不含当前修复。|
| 正式版 < 0.26.0 | 不支持完整工坊。开发构建可能显示相同版本号；必须核对实际能力。缺 `fs.projectRoot` 时只能使用本地工程，缺查询会话 ID 时不显示设计候选，缺提交事件不能授权 AI 编辑；独立窗口需要 `view.setPlacement`。参见[原生引用](docs/composer.md)。|
| Chrome 159，Vite 开发环境 | `npm run dev`，用于本地编辑、浏览器存储和静态导出。不能替代原生会话、宿主目录与 live 截图。|

`agent.expert`、`agent.tool.register`、`renderer.extension`、`fs.write` 需要明确授权；工程目录读写要求 `fs.read` 和 `fs.write` 同为 `userSelected`。不把外部目录永久授权给下次进程。拒绝授权时使用本地工程，或保留现有文件，重新选择目录。请先备份工程，尤其在升级或卸载前；卸载验证的是**外部工程**保留，不保证清除应用数据后仍能恢复插件私有存储。

## 实际操作

1. 打开工作面板，选择“新建工程”并输入名称，或从模板中心选择“山形器物”。外部项目在所选根的 `design-studio/工程名/` 中创建。重开时选择含 `project.json` 的工程目录。复制或迁移时保留全部相对路径，不只复制入口文件。
2. 画板平移、缩放和小地图只改变视野。双击进入画布，或从左侧图层选元素；在右侧修改文字、布局和样式。需要手机与平板共用源码时选择关联视口，探索独立方案时复制。源码模式中修改 HTML；出现错误先修正或还原到有效版本。按 Ctrl+S 并确认“已保存”。遇到冲突保留本地草稿，先比较磁盘内容，勿直接覆盖。
3. 从“资源”插入控件或提取主组件；组件来源与可编辑性见 [运行清单](dist/runtime/resources.json)。Bootstrap 使用官方 CSS 子集和原生 HTML 交互；其他框架风格适配不等于安装框架。未获分发许可的字体不要放入交付包。
4. 进入原型模式，选来源元素并连到目标画布，设置动作和流程。在预览中切换设备或打开独立演示；暂停同步可保留当前演示。导入脚本默认禁用，仅对可信内容单独授权预览。第三方设计格式通过结构化样本有限转换，确认损失摘要后再导入，并保留原文件。
5. 协作时先选择真实会话。在新任务中可选设计工坊专家；普通会话也可使用授权工具。通过原生 `@` 或选区引用指定修改、参考、约束和说明对象。插件只追加草稿，不自动发送。切换会话或版本后请重新引用。停止执行与撤销已提交的操作是两个动作。
6. 版本历史中创建命名或交付版本，比较后确认局部恢复。手动固定的导出基准只在当前工作台会话内有效。导出工程 ZIP 用于继续编辑，原型或只读查看器用于离线浏览；开发差异包基于固定版本，不改应用仓库。长图可能切片，非基础矢量 SVG 可能内嵌 PNG。移除列表条目不删除外部源目录。

「删除项目」确认后移入回收站，保留源文件，可从回收站恢复。「从列表移除」不会将项目送入回收站；只有本地副本时，先导出备份。在版本历史里，「清理离屏画布缓存」只卸载当前画板的离屏预热页面，回到视野时重建；「清理过期操作」另行处理过期历史。

导出图片时，「保留透明背景」使用无脚本离线渲染，保留原稿中的透明和半透明像素，不抹去作者指定的白色背景。关闭此选项，或导出 JPEG、PDF 时，单张图片可用宿主白底截图；超长图由浏览器分片。此选项不改变会话中实时截图的来源。

## 开发与复验

Node 22.19.0，使用锁文件 `npm ci` 安装。宿主工作树位于同级 `host-design-studio`，需先按宿主说明构建桌面与本地 host 二进制。以下在插件根目录执行：

```bash
npm run typecheck
npm run build -- --upgrade-fixture
DS_REQUIRE_RUNTIME=1 npm test
npm run e2e
# External snapshot in a disposable host profile; run from the plugin root.
node ../host-design-studio/scripts/dev-plugin.mjs "$PWD/dist/runtime"
# Bundled-only E2E below requires an isolated feat/design-studio-* host checkout:
npm run build -- --builtin --upgrade-fixture
node scripts/electron/prototype-flows.mjs
for s in overview wide-layout starters smoke external-undo projects manual presentation collaboration resources visual capture scrollbars; do node scripts/electron/$s.mjs || break; done
node --import tsx scripts/electron/performance.mjs 10 50 100 300
```

默认使用外部插件；不要将测试内置副本和同 ID 安装包混用。`--upgrade-fixture` 额外生成模拟旧版 `dist/previous`。在不含同 ID 内置副本的独立宿主中，用 PI-Desktop PluginCheck 校验、PluginPack 打包当前 `dist/runtime`，不要自行压缩。安装回归使用历史 0.2.2 包：

```bash
node scripts/electron/install.mjs dist/runtime/dist/*.piplug dist/releases/0.2.2/pi.design.studio-0.2.2.piplug
npm run tasks -- --detail
```

运行时权限、生命周期、结果和复测条件见验收报告。协作测试使用本地回环模型协议夹具，不接入个人配置或收费模型；不要把该测试视为真实模型设计质量评估。

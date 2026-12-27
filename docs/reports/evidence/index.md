# 设计工坊 · 逐项测试证据

这是已执行测试的归档，非本次重新运行。按 **DS 编号** 查下表。U 是 TAP 用例序号，B 是 [Chrome 用例表](../browser.md)的序号，E 直接链接到 Electron 标准输出。每项可能共用一组测试，编号映射来自[验收矩阵](../acceptance.md)，不是 54 份独立测试。— 表示该列未单列证据。

- **0.1.0 最终版**：[完整单测 TAP](unit.tap.txt) · [Chrome 补验日志](chrome-recheck.txt) · [Electron 补验命令与日志](../recheck.md) · [归档校验值](package-0.1.0.json)。运行包 SHA-256 `41abaa61c0a0c569fa6aa92cd04b468d18dc01fad8d5100a2a246cba62c216de`。
- **首轮**：[Playwright JSON](chrome-full.json) · [Electron](../electron.md) · [四档性能与未达标项](../performance.md)。Chrome 两份记录仅替换本机绝对路径；首轮 78 项不是最终包全量复测。下表 E 以「终」标注最终包复跑脚本，其余为首轮。
- **直接看效果**：[滚动条对比](../screens/scroll-compare.png) · [拖动与聚焦像素](../scrollbars.json) · [编辑与撤销像素](../visual.json) · [界面原图](../screens.md)。[宿主全仓非通过项](../host.md)另列。

| 任务 | U 单测 | B 浏览器 | E 宿主 | 观察结果或边界 |
|---|---|---|---|---|
| DS-01 | [U170–172](unit.tap.txt) | — | [smoke](smoke.txt)、[install·终](install.txt) | 双入口可开，禁用撤销命令，再启用无重复 |
| DS-02 | [U175–178](unit.tap.txt) | — | [presentation](presentation.txt) | 停靠移出保留草稿选区，关闭演示不关闭编辑器 |
| DS-03 | [U179–181,205,208](unit.tap.txt) | — | [projects·终](projects.txt) | 双根隔离，替换授权目录后旧根不可读写 |
| DS-04 | [U86–90,218](unit.tap.txt) | — | [collaboration](collaboration.txt) | 保留原生草稿、附件与多引用；过期拒绝且不自动发送 |
| DS-05 | [U76–78,253–255](unit.tap.txt) | — | [capture·终](capture.txt) | 560px 滚动、1.25 倍及长图逐像素；越界和隐藏拒捕 |
| DS-06 | [U91,182–185,203–207](unit.tap.txt) | [B35](../browser.md) | [projects·终](projects.txt) | 迁移、相对资源、离线 HTML；坏单页不覆盖正常稿 |
| DS-07 | [U92–97,150](unit.tap.txt) | [B15,46,56](../browser.md) | [projects·终](projects.txt)、[external-undo](external-undo.txt) | 连续拖动按意图撤销，异字段合并，同字段拒绝 |
| DS-08 | [U150–154,186–193,208–209](unit.tap.txt) | — | [projects·终](projects.txt)、[external-undo](external-undo.txt) | 中断恢复可重入，五轮外改撤销逐字节还原，回执不冒充外改 |
| DS-09 | [U95–96,159–162,194–200](unit.tap.txt) | [B31–32](../browser.md) | [projects·终](projects.txt) | 命名比较，仅恢复目标页且可撤销；无关页不变 |
| DS-10 | [U163,201–202,210,282–283](unit.tap.txt) | [B32–33,57](../browser.md) | [projects·终](projects.txt) | 取消及确认软删除、刷新恢复与移除分离，离屏释放保留当前文档、版本与素材 |
| DS-11 | [U273–274](unit.tap.txt) | [B48](../browser.md) | [projects·终](projects.txt) | 跨项目复制，重启视口与源码光标隔离，不改交付文件 |
| DS-12 | [U39–50,63,67–68](unit.tap.txt) | [B4,54–56](../browser.md) | — | 辅助对象与分区折叠、平移、取消，邻居不被吞并 |
| DS-13 | [U66,69,117–118,274](unit.tap.txt) | [B5,49,65](../browser.md) | [manual·终](manual.txt) | 关联视口双向同步，独立方案与解绑后修改隔离 |
| DS-14 | [U48–50,68,70–71](unit.tap.txt) | [B4,6–8,56–57](../browser.md) | — | 框选、测距、小地图、快速横滚回退，清理离屏缓存后返回原视野 |
| DS-15 | [U51–62,72–73](unit.tap.txt) | [B10,57–60,70](../browser.md) | [performance](../performance.md) | 离屏保活和卸载、依赖精准失效，300 张不全驻留 |
| DS-16 | [U98–102](unit.tap.txt) | [B16,19](../browser.md) | — | 源区间、重命名换父与动态静态副本，坏稿不覆盖 |
| DS-17 | [U103–111,155–158](unit.tap.txt) | [B17–18,24](../browser.md) | — | 五个按钮局部与共享范围；无根片段无祖先循环 |
| DS-18 | [U243–244,262–265](unit.tap.txt) | [B43,66](../browser.md) | [manual·终](manual.txt) | 禁用、拒绝、一次授权及重置；父页与宿主不可访问 |
| DS-19 | [U245–248,266,268](unit.tap.txt) | [B44–45,47](../browser.md) | — | 嵌套点选、滚动测量，溢出/坏图/对比度定位且忽略隐藏层 |
| DS-20 | [U164–167](unit.tap.txt) | [B33–34](../browser.md) | [projects·终](projects.txt) | 空白新建、搜索复制重开，空名拒绝与取消 |
| DS-21 | [U112,167,269–272](unit.tap.txt) | [B34,50,61–65,71–78](../browser.md) | [manual·终](manual.txt)、[presentation](presentation.txt)、[scrollbars·终](scrollbars.txt)、[visual](visual.txt) | 宽窄抽屉、主题不染画稿、拖动及聚焦显现、短内容无空槽 |
| DS-22 | [U113–116,132–134,249](unit.tap.txt) | [B20–21,44–45](../browser.md) | [manual·终](manual.txt) | 图层编组、换父、Esc 退出、锁定拒改 |
| DS-23 | [U135–136,250–252](unit.tap.txt) | [B22,44–46,52–53,65](../browser.md) | [manual·终](manual.txt) | 手工布局与原位改字，Flex 排序可撤销、不写绝对坐标 |
| DS-24 | [U120,137–140](unit.tap.txt) | [B23–24,65](../browser.md) | [manual·终](manual.txt) | 混合圆角、渐变、阴影、共享范围，非法值回退 |
| DS-25 | [U121,141–142](unit.tap.txt) | [B25,52,65](../browser.md) | [manual·终](manual.txt) | 源码定位与互改，坏稿不覆盖可用预览或外部新版本 |
| DS-26 | [U275](unit.tap.txt) | [B51,65](../browser.md) | [manual·终](manual.txt) | 快捷键、专注、命令搜索，聊天与源码焦点保护 |
| DS-27 | [U17–18,171](unit.tap.txt) | — | [collaboration](collaboration.txt) | 原生专家、Skill 与 UI 子任务，普通会话及角色拒权 |
| DS-28 | [U19–21,28](unit.tap.txt) | — | [collaboration](collaboration.txt) | 批建两页、局部编辑、改版副本；不改原稿不建库 |
| DS-29 | [U8–10,15–16,22–23,27,29,218](unit.tap.txt) | — | [collaboration](collaboration.txt)、[resources·终](resources.txt) | 修改/说明/参考/约束限域，旧引用与只读写入拒绝 |
| DS-30 | [U24,74,267](unit.tap.txt) | — | [collaboration](collaboration.txt) | 双光标位置、静默、跟随与中断，自由模式不移镜头 |
| DS-31 | [U1–7,11–14,24–26,93–97](unit.tap.txt) | — | [collaboration](collaboration.txt) | 版本冲突、Stop、重试与整轮撤销，用户编辑仍在 |
| DS-32 | [U79–80,85](unit.tap.txt) | [B11](../browser.md) | [resources·终](resources.txt) | 跨项目库与依赖、优先级，禁用后已用实例仍在 |
| DS-33 | [U81–82,85](unit.tap.txt) | [B12](../browser.md) | — | 双实例覆盖保留、禁用，单实例解除关联 |
| DS-34 | [U18,83](unit.tap.txt) | [B13](../browser.md) | [resources·终](resources.txt) | 绑定与固定色分离、循环拒绝、专家读最新规范 |
| DS-35 | [U84,168–169](unit.tap.txt) | [B14](../browser.md) | [resources·终](resources.txt) | 官方离线 CSS 与 HTML 适配分开，独立导出交互与隔离 |
| DS-36 | [U223–231,238–239,242](unit.tap.txt) | [B40](../browser.md) | [resources·终](resources.txt) | 移动模板修改、导入导出、原件不变及坏包拒绝 |
| DS-37 | [U240](unit.tap.txt) | [B41](../browser.md) | — | Android 风格实际预览，iPadOS 预览重置不覆盖已应用值 |
| DS-38 | [U30–32,232–237](unit.tap.txt) | [B1–2](../browser.md) | [resources·终](resources.txt) | 批量去重、替换重开，引用保护和未授权字体排除 |
| DS-39 | [U33–34,237](unit.tap.txt) | [B3](../browser.md) | — | 像素取色、蒙版与裁剪副本、撤销恢复及参考说明 |
| DS-40 | [U168–169,241–242](unit.tap.txt) | [B42](../browser.md) | [resources·终](resources.txt) | 核对 41 条面板资源，升级预览及版本/许可/路径拒绝 |
| DS-41 | [U64–65,75,122–125,211](unit.tap.txt) | [B9,36](../browser.md) | — | 拖线重连和删除，非触发源不跳转，返回栈边界 |
| DS-42 | [U126–128,212–213](unit.tap.txt) | [B37](../browser.md) | [presentation](presentation.txt) | 购物车、输入、条件与初始空状态，重启清空运行数据 |
| DS-43 | [U129–131,214–216](unit.tap.txt) | [B38](../browser.md) | — | 跨页浮层、外部关闭、匹配失败回退，授权脚本不重复触发 |
| DS-44 | [U154,175–178,217](unit.tap.txt) | [B39](../browser.md) | [presentation](presentation.txt) | 独立设备与流程，暂停后不跟改，恢复同步及关闭 |
| DS-45 | [U143–145,258–260](unit.tap.txt) | [B26–27](../browser.md) | [resources·终](resources.txt) | 多页目录、资源及导航，三类设计样本提示转换损失，原件不变 |
| DS-46 | [U76–78,146,173–174,256–257,280–281](unit.tap.txt) | [B28](../browser.md) | [resources·终](resources.txt)、[capture·终](capture.txt) | 单张及切片透明度、半透明裁剪、白底长图、双页 PDF；不可见及超限目标拒绝 |
| DS-47 | [U147–148,261](unit.tap.txt) | [B29](../browser.md) | [resources·终](resources.txt) | 离线原型、查看器缩放与切板、回导播放，篡改 ZIP 拒绝 |
| DS-48 | [U9,149,162–163](unit.tap.txt) | [B30–31](../browser.md) | [resources·终](resources.txt) | 普通会话固定 V1，V2 增量含间接依赖，不写应用源码 |
| DS-49 | [U35–38,72–73](unit.tap.txt) | [B67–70](../browser.md) | [performance](../performance.md) | 四档记录、末张编辑与开关回收；超预算逐项披露见上 |
| DS-50 | [U179–181,190–193,205–209,262–265](unit.tap.txt) | [B43,66](../browser.md) | [projects·终](projects.txt)、[manual·终](manual.txt) | 撤权重启、越界拒绝、中断恢复，导入原件完好 |
| DS-51 | [U135–142,275–276](unit.tap.txt) | [B52–53,65](../browser.md) | [smoke](smoke.txt)、[manual·终](manual.txt) | 无 AI 双画板、登录页、布局和源码往返，跨窗重开及焦点隔离 |
| DS-52 | [U1–16,24–26,218](unit.tap.txt) | — | [collaboration](collaboration.txt) | 原生专家与普通会话交叉、用户编辑保留、重放拒绝与撤销 |
| DS-53 | [U84,168–169,238–242](unit.tap.txt) | [B14,29,40–42](../browser.md) | [resources·终](resources.txt) | 断网模板播放、清单、查看器及差异包；不兼容拒绝 |
| DS-54 | [U168–172,203–204,277–279](unit.tap.txt) | — | [install·终](install.txt) | 安装、升级、模拟回滚、启停、卸载；外部文件不变，宿主全量差异单列 |

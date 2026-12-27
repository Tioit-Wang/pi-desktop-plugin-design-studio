# 离线资源、第三方许可与发布检查

原 `jspdf@4.2.1` 内嵌代码授权不明的阻断项已通过移除依赖解决，并非认定原代码可分发。`src/exchange/capture.ts` 将白底 Canvas 快照交给原创的 `src/exchange/pdf.ts`，使用已有的 `fflate`（MIT）无损压缩 RGB 数据，按画布和切片生成位图 PDF。许可检查拒绝重新引入 jsPDF；发布时须从干净的运行目录组装，确认没有旧版分块残留。

## 构建与验收

在已有完整锁定依赖的环境中，构建脚本清空并组装运行目录后、生成包文件索引和 PluginCheck 之前执行：

```js
import { writeLicenses } from './licenses.mjs'
const { releaseBlockers } = await writeLicenses(runtimeDir)
// 发布任务在 PluginPack 前强制检查。普通本地构建可保留两份报告用于审查。
if (releaseBlockers.length) throw new Error(releaseBlockers.join('\n'))
```

脚本不联网，不安装依赖，只写 `runtimeDir/NOTICE.txt` 与 `runtimeDir/resources.json`；使用开发环境已有的 tsx 和 TypeScript 读取可信仓库目录，不加载用户扩展。错误或缺失的依赖声明、未审核许可、GPL 系列、许可文本缺失、资源引用不一致会抛错。已知的包内授权疑点允许产生审查报告，同时写入 `releaseBlockers`、NOTICE 首部和构建警告；生成成功不表示许可放行。`npx tsx --test tests/licenses.test.ts` 在临时目录复核确定性、完整文本和实际目录。安装包仍需断网核对两份文件、专家文本和导出物，验证实际运行及其保留的声明。

## 矩阵读法

`resources.json` 的 `resources` 按 `id` 标识。`file` 是仓库溯源位置，不要求把源码打进插件。每项列来源、版本、授权、离线与编辑能力；组件和图标继承所属库信息，组件另外记录定义版本、参数、变体及模式。`dependency` 关联 `dependencies[].id` 和 NOTICE 标题。当前目录如下，以每次构建生成的明细为准：

| 资源 | 运行方式与编辑范围 | 分发条件 |
| --- | --- | --- |
| Native | `browser-html`，浏览器表单与 HTML 卡片 | 不含操作系统 SDK |
| Bootstrap 5.3.9 | `official-css-subset`，按钮、输入、开关、选择、滑块使用官方 CSS 片段；作用域和根选择器已改写 | 保留内联样式和 MIT；要求 `@scope`，不含官方 JS 插件 |
| shadcn/ui、Ant Design、Element Plus、Material/MUI、Fluent、Arco、Naive、Framework7、Ionic、Vant、Ant Design Mobile、Konsta、自研 iOS 与 macOS | `html-adaptation`，原创 HTML/CSS 和参数；桌面卡片、移动列表，部分含分段或工具栏 | 名称仅说明设计方向；无对应官方组件运行时、UIKit 或 AppKit |
| 项目、页面、布局 | 山形器物、灵感档案、知页、远行手帐、能源监测台、晨间习惯、独立杂志、三列任务看板；实例化副本可编辑 | 原创资源版本和使用范围沿用面板 `inventory`，不是第三方框架版本 |
| AI 指引 | 移动端路径评审、跨设备重排、AI 产品状态设计 | 可离线阅读、编辑文本，不含推理服务 |
| 平台与风格 | 移动端、iOS、iPadOS、macOS、Android、Windows、Web；陶土手记、雾面玻璃、夜航仪表、独立刊物、鸢尾协作、松林清晨 | 原创 Web 样板和变量；字体为 CSS 名称，使用本地字体或回退，不分发字体文件 |
| Lucide React 0.562.0 | 素材选择器所列中英别名和 SVG；插入调整可访问性属性 | 保留 Lucide ISC 及 Feather MIT 全文，不以包元数据 ISC 代替双份声明 |
| 设计工坊 v1 | 专家提示及 ds-layout、ds-flow、ds-components、ds-system、ds-review 五个技能按角色引用 | 随插件提供只读文本；模型执行由宿主管理，非离线推理承诺 |

`origin: builtin` 只指内置内容。`extensions: []` 表示构建没有收录用户扩展；导入通过结构检查、填写许可证或本机能显示字体，都不等于获得二次分发权。不得把未核权的用户模板、字体、图片、参考源码或第三方技能加入包。原创条目沿用项目内使用声明，不推导独立开源授权。

## 依赖范围与例外

以 `package-lock.json` 非纯开发节点为保守范围，逐路径核对本机包版本、依赖关系、许可和原文，包括可选依赖、peer、类型和嵌套副本（例如 zustand 4 与 5）。这是生产闭包，不是每个文件都进入 bundle 的断言。`integrity` 是锁文件记录，并非重新计算安装树校验和。开发工具自身不作为运行包分发；若构建器额外注入代码或复制其他资源，发布前须对照产物补审。

NOTICE 保留包根许可证及声明文件。Lucide React 的 ISC 与 Feather MIT 声明均须保留。原 PDF 依赖链中的 DOMPurify、rgbcolor、pako 已不在锁文件中，不再沿用其许可特例。复用或导出第三方部分时仍须在交付物保留适用版权和授权，安装目录中的 NOTICE 不能替代脱离插件后的声明。新增、升级或修改资源时，逐文件核对来源、改动及再分发条件，不能仅凭 SPDX 字符串认定安全。

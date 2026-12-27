# 画板局部回归：DS-12 / DS-15

**结果：28 项单测、7 项真实 Chrome E2E 全部通过，两个新增测试文件的严格类型检查通过。** 仅运行下列局部命令；不代表全量验收。

| 实测时间（本机 UTC+08:00，2026-12-27） | 范围 | 最终结果 |
| --- | --- | --- |
| 19:21:57 | `tests/board-boundaries.test.ts` | 28 通过，0 失败，0 跳过，Node 报告 434.9005 ms |
| 19:23:11–19:23:27 | `e2e/system/board-stress.spec.ts` | 7 通过，0 失败，Playwright 报告 15.0 s |
| 19:23:27–19:23:28 | 以上两个文件及其依赖的 TypeScript 检查 | 退出码 0，无诊断 |

环境：Node.js 22.19.0、Playwright 1.66.1、Chrome 通道、1600 × 1000、zh-CN、Vite 5367、单 worker。命令在 `pi-desktop-plugin-design-studio/` 执行：

```bash
node --import tsx --test --test-reporter=spec tests/board-boundaries.test.ts
STUDIO_PORT=5367 node node_modules/@playwright/test/cli.js test e2e/system/board-stress.spec.ts --reporter=line --output="$PI_SCRATCH_DIR/board-stress" --workers=1
node node_modules/typescript/bin/tsc --noEmit --target ES2022 --lib ES2023,DOM,DOM.Iterable --module ESNext --moduleResolution bundler --jsx react-jsx --strict --allowImportingTsExtensions --skipLibCheck --resolveJsonModule --types node,vite/client tests/board-boundaries.test.ts e2e/system/board-stress.spec.ts
```

## 浏览器证据

从 `/?sample=1` 打开示例，经工具栏、真实拖拽、滚轮、键盘、文件选择器、源码编辑器和设计系统执行操作。没有写入应用内部状态、存储或模拟 DOM 事件。失效计数来自 Playwright 的 `framenavigated` 事件，同时检查旧 frame 未被替换以及渲染内容。

| 用例 | 实测断言 |
| --- | --- |
| DS-12 六类辅助对象 | 画板文字、色板、便签、反向箭头、参考图、批注同时存在；色板第三格截图中心 RGBA 为 `(104,151,122,255)`，便签保留换行，参考图删除撤销后重新解码。 |
| DS-12 混合分区 | 折叠只隐藏一张画布和一张便签；平移、撤销、重做后两者均移动 `(31,37)` 屏幕像素，邻近画布与批注位置不变；解散可撤销。 |
| DS-12 缩放和历史 | 反向绘制、Esc 取消编辑、拖动尺寸手柄、二次缩小与 10/1 世界单位微调；连续撤销还原几何且倍率不回退。 |
| DS-15 离屏保活 | 水平滚轮移出 3200 px 后近期长页 Warm、当前页 Active，第三页卸载；返回后驻留数从 2 恢复至 3，长页原 DOM 节点和滚动量保留。 |
| DS-15 共享源 | 改字及撤销各只触发原稿与关联视口各一次导航；解绑后再次改字只触发原稿一次导航，独立详情页标题节点保持连接。 |
| DS-15 变量依赖 | 松绿和朱红分别只重载引用 `--button-bg` 的首页，颜色与预设匹配；新增并保存无关变量、重开抽屉回读后两个画布均零导航。 |
| DS-15 低倍率预览 | Ctrl + 滚轮使未激活画布变为无 iframe 的占位预览；点击后实际加载，返回上一视野后原稿恢复 Live 并可双击进入。 |

初次调试时，缩放后的关联源标题未被直接双击命中。测试改为依据 iframe 实际边界与内部标题中心换算屏幕坐标，再发送真实鼠标双击；未改动产品。随后独立运行 7/7 通过，补充像素与导航断言后再次 7/7 通过。

## 单测边界

- 12 项几何与分区：边缘接触、重叠命中、显式归组、跟随锚点、移出分区、锁定、局部和全局排列、负间距、吸附优先级、负坐标网格和极限滚轮缩放。
- 8 项调度与依赖：48/68 px 滞回、360 px 离屏边界、Warm 和 Live 预算、已有驻留优势、折叠过滤、变量回退及共享依赖分叉。
- 8 项跨画布行为：多级同步、解绑、冲突回滚、锁定传播、删除清理、重连、反向曲线端点与跨画板采用方案。

![真实浏览器截图：两张移动画布与六类辅助对象](screens/board.png)

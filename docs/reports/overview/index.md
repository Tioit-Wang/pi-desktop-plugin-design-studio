# 设计工坊 0.2.1 · 总览与分栏验收

## 查看效果

[手机总览前后对照，左旧右新](mobile-compare.png) · [手机原图](mobile.png) · [落地页](landing.png) · [企业中台](admin.png) · [首页与业务操作](starters/)

[分栏对照](host-composite.png) 由同一窗口的[宿主层](host.png)和[插件层](mobile.png)按实测偏移 (450,46) 合成，未调整比例。Electron 的 WebContentsView 单独绘制，不包含在主页面截图内。

## 复验

在 Windows 上使用 Electron 43.6.0、全新隔离数据目录与宿主内置插件。运行 `node scripts/electron/overview.mjs`、`node scripts/electron/wide-layout.mjs`、`node scripts/electron/starters.mjs`。不重置用户已有示例。

- 1800 × 1020 宿主，聊天保留 450 px，工作区 1350 × 974。三个项目首开缩放与适应全部相同，6 + 3 + 3 张画布均有实际可编辑内容。[边界数据](bounds.json) 对比画布、标题、分区标签和非箭头标注，未发现重叠或文字纵向溢出。缩小后的官网预览通过真实鼠标进入组件教学。
- 1160 px 宿主：聊天 450 px、工作面板 710 px；键盘微调、切普通标签恢复 360 px、手动展开侧栏均通过。不是隐藏聊天的全屏模式。
- [401 项插件单测](tests/021-unit.txt)、[88 项 Chrome 测试](tests/021-chrome.txt)、[宿主专项 45 项](tests/021-host-focus.txt)、[Electron 各项日志](tests/)、[包与内置树校验](package.json.txt)。示例走查包含内置组件、跳转、验证、保存、重启和明暗滚动条像素检查。协作测试使用本地模型协议夹具。
- 宿主 shared 1612 项、SDK 452 项通过；Rust `plugins::` 串行 141 通过、1 忽略。完整桌面测试并非全绿：6484 通过、63 失败、9 取消、13 跳过。对照未修改的 c2590a253，文件作用域、JSON 设置与 WebSocket 三组亦有同样的 2 失败、6 取消；其他失败未全部归因。
- Chrome 并发测试中 10 画布选中 P95 为 55.5 ms、缩放 56.7 fps，未达 50 ms / 60 fps；其余三档达到脚本目标。未重新评估整机启动耗时，参见 [0.2.0 记录](../demos/index.md)。
- [安装与回滚](tests/021-install.txt)：归档 0.2.0 → 0.2.1 → 0.2.0 → 0.2.1，侧栏直达、命令、禁用启用、卸载验收通过。同名本地工程哈希一致，11 个外部工程文件不变。

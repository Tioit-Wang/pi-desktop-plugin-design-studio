# Chrome 滚轮初测

在 `pi-desktop-plugin-design-studio` 下运行（Playwright `channel: chrome`）：

```sh
STUDIO_PORT=5394 node node_modules/@playwright/test/cli.js test e2e/system/scrollbars.spec.ts --workers=1 --reporter=line --output="$PI_SCRATCH_DIR/scroll-browser"
```

首轮 **6 通过、2 失败（30.0 秒）**。360×650 四项通过。1400×760 模板中心和默认折叠的组件抽屉均因 `scrollHeight - clientHeight` 为 0、未满足测试预设的正滚动范围而超时；未执行到这两项的底部点击。截图、错误上下文和 trace 保留在上述输出目录。零范围本身不足以判定内容被截断。

仅调整测试：宽屏模板中心若一屏放得下，要求末卡滚动前已在视口、未强制显示纵向滚动条，仍执行双向滚轮和末卡点击。组件抽屉在两种尺寸均通过界面展开“管理库”构造长内容，仍严格要求正滚动范围。复测只将输出目录改为 `$PI_SCRATCH_DIR/scroll-browser-recheck`，**8 通过（12.4 秒）**。

| 场景 | 360×650 | 1400×760 |
| --- | --- | --- |
| 首页模板中心 | 往返滚动，末卡打开新建对话框 | 一屏放下，末卡可见且可点击；未验证正滚动距离 |
| 组件抽屉展开管理库 | 往返滚动，末段可见，插入后撤销可用 | 同左 |
| 空组件库 | 无纵向滚动范围、无强制滚动条 | 同左 |
| 插入标题后的长属性 | 往返滚动，末项展开后出现类名字段 | 同左 |

面板滚轮前后画板缩放百分比未变，所检查的根节点未检测到横向溢出。通过鼠标滚轮和坐标点击验证末项，不写滚动位置或应用状态。此记录仅为 Chrome 初测，不涉及产品或宿主改动，不替代最终验收。

# Chrome 横向滚动验收

2026-12-27 20:40:17–20:40:29（执行机时间，UTC+08:00），Windows，Design Studio 0.1.0，Node.js 22.19.0，npm 10.9.2，Playwright 1.66.1，Google Chrome 159.0.8154.113（`channel: 'chrome'`，无头）。**4 项全部通过**，Playwright 耗时 10.2 秒，单 worker，无重试。

在 `pi-desktop-plugin-design-studio` 目录下运行：

```bash
STUDIO_PORT=15483 npm run e2e -- e2e/system/horizontal-scroll.spec.ts --workers=1 --reporter=line --output="$PI_SCRATCH_DIR/horizontal-chrome-final"
```

| 视口 | 区域 | 可视宽 / 内容宽（CSS px） | 每次横滚后的 scrollLeft | 实际点击结果 |
| --- | --- | ---: | --- | --- |
| 360×650 | 浮动工具栏 | 334 / 403 | 69 → 0 → 69 | 末项「添加元素」打开菜单，标题选项进入视口 |
| 360×650 | 工程标签 | 310 / 508 | 0 → 198 | 切到首页设计方案，再切回末项确认设计方案 |
| 1400×650 | 浮动工具栏 | 403 / 403 | 0 → 0 → 0 | 无需滚动即可打开同一菜单 |
| 1400×650 | 工程标签 | 1048 / 1048 | 0 → 0 | 四项均放得下，首末项可切换 |

通过首页 UI 逐个新建工程。两处窄屏均采用局部横滚，未折叠。用 `page.mouse.wheel(deltaX, 0)` 驱动并检查滚动端点，未注入状态或写入滚动位置。窄屏末项在左端未完整露出，滚至右端后至少 98% 可见；检查中心点命中，再用鼠标坐标点击，避免定位器自动滚动。切换工程后检查 `aria-current`。每次滚动前后画板缩放读数和画布位置、尺寸一致；`html`、`body`、`#root`、`.ws-root` 的横向溢出量均为 0。

本次范围内未确认产品缺陷。初跑（输出到 `$PI_SCRATCH_DIR/horizontal-chrome`）窄屏 2 项通过，宽屏 2 项失败：对无滚动空间的栏发送 −500 px 大幅横滚后，Chrome trace 显示主页面退到 `about:blank`，符合浏览器历史导航表现。最终用滚动范围加 32 px 作为输入幅度，保留双向滚动、端点及点击断言；不覆盖大幅越界手势的历史导航行为。

未运行 Electron，未修改产品。`test-results/browser-report.json` 运行前后 SHA-256 均为 `2f1f61a665d3ecb43db77630b4d20852f66e71f5665468e8265d0ebe08b28ce0`。

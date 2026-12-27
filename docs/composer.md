# DS-04：原生 @ 设计引用

**当前宿主缺少触发查询的会话 ID。** 原生候选和标记能力已齐全，但在补齐会话上下文前，设计分组返回空列表，不能用最近一次打开的会话代替。原生文件、子代理等候选照常工作。

## 最小宿主补丁（未在此插件中修改）

1. `packages/plugin-sdk/src/renderer-composer.ts:63–66` 的 `PluginTriggerQuery` 增加 `readonly sessionId?: string`。现有 `PluginDraftSnapshot` 仅有文本、标记和代次，读草稿也拿不到 ID。
2. 在 `apps/desktop/src/features/chat/composer/hooks/useComposerCompletions.ts:151` 将 `askPluginTrigger` 第一个参数 `entry.items` 换成 `(input, signal) => entry.items({ ...input, sessionId: referenceSessionId || undefined }, signal)`。该闭包绑定发起查询的会话；`hooks/useComposerDraft.ts:153` 中它来自 `activeSessionId`，请求键已有会话维度。不能只扩充 `match`：`plugins/plugin-triggers.ts:131` 会重新构造 `{ trigger, query }` 丢掉其它字段。

这不改变 `design.items` 契约。宿主回归应覆盖两个会话输入相同查询、切换时旧响应迟到、无会话以及 IME 组合输入。无需引入新对话框、草稿写权限或发送接口。

## 主控接入

- esbuild 将 `plugin/composer.ts` 以 `bundle: true, platform: 'browser', format: 'esm'` 输出到插件包根目录 `composer.mjs`。沿用 `onStartup` 和 `renderer.extension`；清单 `renderer: "composer.mjs"`，`rendererActions` 含 `"plugin.call"`，`rendererCallMethods` 含 `"design.items"`。本功能不需要 `composer.readDraft`、`composer.replaceDraft`、`composer.suggest`，也不需要额外静态候选声明。
- `onLoad(pi)` 注册 `composerTrigger`，符号 `@`，对应示例 `examples/plugins/ui-slots-lab/renderer/index.mjs:48`。宿主归一化全角 `＠`。每个符号只能由一个插件注册；如已有其他插件占用，设计分组不抢占。原生候选不占用插件名额。
- `items` 接收不带符号的查询，短暂等待以合并被宿主取消的输入，然后调用 `pi.dispatch('plugin.call', { method: 'design.items', args: { sessionId, query } })`。主进程实现 `onRendererCall(method, args)`，校验会话，只搜索已打开项目内的设计对象，空查询也不能列出未打开的项目；无匹配或无打开项目返回 `{ items: [] }`。返回行 `{ id, label, description, send }` 均为字符串。响应没有项目状态，过滤必须在主进程完成。
- `send` 已含一次性 token，按原文传递，不从 `id` 拼接，不缓存。主进程应在使用时核验会话、对象仍可访问及 token 未消费，并回收未选中的过期 token。项目关闭不会主动刷新已显示的原生列表，需在下一次查询重新过滤。
- 宿主对 `plugin.call` 限制每秒 10 次、参数和响应合计 64 KiB；触发器总预算 2 秒（含等待的 110 ms）。最多 50 行，单行 `label` 最多 64 个字符、`description` 最多 256 个字符，`send` 最多 32 KiB UTF-8。不要截断 token。宿主的 `sanitizeTriggerItems` 负责最终校验。

## 选中与验收

`useComposerCompletions.ts:158–173,205–212` 把设计分组排在原生候选之后，选择时由 `placePluginMark` 仅替换触发词范围。`description` 映射到候选的 `detail`，标记显示 `label`；用户自行发送时才展开 `send`。插件不读写整份草稿、不调用模型。

局部测试：`node --import tsx --test tests/composer.test.ts`。宿主补齐后手测：在含文件标记及前后文的草稿中输入 `@名称`，确认原生候选仍可选；选择设计对象后检查前后文、原标记及未发送状态；再关闭项目，重新查询应不再出现其对象。

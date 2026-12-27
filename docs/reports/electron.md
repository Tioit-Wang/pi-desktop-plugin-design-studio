# Design Studio 0.1.0 · Electron 运行记录

以下保留首轮原始日志。**最终安装包** `41abaa61…` 的安装、手工、滚动、工程、资源和截图复验见 [最终包记录](recheck.md)，不要使用首轮安装日志的校验值。

主控 · Windows x64 10.0.26300 · Node 22.19.0 · Playwright 1.66.1 · PI-Desktop 0.25.2-beta.6 · Electron 43.6.0 / Chromium 150.0.7871.250。UTC，记录来自独立进程标准输出及退出码。前十套脚本使用隔离配置、临时工程及宿主内置目录，启动时核对 builtin 和窗口挂载；resources 连续两轮均保留。另用未内置该插件的隔离配置验证 installed 来源。模型仅限 loopback 协议夹具；系统文件选择器只自动回答路径。

[工程与恢复](projects.md) · [手工与演示](manual.md) · [协作](collaboration.md) · [资源](resources.md) · [截图授权](capture.md) · [视觉与滚动](screens.md) · [性能](performance.md)

## smoke

`node scripts/electron/smoke.mjs`

```text
2026-12-27T12:33:41Z
PASS DS-01/20/51: bundled Studio, create, edit, undo, save and reopen
2026-12-27T12:34:07Z
exit=0
```

## external-undo

`node scripts/electron/external-undo.mjs`

```text
2026-12-27T12:34:07Z
PASS DS-07/08: 5 uncheckpointed external edits, undo/redo and exact original disk HTML after 35 commits
2026-12-27T12:34:32Z
exit=0
```

## projects

`node scripts/electron/projects.mjs`

```text
2026-12-27T12:34:32Z
Isolated runtime: { electron: '43.6.0', chrome: '150.0.7871.250' }
PASS DS-20/10: blank creation, validation, rename, copy, search, archive, restore and non-destructive removal
PASS DS-06/09/10: migration, offline HTML, named comparisons, single-page restore/undo, protected assets, damaged page isolation
PASS DS-07/08: drag undo/redo, concurrent element merge, source draft and same-field conflict
PASS DS-11: independent tabs, clipboard copy, zoom, source cursors and unchanged delivery files across restart
PASS DS-03/50: directory isolation, invalidated grant, fresh authorization and untrusted import with intact originals
PASS DS-08/50: interrupted writer, authorized recovery, idempotent reopen, two further saves and full reload
2026-12-27T12:35:31Z
exit=0
```

## manual

`node scripts/electron/manual.mjs`

```text
2026-12-27T12:35:31Z
PASS DS-13/22/24/25: linked responsive frames, atomic mixed edit, lock inheritance, source selection
PASS DS-21/26/51: blank login, layers, source, keyboard, native chat focus, resize, dock and disk reopen
PASS DS-18: imported script disabled, denied, explicitly allowed in isolated preview, then reset
2026-12-27T12:35:49Z
exit=0
```

## presentation

`node scripts/electron/presentation.mjs`

```text
2026-12-27T12:35:49Z
PASS DS-42/44: isolated input and conditional toggle; rendered revisions 14 → 15 → 16
PASS DS-02/44/21: native docking, retained draft and selection, responsive themes, concurrent presentation and sync
2026-12-27T12:36:06Z
exit=0
```

## collaboration

`node scripts/electron/collaboration.mjs`

```text
2026-12-27T12:36:06Z
Isolated collaboration: 2026-12-27T12:36:15.500Z { electron: '43.6.0', chromium: '150.0.7871.250' }
PNG cursors: { width: 360, height: 934, evidence: [ 99, 99 ] }
PASS expert: Skill, Task, dual cursors, three-way merge and scoped group undo
PNG composer: { width: 1225, height: 229, evidence: [ 152, 218, 168, 182 ] }
PASS ordinary: 4 mixed references + attachment, 2 edits, duplicate denied, group undo (R7 → R10)
Loopback requests: 101 completed at 2026-12-27T12:36:28.586Z
PASS DS-04/27–31/52: native composer, expert/UI delegate, ordinary Agent, references, merge, rejection, Stop and turn undo
2026-12-27T12:36:28Z
exit=0
```

## visual

`node scripts/electron/visual.mjs`

```text
2026-12-27T12:36:29Z
PASS DS-07/21/23/35/51 visual roundtrip {
  time: '2026-12-27T12:36:49.827Z',
  command: 'node scripts/electron/visual.mjs',
  targetDiff: { changed: 739, total: 136950 },
  siblingDiff: { changed: 0, total: 136950 },
  themeDiff: { changed: 0, total: 136950 },
  restored: { changed: 0, total: 136950 },
  reopened: true
}
2026-12-27T12:36:50Z
exit=0
```

## capture

`node scripts/electron/capture.mjs`

```text
2026-12-27T12:36:50Z
Zoom 1.25 live crop: { x: 801, y: 187, width: 32, height: 32 } #b65b16
PASS hidden window rejected, same live pixels after show
PASS DS-05/46: 560px scroll, live PNG before/after, viewport and child isolation, rate/overlap guard, all 476160 long-page pixels match six bands
2026-12-27T12:37:06Z
exit=0
```

## scrollbars

`node scripts/electron/scrollbars.mjs`

```text
2026-12-27T12:41:52Z
light {
  range: 788,
  overflowX: 0,
  gutter: 6,
  bar: '6px',
  thumb: 'rgba(0, 0, 0, 0)',
  doc: [ 0, 0 ]
}
captured scroll-light-idle
captured scroll-light
captured scroll-light-bottom
captured scroll-light-focus
dark {
  range: 788,
  overflowX: 0,
  gutter: 6,
  bar: '6px',
  thumb: 'rgba(0, 0, 0, 0)',
  doc: [ 0, 0 ]
}
captured scroll-dark-idle
captured scroll-dark
captured scroll-dark-bottom
captured scroll-dark-focus
PASS DS-21: native light/dark thumb pixels, top/bottom, scroll isolation, zero short-content gutter [ [ 1032, 2064 ], [ 1032, 2064 ] ]
2026-12-27T12:42:11Z
exit=0
```

## resources-1

`node scripts/electron/resources.mjs`

```text
2026-12-27T12:42:12Z
Reader Chrome 159.0.8154.113 Electron 43.6.0
PASS DS-32: extraction without libraries, shared dependency, duplicate, priority, inheritance, disable, component board
PASS DS-34 UI / DS-35: theme chains and cycle guards, Bootstrap CSS, native interactions, Vant adaptation, downloaded HTML
PASS DS-38: atomic batch and deduplication, font fallback UI, icon aliases, replacement, deletion guard, reload, global asset
PASS DS-45/47: format loss summaries, rejected inputs, snippet, directory, asset and offline ZIP navigation, sources unchanged
PASS DS-38/46: real font omission and refusal, host crop pixels, labels, JPEG/WebP, vector SVG, duplicate names, multipage PDF, slicing, size rejection
PASS DS-40/53 inventory: 41 offline records, 16 component lists, 11 templates/guides
PASS DS-36/40: edited mobile shop, template round trip, original untouched, upgrade preview, incompatible/license/path/link rejection
PASS DS-47/53: exported HTML, prototype, read-only viewer zoom, boards, playback, corrupted ZIP rejection and reimport playback
PASS DS-48/53: read-only ordinary Agent read pinned V1 after V2, changed-only ZIP and indirect dependencies, workspace unchanged
PASS DS-34: expert read the saved DESIGN.md and resolved button token through the native reference
2026-12-27T12:42:57Z
exit=0
```

## resources-2

`node scripts/electron/resources.mjs`

```text
2026-12-27T12:42:57Z
Reader Chrome 159.0.8154.113 Electron 43.6.0
PASS DS-32: extraction without libraries, shared dependency, duplicate, priority, inheritance, disable, component board
PASS DS-34 UI / DS-35: theme chains and cycle guards, Bootstrap CSS, native interactions, Vant adaptation, downloaded HTML
PASS DS-38: atomic batch and deduplication, font fallback UI, icon aliases, replacement, deletion guard, reload, global asset
PASS DS-45/47: format loss summaries, rejected inputs, snippet, directory, asset and offline ZIP navigation, sources unchanged
PASS DS-38/46: real font omission and refusal, host crop pixels, labels, JPEG/WebP, vector SVG, duplicate names, multipage PDF, slicing, size rejection
PASS DS-40/53 inventory: 41 offline records, 16 component lists, 11 templates/guides
PASS DS-36/40: edited mobile shop, template round trip, original untouched, upgrade preview, incompatible/license/path/link rejection
PASS DS-47/53: exported HTML, prototype, read-only viewer zoom, boards, playback, corrupted ZIP rejection and reimport playback
PASS DS-48/53: read-only ordinary Agent read pinned V1 after V2, changed-only ZIP and indirect dependencies, workspace unchanged
PASS DS-34: expert read the saved DESIGN.md and resolved button token through the native reference
2026-12-27T12:43:42Z
exit=0
```

## install

`node scripts/electron/install.mjs dist/runtime/dist/*.piplug dist/previous/dist/*.piplug`

```text
2026-12-27T12:43:42Z
PluginPack 0.1.0 sha256=85cd07b68d6b862538a9520f6d66e2f2b9025b1681b71aea70d970c31d4cd0c1; simulated previous 0.1.0-simulated.1 (same runtime)
Installed 0.1.0-simulated.1; upgraded=false
Installed 0.1.0; upgraded=true
Reopened saved artboard via sidebar
Reopened saved artboard via command
Installed 0.1.0-simulated.1; upgraded=true
Reopened saved artboard via command
Installed 0.1.0; upgraded=true
Reopened saved artboard via command
PASS DS-01/54: install, upgrade, disable/enable, simulated rollback, restore, uninstall; 11 external project files unchanged
2026-12-27T12:43:55Z
exit=0
```

## 生命周期边界

升级夹具 0.1.0-simulated.1 与 0.1.0 运行代码相同，仅版本不同，不是历史发布版。验证备份清单、禁用后旧视图关闭且命令不可调用、重新启用无重复入口、侧栏和命令重开后元素标识未变。卸载后安装目录不存在，外部工程 11 个文件按路径及 SHA-256 全部一致，不推断私有缓存保留。旧数据格式迁移由 projects 另验。

## performance

`node --import tsx scripts/electron/performance.mjs 10 50 100 300`，2026-12-27T12:43:55Z 至 2026-12-27T12:45:04Z，exit=0。[原始数据和超预算项](performance.md)。

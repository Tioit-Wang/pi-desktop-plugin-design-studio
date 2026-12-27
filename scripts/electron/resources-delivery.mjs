import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { strFromU8 } from 'fflate';
import { expect } from '@playwright/test';
import { wire } from './collaboration-provider.mjs';
import { composer } from './collaboration-ui.mjs';
import { button, json } from './resources-ui.mjs';
import { brandProject, specification } from './resources-components.mjs';

// Only model decisions come from the existing loopback fixture. References and
// tool results must arrive via real composer submission and host tool execution.
const query = (turn, action) => turn.call(wire + 'query', { ref: turn.refs[0], action });
const marks = page => page.locator('.composer-input:visible [data-plugin-mark="mark"][title="pi.design.studio"]');

async function appFiles(root) {
  const files = {};
  for (const name of (await readdir(root, { recursive: true, withFileTypes: true }))) {
    if (name.isFile()) {
      const path = join(name.parentPath, name.name);
      files[path] = await readFile(path);
    }
  }
  return files;
}

export async function delivery(t, provider, { ids, originalId }) {
  const { studio, ui, frame, panel, format, archive, close, page } = t;
  const before = await appFiles(t.projectPath);
  const chat = composer(page, provider);
  await t.resource('组件');
  const kits = ui('components-panel');
  await kits.getByLabel('浏览组件库').selectOption('自研 iOS');
  await button(kits, '插入实例').click();
  await expect(frame.locator('[data-ds-component="kit-ios-button"]')).toHaveCount(1);
  await t.select(ids[0], 'view');
  await t.save();
  const draft = await chat.draft('DELIVERY48', '只读检查交付基准 V1 的按钮，不修改应用源码。');
  await ui('export').click();
  await format('diff');
  await expect(ui('exchange-download')).toBeDisabled();
  await expect(ui('exchange-base')).toContainText('未固定基准');
  await ui('exchange-pin').click();
  const reference = panel.locator('textarea');
  await expect(reference).not.toBeEditable();
  const ref = JSON.parse(await reference.inputValue());
  assert.equal(ref.readOnly, true);
  assert.equal(ref.frameId, ids[0]);
  assert.equal(ref.elementId, 'view');
  assert.notEqual(ref.projectId, originalId, 're-import may not overwrite its origin');
  await expect(ui('exchange-base')).toHaveText(`基准 v${ref.revision} → v${ref.revision}`);
  const v1 = await archive('handoff');
  const base = json(v1, 'handoff.json');
  assert.equal(base.revision, ref.revision);
  assert.equal(base.projectId, ref.projectId);
  assert.equal(base.readOnly, true);
  assert(strFromU8(v1['DESIGN.md']).includes('DS36：核对取件码对比度'));
  assert.equal(json(v1, 'components/kit-ios-button.json').library, '自研 iOS');
  const frames = Object.keys(v1).filter(k => k.startsWith('frames/'));
  assert.equal(frames.length, 4);
  const current = `frames/${ids[0]}.html`, spec = `specs/${ids[0]}.json`;
  assert.match(strFromU8(v1[current]), /查看器物/);
  assert(json(v1, spec).elements.some(e => e.id === 'view' && e.tag === 'button'));
  assert.equal(json(v1, spec).links[0].to, ids[1]);
  await button(panel, '引用到开发会话').click();
  await expect(ui('reference-开发交付')).toHaveClass(/primary/);
  await ui('reference-开发交付').click();
  await expect(marks(page)).toHaveCount(1, { timeout: 10_000 });
  await expect(marks(page)).toContainText('开发交付');
  await close();

  // Change V2 *before* sending the pending mark. A live/read-latest reference
  // would now return the wrong content even if its displayed label said V1.
  if (!await ui('editor-inspector').isVisible()) await button(studio, '属性面板').click();
  const text = ui('editor-inspector').getByLabel('文本内容', { exact: true });
  await expect(text).toHaveValue(/查看器物/);
  await text.fill('查看新品 V2');
  await text.press('Control+Enter');
  await expect(frame.locator('[data-ds-id="view"]')).toHaveText('查看新品 V2');
  await t.save();
  const turn = await draft.send();
  assert.equal(turn.sessionId, t.sessionId);
  assert.equal(turn.refs.length, 1);
  await expect(chat.locked).toHaveCount(0);
  const scope = await query(turn, 'scope');
  assert.equal(scope.projectId, ref.projectId);
  assert.equal(scope.revision, ref.revision);
  assert.equal(scope.writable, false);
  assert.deepEqual(scope.elementIds, ['view']);
  const result = await query(turn, 'handoff');
  assert.equal(result.revision, ref.revision);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].tag, 'button');
  const source = await query(turn, 'source');
  assert.match(source.text, /查看器物/);
  assert.doesNotMatch(source.text, /查看新品 V2/);
  await assert.rejects(turn.call(wire + 'query', { ref: turn.refs[0], action: 'source', frameId: ids[1] }), /不在本次授权范围/);
  await turn.finish();
  await ui('export').click();
  const delta = await archive('diff');
  const report = json(delta, 'handoff.json');
  assert.equal(report.baseRevision, base.revision);
  assert(report.revision > base.revision);
  assert.deepEqual(report.changed, [current]);
  assert.deepEqual(report.affected, []);
  assert.deepEqual(report.removed, []);
  assert.deepEqual(Object.keys(delta).sort(), [current, 'handoff.json'].sort());
  assert.match(strFromU8(delta[current]), /查看新品 V2/);
  await close();
  await t.resource('设计系统');
  await button(ui('system-panel'), '松绿').click();
  await t.save();
  await ui('export').click();
  const themed = await archive('diff');
  const affected = json(themed, 'handoff.json');
  assert.equal(affected.baseRevision, base.revision);
  assert(affected.changed.includes('tokens/primary.json'));
  for (const path of ['components/kit-ios-button.json', ...ids.slice(1).map(id => `frames/${id}.html`)]) {
    assert(affected.affected.includes(path) && themed[path], `Missing impacted file: ${path}`);
  }
  const other = frames.find(name => !ids.some(id => name === `frames/${id}.html`));
  assert(other && !themed[other] && !themed['DESIGN.md']);
  await close();
  assert.deepEqual(await appFiles(t.projectPath), before, 'export or reference changed workspace files');
  console.log('PASS DS-48/53: read-only ordinary Agent read pinned V1 after V2, changed-only ZIP and indirect dependencies, workspace unchanged');
}

export async function expertRead(t, provider, monitor) {
  const { page, app } = t;
  const entry = t.studio.url().split(/[?#]/)[0];
  const chat = composer(page, provider);
  await chat.expertDraft();
  // A new expert draft must first become a real session before it can receive
  // a session-bound reference. Reopen Studio via that session’s work panel.
  const intro = await (await chat.draft('EXPERT34', '准备核对设计规范。')).send();
  assert.notEqual(intro.sessionId, t.sessionId);
  await intro.finish();
  await expect(chat.locked).toContainText('设计工坊');
  const workPanel = page.locator('.work-panel-launcher:visible, [data-work-panel-tab-id]:visible').first();
  // Session changes can leave the launcher mounting while the panel is
  // already open. Its absence is not evidence that we should toggle it.
  const toggle = page.locator('.app-work-panel-toggle');
  await expect(page.locator('[data-sidebar-session-row].active:visible').first()).toHaveAttribute('data-sidebar-session-row', intro.sessionId);
  // The shell holds the old panel through its close animation. Let that
  // finish, then ensure the new session has its own active, visible panel.
  await expect(async () => {
    await expect(page.locator('[data-exiting="true"] .work-panel-main')).toHaveCount(0, {timeout:1500});
    if (await toggle.getAttribute('aria-pressed') === 'false') await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true', {timeout:1200});
    await expect(workPanel).toBeVisible({timeout:1500});
    await expect(page.locator('[data-exiting="true"] .work-panel-main')).toHaveCount(0, {timeout:200});
  }).toPass({timeout:10000, intervals:[300,600]});
  const resource = 'pi.design.studio/studio';
  const tab = page.locator(`[data-work-panel-tab-id="plugin:${resource}"] [role="tab"]`);
  if (await tab.isVisible()) await tab.click();
  else {
    if (!await page.locator('.work-panel-launcher').isVisible()) await page.locator('.work-panel-new-tab').click();
    await page.locator(`[data-work-panel-launcher-item="${resource}"]`).click();
  }
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  const win = await app.browserWindow(page);
  let studio;
  try {
    await expect.poll(async () => {
      const urls = await win.evaluate(w => w.contentView.children.map(c => c.webContents?.getURL()));
      studio = app.context().pages().find(p => urls.includes(p.url()) && p.url().split(/[?#]/)[0] === entry);
      return !!studio;
    }, { timeout: 20_000 }).toBe(true);
  } finally { await win.dispose(); }
  studio.setDefaultTimeout(20_000);
  if (studio !== t.studio) await monitor(studio);
  await t.offlineRenderer(studio);
  await expect.poll(() => studio.evaluate(() => navigator.onLine)).toBe(false);
  await studio.locator('[data-testid="new-project"], [data-testid="home"]').first().waitFor();
  if (await studio.getByTestId('home').isVisible()) await studio.getByTestId('home').click();
  await button(studio, `打开 ${brandProject}`).click();
  const draft = await chat.draft('DESIGN34', '读取最新的 DESIGN.md 及按钮令牌。');
  await studio.getByTestId('resources').click();
  await button(studio.locator('.ws-drawer .ws-head'), '设计系统').click();
  const system = studio.getByTestId('system-panel');
  await expect(system.getByLabel('DESIGN.md')).toHaveValue(specification);
  await button(system, '引用规范').click();
  await studio.getByTestId('reference-设计规范').click();
  await expect(marks(page)).toContainText('DESIGN.md');
  const turn = await draft.send();
  assert.equal(turn.sessionId, intro.sessionId);
  assert.equal(turn.refs.length, 1);
  const scope = await query(turn, 'scope');
  assert(scope.system && !scope.writable);
  assert.equal((await query(turn, 'design')).text, specification);
  const tokens = await query(turn, 'tokens');
  assert.equal(tokens.items.find(row => row.key === 'button-bg')?.value, '#08775d');
  await turn.finish();
  console.log('PASS DS-34: expert read the saved DESIGN.md and resolved button token through the native reference');
}

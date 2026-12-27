import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { references, wire } from './collaboration-provider.mjs';

// A real, portable project.json accepted by ImportPanel. The importer assigns
// a fresh project id, but board, frame, layer and annotation ids are stable.
export const png = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOQjXT7//8Mg2yk27t3ZwAq9wbr10dPxgAAAABJRU5ErkJggg==';
const attachmentPng = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGOQyw/9//8dA4QCAC7oB51+lz63AAAAAElFTkSuQmCC';
const card = 'margin:0;padding:24px 18px;background:#eef5ec;color:#184734;font-family:sans-serif;height:182px';
const button = 'border:0;border-radius:18px;padding:9px 18px;background:#116448;color:white';
export const fixture = {
  version: 1, id: 'studio-e2e', name: '山野协作样本', revision: 0, updatedAt: 1700000000000,
  links: [], flows: [], tokens: {}, components: [], assets: [], libraries: [], data: {},
  design: '# 山野规范\n主操作保留绿色 DS52-GREEN。',
  boards: [{ id: 'mobile', name: '移动端', frames: [
    { id: 'home', name: '山野首页', width: 220, height: 230, x: 0, y: 0,
      html: `<main data-ds-id="root" style="${card}"><h2 data-ds-id="heading">发现山野</h2><button style="${button}" data-ds-id="cta" data-ds-name="探索路线">探索路线</button></main>` },
    { id: 'detail', name: '溪谷详情', width: 220, height: 230, x: 260, y: 0,
      html: `<main data-ds-id="trail" style="${card}"><h2 data-ds-id="hero">溪谷环线</h2><button style="${button}" data-ds-id="saveRoute">收藏路线</button></main>` },
  ], items: [
    { id: 'photo', kind: 'image', x: 0, y: 260, width: 80, height: 60, text: `data:image/png;base64,${png}` },
    { id: 'brief', kind: 'note', x: 100, y: 260, width: 180, height: 60, text: '保留标题 DS52-NOTE' },
  ] }],
};

// WebContentsView and shell use separate viewport origins. Check the PNG in
// the renderer that produced it, including the pixels under each DOM target.
async function verifyCapture(page, name, bytes, targets, clip) {
  const samples = await Promise.all(targets.map(async ({ target, frame }) => {
    if (!frame) return { box: await target.boundingBox() };
    // Normalize through the transformed iframe, not the shell's window bounds.
    const outer = await frame.boundingBox();
    return target.evaluate((node, outer) => {
      const rect = node.getBoundingClientRect();
      const sx = outer.width / innerWidth, sy = outer.height / innerHeight;
      return { color: getComputedStyle(node).backgroundColor, box: {
        x: outer.x + rect.x * sx, y: outer.y + rect.y * sy, width: rect.width * sx, height: rect.height * sy,
      } };
    }, outer);
  }));
  const result = await page.evaluate(async ({ png, samples, clip }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    const width = canvas.width = img.width, height = canvas.height = img.height;
    const context = canvas.getContext('2d');
    context.drawImage(img, 0, 0);
    const evidence = samples.map(({ box, color }) => {
      const x = Math.round(box.x - (clip?.x ?? 0)), y = Math.round(box.y - (clip?.y ?? 0));
      const w = Math.round(box.width), h = Math.round(box.height);
      if (x < 0 || y < 0 || x + w > width || y + h > height) return -1;
      const pixels = context.getImageData(x, y, w, h).data;
      if (!color) return new Set(new Uint32Array(pixels.buffer)).size;
      const [r, g, b] = color.match(/\d+/g).map(Number);
      let hits = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (Math.abs(pixels[i] - r) + Math.abs(pixels[i + 1] - g) + Math.abs(pixels[i + 2] - b) < 24) hits++;
      }
      return hits;
    });
    return { width, height, evidence };
  }, { png: bytes.toString('base64'), samples, clip });
  console.log(`PNG ${name}:`, result);
  assert(result.evidence.every(n => n >= 12), `${name}: target clipped, blank or missing from screenshot: ${JSON.stringify(samples)}`);
}

export function workbench(studio) {
  const ui = id => studio.getByTestId(id);
  const sheet = id => ui(`frame-${id}`).frameLocator('iframe');
  const layer = (frame, id) => sheet(frame).locator(`[data-ds-id="${id}"]`);
  const field = ui('editor-inspector').getByLabel('文本内容', { exact: true });
  const panel = studio.getByRole('button', { name: '属性面板', exact: true });
  async function layers() {
    if (!await studio.locator('.de-layers').isVisible()) await ui('layers').click();
    await expect(studio.locator('.de-layers')).toBeVisible();
  }
  async function select(frame, id) {
    await layers();
    if (frame === 'board') await studio.locator('.de-board').click();
    else if (frame === 'item') await ui(`layer-item-${id}`).click();
    else {
      await ui(`layer-frame-${frame}`).click();
      if (id) {
        await ui(`layer-${id}`).click();
        await expect(ui(`layer-${id}`)).toHaveAttribute('aria-pressed', 'true');
      }
    }
  }
  async function edit(frame, id, text) {
    await select(frame, id);
    if (!await ui('editor-inspector').isVisible()) await panel.click();
    await field.fill(text);
    await field.press('Control+Enter'); // multiline: Enter alone inserts a newline
    await expect(layer(frame, id)).toHaveText(text);
    await expect(studio.locator('.ws-save')).toHaveText('已保存');
  }
  async function overview() {
    if (await ui('editor-inspector').isVisible()) await panel.click();
    if (await studio.locator('.de-layers').isVisible()) await ui('layers').click();
    // The standalone Fit button is hidden on narrow work panels.
    await ui('board-zoom').click();
    await studio.locator('.dsb-menu').getByText('适应全部', { exact: true }).click();
    await studio.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  }
  async function open(importFile = false) {
    if (importFile) {
      await ui('import').click();
      await ui('exchange-files').setInputFiles({ name: 'project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture)) });
      await expect(ui('exchange-summary')).toContainText('2 张画布');
      await ui('exchange-open').click();
    } else {
      await studio.locator('[data-testid="project-card"], [data-testid="board-stage"]').first().waitFor();
      if (!await ui('board-stage').isVisible()) await ui('project-card').getByText(fixture.name, { exact: true }).click();
    }
    await expect(ui('board-stage')).toBeVisible();
    await overview();
    await expect(layer('home', 'cta')).toHaveText('探索路线');
  }
  return { studio, ui, sheet, layer, field, select, edit, overview, open, layers,
    async captureCursors(a, b) {
      const bytes = await studio.screenshot({ path: 'docs/reports/screens/cursors.png', scale: 'css' });
      await verifyCapture(studio, 'cursors', bytes, [
        { target: a, frame: ui('frame-home').locator('iframe') },
        { target: b, frame: ui('frame-detail').locator('iframe') },
      ]);
    },
  };
}

export function composer(page, provider) {
  const input = page.locator('.composer-input[contenteditable="true"]:visible');
  const marks = input.locator('[data-plugin-mark="mark"][title="pi.design.studio"]');
  const image = input.locator('.composer-chip[data-image]');
  const stop = page.locator('.composer-toolbar .stop-btn:visible');
  const row = id => page.locator(`[data-sidebar-session-row="${id}"] .thread-item-main:visible`).first();
  const active = page.locator('[data-sidebar-session-row].active:visible').first();
  const locked = page.getByTestId('composer-expert-locked');
  const timeout = 35_000;
  // Read-only lifecycle barrier from the host's session-experts harness; the
  // Stop button can disappear before Main has actually released the turn.
  async function sessions() {
    const response = await page.evaluate(() => window.piDesktop.invoke('pi-desktop/session/list'));
    assert(response.ok && Array.isArray(response.data.runningSessionIds));
    return response.data;
  }
  async function released(id) {
    await expect.poll(async () => (await sessions()).runningSessionIds.includes(id), { timeout }).toBe(false);
    await expect(stop).toHaveCount(0, { timeout });
  }
  async function showSessions() {
    if (!await page.locator('.sidebar').isVisible()) await page.locator('.ct-lead .ct-icon-btn').click();
    await expect(page.locator('.sidebar')).toBeVisible();
  }
  async function switchTo(id, expectedDraft) {
    await showSessions();
    await row(id).click();
    await showSessions();
    await expect(active).toHaveAttribute('data-sidebar-session-row', id);
    await expect(input).toBeEditable();
    if (expectedDraft) {
      await expect(locked).toContainText('设计工坊');
      await expect(input).toContainText(expectedDraft);
      await expect(marks).toHaveCount(1);
      await expect(image).toHaveCount(1);
    } else {
      await expect(locked).toHaveCount(0);
      await expect(input).toHaveText('');
      await expect(marks).toHaveCount(0);
      await expect(image).toHaveCount(0);
    }
  }
  async function expertDraft() {
    const before = (await sessions()).sessions.length;
    await showSessions();
    await page.locator('[data-nav="new-task"]:visible').first().click();
    await expect(active).toHaveCount(0);
    await page.getByTestId('composer-plus-trigger').click();
    await page.getByTestId('composer-plus-summon-expert').click();
    await page.locator('[data-expert-option="pi.design.studio:designer"]').click();
    await expect(page.getByTestId('composer-expert-draft-badge')).toContainText('设计工坊');
    assert.equal((await sessions()).sessions.length, before, 'choosing an expert must not create a session');
  }
  async function ask() {
    const picker = page.locator('.composer-permission .mode-chip:visible');
    const label = /^(Ask every time|每次询问)$/;
    await picker.click();
    await page.locator('.composer-permission-menu [role="menuitemradio"]').filter({ hasText: label }).click();
    await expect(picker).toHaveText(label);
  }
  async function permission(name, risk, approve) {
    const card = page.locator(`.permission-card.risk-${risk}:visible`);
    await expect(card.locator('.permission-card-prompt')).toContainText(wire + name, { timeout: 15_000 });
    if (approve) await card.getByRole('button', { name: /^(Allow once|允许一次)$/ }).click();
  }
  async function draft(key, text) {
    const marker = `DS52:${key}:END`;
    const lane = provider.lane(marker);
    const message = `${marker} ${text}`;
    await expect(input).toHaveText('');
    await input.click();
    await page.keyboard.insertText(message);
    await expect(input).toContainText(message);
    // A focused text editor owns its composition. Tab to the native toolbar
    // before moving into another WebContents; the relay must not steal focus.
    await input.press('Tab');
    await expect(input).not.toBeFocused();
    async function mention(name) {
      const count = await marks.count();
      await input.press('Control+End');
      await page.keyboard.insertText(` @${name}`);
      await page.locator('.composer-ac-item:visible .composer-ac-name').filter({ hasText: name }).first().click();
      await expect(marks).toHaveCount(count + 1);
      await expect(marks.last()).toContainText(name);
    }
    async function append(view, role, frame, id) {
      const count = await marks.count();
      if (await input.evaluate(el => document.activeElement === el)) await input.press('Tab');
      await view.select(frame, id);
      await view.ui('reference').click();
      await view.ui(`reference-${role}`).click();
      await expect(marks).toHaveCount(count + 1, { timeout: 10_000 });
      if (role !== '设计规范') await expect(marks.last()).toContainText(`${role} ·`);
    }
    async function attach() {
      await input.drop({ files: { name: 'studio-palette.png', mimeType: 'image/png', buffer: Buffer.from(attachmentPng, 'base64') } });
      await expect(image).toContainText('studio-palette.png');
    }
    async function captureDraft() {
      await expect(marks).toHaveCount(4);
      await expect(image).toContainText('studio-palette.png');
      await expect(page.locator('.composer-toolbar .send-btn:visible')).toBeEnabled();
      const clip = await input.evaluate(el => {
        const rect = el.closest('.composer-dock').getBoundingClientRect();
        const x = Math.max(0, Math.floor(rect.left)), y = Math.max(0, Math.floor(rect.top) - 100);
        return { x, y, width: Math.min(innerWidth, Math.ceil(rect.right)) - x, height: Math.min(innerHeight, Math.ceil(rect.bottom)) - y };
      });
      const bytes = await page.screenshot({ path: 'docs/reports/screens/composer.png', clip, scale: 'css' });
      await verifyCapture(page, 'composer', bytes, (await marks.all()).map(target => ({ target })), clip);
    }
    async function send({ attachment = false, replay = 0 } = {}) {
      await expect(input).toContainText(message);
      if (attachment) await expect(image).toContainText('studio-palette.png');
      const count = await marks.count();
      assert(!provider.requests.some(r => r.allUserTexts.some(s => s.includes(marker))), 'draft was sent before user clicked Send');
      await page.locator('.composer-toolbar .send-btn:visible').click();
      const info = await lane.wait();
      const prompt = info.allUserTexts.findLast(s => s.includes(marker));
      assert(prompt?.replaceAll('\u00a0', ' ').includes(message), `missing user text for ${marker}`);
      const refs = references(prompt);
      assert.equal(refs.length, count + replay, `missing or duplicate reference expansion for ${marker}`);
      assert.equal(new Set(refs).size, refs.length);
      if (attachment) {
        const content = info.messages.findLast(m => m.role === 'user').content;
        assert.deepEqual(content.filter(p => p.type === 'image_url').map(p => p.image_url.url), [`data:image/png;base64,${attachmentPng}`]);
      }
      await expect(stop).toBeVisible();
      await showSessions();
      await expect(active).toBeVisible();
      const sessionId = await active.getAttribute('data-sidebar-session-row');
      assert(sessionId);
      return { ...lane, info, refs, sessionId,
        async finish() {
          lane.end();
          await released(sessionId);
        },
        async cancel() {
          await stop.click();
          await expect(page.locator('.permission-card:visible')).toHaveCount(0);
          await released(sessionId);
          lane.end('Cancelled');
        },
      };
    }
    return { mention, append, attach, send, captureDraft };
  }
  return { draft, expertDraft, switchTo, locked, ask, permission, released };
}

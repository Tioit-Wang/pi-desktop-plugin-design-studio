import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { withDesktop } from './install-host.mjs';

const id = 'pi.design.studio';
const command = 'designStudio.open';
const name = 'Studio Install Project';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const manifest = dir => json(join(dir, 'manifest.json'));
const timeout = 20_000;

function packages(input, root) {
  const bytes = readFileSync(input);
  const files = unzipSync(bytes);
  const key = Object.keys(files).find(k => /^(?:[^/]+\/)?manifest\.json$/.test(k) && JSON.parse(strFromU8(files[k])).id === id);
  assert(key, 'Not a Studio PluginPack');
  const current = JSON.parse(strFromU8(files[key]));
  const runtime = join(import.meta.dirname, '../../dist/runtime');
  assert.deepEqual(current, manifest(runtime), 'Pack does not match checked runtime');
  const prefix = key.slice(0, -'manifest.json'.length);
  for (const path of [current.main, current.renderer, current.ui.panel, ...current.contributes.views.map(v => v.entry)]) {
    assert.equal(digest(files[prefix + path]), digest(readFileSync(join(runtime, path))), path);
  }
  assert.match(current.version, /^\d+\.\d+\.\d+$/);
  const old = realpathSync(process.argv[3]);
  const oldBytes = readFileSync(old);
  const previous = JSON.parse(strFromU8(unzipSync(oldBytes)[key]));
  const simulated = previous.version === `${current.version}-simulated.1`;
  const expected = structuredClone(current);
  expected.version = previous.version;
  if (!simulated) {
    const archived = {
      '0.1.0': '41abaa61c0a0c569fa6aa92cd04b468d18dc01fad8d5100a2a246cba62c216de',
      '0.2.0': '120ce0cec92ddfdb2065f81bf36e58c34dab96bcf23aa2175c04cd32b0d14b34',
      '0.2.1': '7ac655e02e4df667a542e9f91cd316633a2278d75ab3468694ec88fa83922ce7',
      '0.2.2': '164fb6eef97332a0a19e1019335ad5c7cc5a37e62cffeae9c08bb8179bd7faa9',
    };
    assert.equal(digest(oldBytes), archived[previous.version]);
    const [studio, library] = expected.contributes.views;
    assert.equal(studio.layout, 'wideSplit');
    assert.equal(studio.wideSplit, undefined);
    assert.equal(library.dockTarget, studio.id);
    delete studio.layout;
    if (['0.1.0','0.2.0'].includes(previous.version)) delete library.dockTarget;
    else studio.wideSplit = true;
    // Archived packages predate the 0.2.3 marketplace metadata wording.
    expected.i18n = previous.i18n;
    assert.equal(current.engines.piDesktop, '>=0.26.0');
    expected.engines = { piDesktop: '>=0.25.0-beta.5' };
  }
  assert.deepEqual(previous, expected);
  const pack = join(root, 'final.piplug');
  writeFileSync(pack, bytes);
  console.log(`PluginPack ${current.version} sha256=${digest(bytes)}; ${simulated ? 'simulated' : 'archived'} previous ${previous.version} sha256=${digest(oldBytes)}`);
  return { current, previous, pack, old, simulated };
}

// Only the OS chooser response is automated. Electron still installs via the
// desktop's package IPC; project grants, checks and disk IO run in the real host.
async function choose(app, kind, path) {
  await app.evaluate(({ dialog }, { kind, path }) => {
    const original = dialog.showOpenDialog;
    dialog.showOpenDialog = async (...args) => {
      dialog.showOpenDialog = original;
      if (!args.at(-1)?.properties?.includes(kind)) throw Error(`Expected ${kind} dialog`);
      return { canceled: false, filePaths: [path] };
    };
  }, { kind, path });
}

async function attached(app, page, path) {
  const win = await app.browserWindow(page);
  const entry = pathToFileURL(path).href;
  let view;
  try {
    await expect.poll(async () => {
      const urls = await win.evaluate(w => w.contentView.children.map(c => c.webContents?.getURL()));
      view = app.context().pages().find(p => urls.includes(p.url()) && p.url().split(/[?#]/)[0] === entry);
      return Boolean(view);
    }, { timeout, message: `attached installed view: ${entry}` }).toBe(true);
    view.setDefaultTimeout(timeout);
    return view;
  } finally { await win.dispose(); }
}

function snapshot(dir) {
  return Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => {
    const path = join(e.parentPath, e.name);
    return [path.slice(dir.length + 1), digest(readFileSync(path))];
  }));
}

async function lifecycle({ app, page, root, data, workspace, invoke, select }, input) {
  const { current, previous, pack, old, simulated } = packages(input, root);
  const installed = join(data, 'plugins/installed', id);
  const project = join(workspace, 'design-studio', name);
  const sidebar = page.locator(`[data-nav="plugin-view"][data-ref="${id}/library"]`);
  const list = async () => (await invoke('pluginList')).plugins.filter(p => p.id === id);
  const commands = async () => (await invoke('commandPaletteSearch', '')).commands.filter(c => c.pluginId === id).map(c => c.id);
  const check = async (version, enabled) => {
    const rows = await list();
    assert.equal(rows.length, version ? 1 : 0);
    if (version) {
      const [plugin] = rows;
      assert.equal(plugin.source, 'installed');
      assert(!plugin.bundled);
      assert.equal(plugin.version, version);
      assert.equal(plugin.enabled, enabled);
      assert.equal(realpathSync(plugin.path), realpathSync(installed));
      assert.equal(manifest(installed).version, version);
    }
    await expect.poll(commands, { timeout }).toEqual(enabled ? [command] : []);
    await expect(sidebar).toHaveCount(enabled ? 1 : 0, { timeout });
  };
  async function install(path, expected, prior) {
    await choose(app, 'openFile', path);
    const { result } = await invoke('pluginInstallFromPackage');
    assert.equal(result.upgraded, !!prior);
    assert.deepEqual(manifest(installed), expected);
    if (prior) assert.deepEqual(manifest(join(data, 'plugins/cache/backup', id, prior.version)), prior);
    await check(expected.version, true);
    console.log(`Installed ${expected.version}; upgraded=${result.upgraded}`);
  }
  async function open(entry) {
    await select();
    // A session tab may be restored automatically. Require a fresh host reveal
    // from this action as well as an attached editor, not just an old tab.
    const reveal = await page.evaluateHandle(pluginId => {
      const bridge = window.piDesktop;
      const state = { count: 0 };
      state.stop = bridge.on(bridge.channels.event.pluginViewReveal, event => {
        if (event.pluginId === pluginId && event.viewId === 'studio') state.count++;
      });
      return state;
    }, id);
    if (entry === 'sidebar') {
      // Upgrading may restore the saved editor tab and auto-collapse the sidebar.
      const design = page.locator(`[data-work-panel-tab-id="plugin:${id}/studio"] [role="tab"]`);
      if (await design.isVisible()) {
        await page.locator('.work-panel-new-tab').click();
        await expect(page.getByTestId('work-panel-empty')).toBeVisible();
      }
      await expect(sidebar).toBeVisible();
      await sidebar.click();
      await expect(page.locator(`[data-work-panel-tab-id="plugin:${id}/studio"] [role="tab"]`)).toHaveAttribute('aria-selected','true');
      await expect(page.locator('.sidebar')).toHaveCount(0);
      await expect(page.locator('.composer-input')).toBeEditable();
      await expect.poll(()=>page.locator('.main-pane').evaluate(n=>n.clientWidth)).toBe(450);
    } else {
      assert.equal((await invoke('commandPaletteExecute', command)).commandId, command);
    }
    // The renderer docks a sibling directly. Only command palette uses the reveal IPC.
    if (entry === 'command') await expect.poll(() => reveal.evaluate(s => s.count), {timeout}).toBe(1);
    const studio = await attached(app, page, join(installed, 'views/index.html'));
    assert.equal(await reveal.evaluate(s => { s.stop(); return s.count; }), entry === 'command' ? 1 : 0);
    await reveal.dispose();
    await studio.getByTestId('new-project').waitFor();
    return studio;
  }
  async function disable(studio, version) {
    await invoke('pluginDisable', id);
    await check(version, false);
    await expect.poll(() => studio.isClosed(), { timeout }).toBe(true);
    await assert.rejects(invoke('commandPaletteExecute', command), /command not found/i);
  }
  const elements = studio => studio.getByTestId('board-stage').frameLocator('iframe').first().locator('[data-ds-id]')
    .evaluateAll(nodes => nodes.map(n => n.dataset.dsId));
  await check(null, false);
  await install(old, previous);
  let studio = await open('command');
  const demos = ['企业落地页', '手机软件（手机参考）', '企业中台'];
  await expect(studio.getByTestId('project-card').locator('strong')).toHaveText(previous.version === '0.1.0' ? [] : demos);
  const ui = testId => studio.getByTestId(testId);
  // Exercise migration with a real pre-existing project in the private library,
  // including a title that collides with a starter. Never identify users by name.
  const userName = '企业中台';
  await ui('new-project').click();
  await ui('project-name').fill(userName);
  await ui('create-project').click();
  await ui('add-text').click();
  await ui('save').click();
  await expect(studio.locator('.ws-save')).toHaveText('已保存', { timeout });
  await ui('home').click();
  const projects = join(data, 'plugins/data', id, 'projects');
  const localProjects = readdirSync(projects).filter(key => !key.startsWith('demo-'));
  assert.equal(localProjects.length, 1);
  const userPath = join(projects, localProjects[0]);
  await expect.poll(() => existsSync(join(userPath, '.ds-lock')), {timeout}).toBe(false);
  const userFiles = snapshot(userPath);
  assert.equal(json(join(userPath, 'project.json')).name, userName);
  await ui('new-project').click();
  await ui('project-name').fill(name);
  await studio.getByLabel('保存位置').selectOption('folder');
  await choose(app, 'openDirectory', workspace);
  await ui('create-project').click();
  await ui('board-stage').waitFor();
  await ui('board-stage').frameLocator('iframe').first().locator('body').waitFor({ state: 'attached' });
  const before = await elements(studio);
  await ui('add-text').click();
  await expect.poll(() => elements(studio), { timeout }).toHaveLength(before.length + 1);
  const saved = await elements(studio);
  await ui('save').click();
  await expect(studio.locator('.ws-save')).toHaveText('已保存', { timeout });
  assert.equal(json(join(project, 'project.json')).name, name);
  const files = snapshot(project);
  assert(Object.keys(files).some(key => /^frames[\\/].+[\\/]index\.html$/.test(key)));
  const reopen = async entry => {
    assert.deepEqual(snapshot(project), files);
    studio = await open(entry);
    assert.deepEqual(snapshot(userPath), userFiles, 'upgrade must not overwrite a same-name local project');
    await expect(studio.getByTestId('project-card').getByText(userName, {exact:true})).toHaveCount(2);
    if (manifest(installed).version === current.version) {
      await expect(studio.locator('[data-demo="true"] strong')).toHaveText(demos);
      console.log('Confirmed three starter projects after enable/upgrade');
    }
    await choose(app, 'openDirectory', project);
    await ui('open-directory').click();
    await ui('board-stage').waitFor();
    await expect.poll(() => elements(studio), { timeout }).toEqual(saved);
    console.log(`Reopened saved artboard via ${entry}`);
  };

  // Close old WebContents before replacing files; never accept a stale renderer.
  await disable(studio, previous.version);
  await install(pack, current, previous);
  await reopen('sidebar');
  await disable(studio, current.version);
  await invoke('pluginEnable', id);
  await check(current.version, true);
  await reopen('command');
  await disable(studio, current.version);
  await install(old, previous, current);
  await reopen('command');
  await disable(studio, previous.version);
  await install(pack, current, previous);
  await reopen('command');
  assert.equal((await invoke('pluginUninstall', id)).ok, true);
  await check(null, false);
  await expect.poll(() => studio.isClosed(), { timeout }).toBe(true);
  assert(!existsSync(installed));
  assert.deepEqual(snapshot(project), files);
  console.log(`PASS DS-01/54: install, upgrade, disable/enable, ${simulated ? 'simulated' : 'archived'} rollback, restore, uninstall; ${Object.keys(files).length} external project files unchanged`);
}

assert.equal(process.argv.length, 4, 'Usage: node scripts/electron/install.mjs final.piplug previous.piplug (both made by PluginPack)');
const input = realpathSync(process.argv[2]);
await withDesktop(run => lifecycle(run, input));

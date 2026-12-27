import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { _electron } from '@playwright/test';
import { assertDesktopBuild, createTempDataDir, isolatedWindowArgs, resolveElectronBinary } from '../../../host-design-studio/scripts/e2e/boot.mjs';
import { Host, resolveHostBinary } from '../../../host-design-studio/scripts/e2e/host.mjs';

const pluginId = 'pi.design.studio';
const viewId = 'studio';

function isolatedEnv(root, hostBin, pluginsDir) {
  const home = join(root, 'home');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(path|pathext|systemroot|windir|comspec|systemdrive|lang|lc_all|display|wayland_display|xdg_runtime_dir|xauthority|dbus_session_bus_address)$/i.test(key)));
  return {
    ...env, HOME: home, USERPROFILE: home,
    APPDATA: join(home, 'Roaming'), LOCALAPPDATA: join(home, 'Local'),
    XDG_CONFIG_HOME: join(home, '.config'), XDG_CACHE_HOME: join(home, '.cache'),
    XDG_DATA_HOME: join(home, '.local', 'share'),
    TMP: join(root, 'tmp'), TEMP: join(root, 'tmp'), TMPDIR: join(root, 'tmp'),
    PI_DESKTOP_DATA_DIR: join(root, 'data'), PI_DESKTOP_AGENTS_DIR: join(root, 'agents'),
    PI_CODING_AGENT_DIR: join(home, '.pi', 'agent'), PI_DESKTOP_HOST_BIN: hostBin,
    PI_DESKTOP_BUILTIN_PLUGINS_DIR: pluginsDir, ELECTRON_RENDERER_URL: '',
    PI_DESKTOP_START_MAXIMIZED: '1',
  };
}

async function seed(env, projectPath, log, configure) {
  // Host.start merges process.env back in. Explicitly omit inherited credentials and overrides.
  const unset = Object.fromEntries(Object.keys(process.env).map(key => [key, undefined]));
  const host = new Host(env.PI_DESKTOP_HOST_BIN, env.PI_DESKTOP_DATA_DIR, { quiet: true, env: { ...unset, ...env } });
  try {
    await host.start();
    const { plugins } = await host.call('plugins.list', {});
    const plugin = plugins.find(item => item.id === pluginId);
    assert.equal(plugin?.source, 'builtin', `Expected bundled ${pluginId} under ${env.PI_DESKTOP_BUILTIN_PLUGINS_DIR}`);
    if (!plugin.enabled) await host.call('plugins.enable', { id: pluginId });
    const title = 'Design Studio local E2E';
    const { session } = await host.call('session.create', { mode: 'agent', title, projectPath });
    await host.call('session.appendMessage', { sessionId: session.id, message: {
      id: 'studio-fixture', role: 'user', content: title, createdAt: new Date().toISOString(),
    } });
    await configure?.({host,env,projectPath,sessionId:session.id});
    return session.id;
  } finally {
    log(host.stderr);
    await host.stop();
  }
}

async function until(app, label, probe) {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline && app.process().exitCode === null) {
    const value = await probe();
    if (value) return value;
    await delay(100);
  }
  throw new Error(`Could not find ${label}: ${app.context().pages().map(p => p.url()).join(', ')}`);
}

export async function openStudio(app, sessionId, entry) {
  const page = await until(app, 'desktop shell', async () => {
    for (const candidate of app.windows()) {
      if (await candidate.evaluate(() => typeof window.__PI_DESKTOP__?.selectSession === 'function').catch(() => false)) return candidate;
    }
  });
  page.setDefaultTimeout(20_000);
  await page.locator('.app-shell:not(.app-shell-boot):not(.is-booting)').waitFor();
  await page.evaluate(id => {
    window.__PI_DESKTOP__.skipStartupOverlays();
    return window.__PI_DESKTOP__.selectSession(id);
  }, sessionId);
  await page.keyboard.press('Escape');
  const panel = page.locator('.work-panel-launcher, [data-work-panel-tab-id]').first();
  if (!await panel.isVisible()) await page.locator('.app-work-panel-toggle').click();
  await panel.waitFor();
  const item = page.locator(`[data-work-panel-launcher-item="${pluginId}/${viewId}"]`);
  if (!await page.locator('.work-panel-launcher').isVisible()) await page.locator('.work-panel-new-tab').click();
  await item.click();

  // A standby renderer can share the entry path. Match the child actually attached to this window.
  const windowHandle = await app.browserWindow(page);
  try {
    const studio = await until(app, 'attached Studio WebContentsView', async () => {
      const urls = await windowHandle.evaluate(win => win.contentView.children.map(child => child.webContents?.getURL()));
      return app.context().pages().find(p => urls.includes(p.url()) && p.url().split(/[?#]/)[0] === entry);
    });
    studio.setDefaultTimeout(20_000);
    await studio.getByTestId('new-project').waitFor();
    return { page, studio };
  } finally {
    await windowHandle.dispose();
  }
}

export async function bootStudio({configure}={}) {
  assertDesktopBuild();
  const { appDir, electronBinary } = resolveElectronBinary();
  const hostBin = resolveHostBinary();
  const pluginsDir = join(appDir, 'resources', 'plugins');
  const bundle = join(pluginsDir, pluginId);
  const manifest = JSON.parse(readFileSync(join(bundle, 'manifest.json'), 'utf8'));
  const view = manifest.contributes.views.find(v => v.id === viewId);
  assert(manifest.id === pluginId && view && (view.placement ?? 'workPanel') === 'workPanel', 'Missing bundled Studio work panel');
  const entry = pathToFileURL(join(bundle, view.entry)).href;
  const runRoot = realpathSync(createTempDataDir('pi-studio-e2e-'));
  const projectPath = join(runRoot, 'project');
  const profile = join(runRoot, 'profile');
  const env = isolatedEnv(runRoot, hostBin, pluginsDir);
  let app, closing, child;
  let tail = '';
  const log = chunk => { tail = (tail + chunk).slice(-12_000); };
  const logs = () => tail;
  const close = () => closing ??= (async () => {
    if (child) {
      const alive = () => child.exitCode === null && child.signalCode === null;
      if (!alive()) return;
      const exited = new Promise(resolve => child.once('exit', resolve));
      const kill = setTimeout(() => { if (alive()) child.kill('SIGKILL'); }, 5_000);
      try {
        await Promise.race([app.close(), exited]);
      } finally {
        if (alive()) await exited;
        clearTimeout(kill);
      }
    }
  })().finally(async () => {
    if (process.env.E2E_KEEP_ARTIFACTS === '1') console.error(`Studio artifacts: ${runRoot}`);
    else await import('node:fs/promises').then(({rm}) => rm(runRoot, { recursive: true, force: true, maxRetries: 15, retryDelay: 150 }));
  });
  try {
    for (const dir of [projectPath, profile, env.HOME, env.APPDATA, env.LOCALAPPDATA, env.TMP, env.PI_DESKTOP_DATA_DIR]) {
      mkdirSync(dir, { recursive: true });
    }
    const sessionId = await seed(env, projectPath, log, configure);
    app = await _electron.launch({ executablePath: electronBinary, cwd: appDir,
      args: [...isolatedWindowArgs(profile), '.'], env, timeout: 60_000 });
    child = app.process();
    child.stdout?.on('data', log);
    child.stderr?.on('data', log);
    app.context().on('weberror', error => log(`\n${error.error().stack}\n`));
    app.context().on('console', msg => { if (msg.type() === 'error') log(`\n${msg.text()}\n`); });
    const { page, studio } = await openStudio(app, sessionId, entry);
    return { app, page, studio, sessionId, projectPath, runRoot, env, logs, close };
  } catch (error) {
    await close().catch(console.error);
    if (tail) console.error(tail);
    throw error;
  }
}

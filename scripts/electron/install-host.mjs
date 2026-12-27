import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { _electron, expect } from '@playwright/test';
import { assertDesktopBuild, isolatedWindowArgs, resolveElectronBinary } from '../../../host-design-studio/scripts/e2e/boot.mjs';
import { Host, resolveHostBinary } from '../../../host-design-studio/scripts/e2e/host.mjs';

// bootStudio is bundled-only. Use its launch/session contract, but keep even the
// desktop's resources lookup in scratch: HostProcess overrides the env variable.
function environment(root, desktop) {
  const home = join(root, 'home');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(path|pathext|systemroot|windir|comspec|systemdrive|lang|lc_all|display|wayland_display|xdg_runtime_dir|xauthority|dbus_session_bus_address)$/i.test(key)));
  return {
    ...env, HOME: home, USERPROFILE: home, APPDATA: join(home, 'Roaming'), LOCALAPPDATA: join(home, 'Local'),
    XDG_CONFIG_HOME: join(home, '.config'), XDG_CACHE_HOME: join(home, '.cache'), XDG_DATA_HOME: join(home, '.local', 'share'),
    TMP: join(root, 'tmp'), TEMP: join(root, 'tmp'), TMPDIR: join(root, 'tmp'),
    PI_DESKTOP_DATA_DIR: join(root, 'data'), PI_DESKTOP_AGENTS_DIR: join(root, 'agents'),
    PI_CODING_AGENT_DIR: join(home, '.pi', 'agent'), PI_DESKTOP_HOST_BIN: resolveHostBinary(),
    PI_DESKTOP_BUILTIN_PLUGINS_DIR: join(desktop, 'resources', 'plugins'),
    ELECTRON_RENDERER_URL: '', PI_DESKTOP_START_MAXIMIZED: '1',
  };
}

async function seed(env, projectPath) {
  const unset = Object.fromEntries(Object.keys(process.env).map(key => [key, undefined]));
  const host = new Host(env.PI_DESKTOP_HOST_BIN, env.PI_DESKTOP_DATA_DIR, { quiet: true, env: { ...unset, ...env } });
  try {
    await host.start();
    const title = 'Studio local install test';
    const { session } = await host.call('session.create', { mode: 'agent', title, projectPath });
    await host.call('session.appendMessage', { sessionId: session.id, message: {
      id: 'install-fixture', role: 'user', content: title, createdAt: new Date().toISOString(),
    } });
    return session.id;
  } finally {
    await host.stop();
  }
}

export async function withDesktop(run) {
  assertDesktopBuild();
  const { appDir, electronBinary } = resolveElectronBinary();
  assert(isAbsolute(process.env.PI_SCRATCH_DIR ?? ''), 'PI_SCRATCH_DIR must be absolute');
  const root = mkdtempSync(join(realpathSync(process.env.PI_SCRATCH_DIR), 'studio-install-'));
  const desktop = join(root, 'desktop');
  const workspace = join(root, 'workspace');
  const profile = join(root, 'profile');
  let app, tail = '';
  const log = chunk => { tail = (tail + chunk).slice(-6000); };
  try {
    const env = environment(root, desktop);
    for (const dir of [workspace, profile, env.HOME, env.APPDATA, env.LOCALAPPDATA, env.TMP,
      env.PI_DESKTOP_DATA_DIR, env.PI_DESKTOP_BUILTIN_PLUGINS_DIR]) mkdirSync(dir, { recursive: true });
    for (const file of ['package.json', 'out']) cpSync(join(appDir, file), join(desktop, file), { recursive: true });
    symlinkSync(realpathSync(join(appDir, 'node_modules')), join(desktop, 'node_modules'), 'junction');
    // Resolve workspace-hoisted production dependencies exactly as in the host worktree.
    symlinkSync(realpathSync(join(appDir, '../../node_modules')), join(root, 'node_modules'), 'junction');
    symlinkSync(join(appDir, '../../packages/agent-runtime'), join(root, 'agent-runtime'), 'junction');
    const sessionId = await seed(env, workspace);
    app = await _electron.launch({ executablePath: electronBinary, cwd: desktop,
      args: [...isolatedWindowArgs(profile), '.'], env, timeout: 60_000 });
    app.process().stdout?.on('data', log);
    app.process().stderr?.on('data', log);
    app.context().on('weberror', error => log(`\n${error.error().stack}\n`));
    let page;
    await expect.poll(async () => {
      for (const candidate of app.windows()) {
        if (await candidate.evaluate(() => typeof window.__PI_DESKTOP__?.selectSession === 'function').catch(() => false)) {
          page = candidate;
          return true;
        }
      }
      return false;
    }, { timeout: 45_000, message: 'isolated desktop shell' }).toBe(true);
    page.setDefaultTimeout(20_000);
    await page.locator('.app-shell:not(.app-shell-boot):not(.is-booting)').waitFor();
    const select = () => page.evaluate(id => {
      window.__PI_DESKTOP__.skipStartupOverlays();
      return window.__PI_DESKTOP__.selectSession(id);
    }, sessionId);
    await select();
    await page.keyboard.press('Escape');
    const invoke = (channel, ...args) => page.evaluate(async ([name, params]) => {
      const bridge = window.piDesktop;
      const result = await bridge.invoke(bridge.channels.invoke[name], ...params);
      if (!result.ok) throw Error(`${name}: ${result.error.message}`);
      return result.data;
    }, [channel, args]);
    await run({ app, page, root, workspace, data: env.PI_DESKTOP_DATA_DIR, invoke, select });
  } catch (error) {
    if (tail) console.error(tail);
    throw error;
  } finally {
    try {
      if (app && app.process().exitCode === null && app.process().signalCode === null) {
        const child = app.process();
        const exited = new Promise(resolve => child.once('exit', resolve));
        const kill = setTimeout(() => child.kill('SIGKILL'), 8000);
        try { await Promise.race([app.close(), exited]); } finally { await exited; clearTimeout(kill); }
      }
    } finally {
      if (process.env.E2E_KEEP_ARTIFACTS === '1') console.error(`Studio artifacts: ${root}`);
      else await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  }
}

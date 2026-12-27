// From the built plugin root: node scripts/electron/projects.mjs
import { once } from 'node:events';
import { join } from 'node:path';
import { _electron, expect } from '@playwright/test';
import { isolatedWindowArgs, resolveElectronBinary } from '../../../host-design-studio/scripts/e2e/boot.mjs';
import { bootStudio, openStudio } from './boot.mjs';
import { homeProjects } from './projects-home.mjs';
import { history } from './projects-history.mjs';
import { roots, untrusted } from './projects-roots.mjs';
import { interrupt } from './projects-recovery.mjs';

async function maximize(page) {
  const toggle = page.locator('.work-panel-maximize');
  if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
}

async function stop(app) {
  const child = app.process();
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exit = once(child, 'exit');
  const timer = setTimeout(() => child.kill('SIGKILL'), 8000);
  try { await Promise.race([app.close(), exit]); } finally { await exit; clearTimeout(timer); }
}

const run = await bootStudio();
let second, tail = '';
try {
  const entry = run.studio.url().split(/[?#]/)[0];
  console.log('Isolated runtime:', await run.app.evaluate(() => ({ electron: process.versions.electron, chrome: process.versions.chrome })));
  await maximize(run.page);
  const checkHome = await homeProjects(run);
  console.log('PASS DS-20/10: blank creation, validation, rename, copy, search, archive, restore and non-destructive removal');
  await history(run);
  console.log('PASS DS-06/09/10: migration, offline HTML, named comparisons, single-page restore/undo, protected assets, damaged page isolation');
  const checkRoots = await roots(run);
  const checkInput = await untrusted(run);
  console.log('PASS DS-07/08: drag undo/redo, concurrent element merge, source draft and same-field conflict');
  const checkRecovery = await interrupt(run);

  // Do not reseed the session or mutate preferences. bootStudio owns the scratch
  // tree until both app processes have exited, including on assertion failures.
  await stop(run.app);
  const { electronBinary, appDir } = resolveElectronBinary();
  second = await _electron.launch({ executablePath: electronBinary, cwd: appDir,
    args: [...isolatedWindowArgs(join(run.runRoot, 'profile')), '.'], env: run.env, timeout: 60_000 });
  const log = chunk => { tail = (tail + chunk).slice(-12_000); };
  second.process().stdout?.on('data', log);
  second.process().stderr?.on('data', log);
  const restarted = { ...run, app: second, ...await openStudio(second, run.sessionId, entry) };
  await expect(restarted.studio.getByTestId('new-project')).toBeVisible();
  await maximize(restarted.page);
  await checkHome(restarted);
  console.log('PASS DS-11: independent tabs, clipboard copy, zoom, source cursors and unchanged delivery files across restart');
  await checkRoots(restarted);
  checkInput();
  console.log('PASS DS-03/50: directory isolation, invalidated grant, fresh authorization and untrusted import with intact originals');
  await checkRecovery(restarted);
  console.log('PASS DS-08/50: interrupted writer, authorized recovery, idempotent reopen, two further saves and full reload');
} catch (error) {
  if (run.logs()) console.error(run.logs());
  if (tail) console.error(tail);
  throw error;
} finally {
  try { if (second) await stop(second); } finally { await run.close(); }
}

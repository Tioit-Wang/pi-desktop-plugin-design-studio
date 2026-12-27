import assert from 'node:assert/strict';
import { existsSync, readFileSync, watch } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { legacy } from './projects-history.mjs';
import { frameFile, index, json, text, tree, verifyFiles, workbench } from './projects-ui.mjs';

// DS-08/50: interrupt the real utility process after the durable prepare, never
// manufacture a lock, journal or staged file. A missed commit window is a failure.
export async function interrupt(run) {
  const w = workbench(run);
  const dir = join(run.runRoot, '中断恢复'), name = '中断恢复';
  // Many small assets make the publication window observable even on fast disks.
  const assets = Array.from({ length: 128 }, (_, i) => ({ id: `icon-${i}`, name: `icon-${i}.svg`, kind: 'svg',
    data: 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${i + 1}" height="1"/>`) }));
  legacy(dir, 'interrupted', name, assets);
  const old = text(join(dir, 'project.json'));
  await w.pick(dir);
  await w.opened(name);
  await expect(w.sheet.locator('h2')).toHaveText('欢迎登录');
  const workers = await run.app.evaluate(({ app }) => app.getAppMetrics().filter(m =>
    m.type === 'Utility' && [m.name, m.serviceName].includes('pi-plugin-pi.design.studio')).map(m => m.pid));
  assert.equal(workers.length, 1, 'Require exactly one Studio utility process in this isolated Electron instance');
  const journal = join(dir, '.ds-pending.json'), lock = join(dir, '.ds-lock');
  assert(!existsSync(journal));
  let stopped = false, failure;
  const watcher = watch(dir, (_event, file) => {
    if (stopped || failure || file !== '.ds-pending.json' || !existsSync(journal)) return;
    try {
      // The identified child must itself own this transaction before termination.
      assert.equal(text(lock), String(workers[0]));
      process.kill(workers[0], 'SIGKILL');
      stopped = true;
    } catch (error) { failure = error; }
  });
  try {
    await w.ui('add-text').click();
    await expect.poll(() => { if (failure) throw failure; return stopped; }, {
      timeout: 15_000, message: 'Expected the real writer to publish a recovery journal',
    }).toBe(true);
  } finally { watcher.close(); }
  await expect.poll(() => run.app.evaluate(({ app }, pid) => app.getAppMetrics().some(m => m.pid === pid), workers[0])).toBe(false);
  assert.equal(text(join(dir, 'project.json')), old, 'index was already committed: interruption not proven');
  assert.equal(text(lock), String(workers[0]));
  const { entries } = json(journal);
  assert.equal(entries.at(-1).path, 'project.json');
  const expected = new Map(entries.map(e => [e.path, Buffer.from(e.content, 'base64')]));
  assert.match(expected.get('frames/login/index.html').toString(), /双击编辑文字/);
  assert.equal(JSON.parse(expected.get('project.json')).revision, 1);
  const interrupted = tree(dir);
  return async restarted => {
    const next = workbench(restarted);
    await expect(next.card(name)).toHaveCount(0);
    assert(existsSync(journal), 'external root must not be replayed without a new grant');
    assert.deepEqual(tree(dir), interrupted, 'restart must leave the entire ungranted transaction intact');
    await next.pick(dir);
    await next.opened(name);
    await expect(next.toast).toContainText('已恢复中断的工程写入');
    await expect(next.sheet.locator('p')).toHaveCount(2);
    await expect(next.sheet.getByText('双击编辑文字', { exact: true })).toHaveCount(1);
    for (const [path, bytes] of expected) {
      assert.deepEqual(readFileSync(join(dir, path)), bytes, `replayed ${path}`);
    }
    const recovered = verifyFiles(dir);
    assert.equal(recovered.assets.length, assets.length + 1);
    assert.equal(recovered.id, 'interrupted');
    const originals = JSON.parse(old).assets;
    assert.deepEqual(recovered.assets.map(({ id, kind, name }) => ({ id, kind, name })),
      originals.map(({ id, kind, name }) => ({ id, kind, name })));
    for (const { id, data } of originals) {
      assert.equal(text(join(dir, 'assets', `${id}.svg`)), decodeURIComponent(data.split(',')[1]), `original asset ${id}`);
    }
    await expect(next.sheet.getByAltText('徽标')).toHaveJSProperty('naturalWidth', 45);
    assert.match(text(frameFile(dir, 'detail')), /详情/);
    const committed = tree(dir);
    const leftovers = Object.keys(committed).filter(path => /^\.ds-.*\.tmp$/.test(path));
    await next.home();
    await next.forget(name);
    assert(!existsSync(lock));
    await next.studio.reload();
    await next.ui('new-project').waitFor();
    await expect(next.card(name)).toHaveCount(0);
    await next.pick(dir);
    await next.opened(name);
    await expect(next.sheet.getByText('双击编辑文字', { exact: true })).toHaveCount(1);
    assert.equal(index(dir).revision, 1);
    assert.deepEqual(tree(dir), committed, 'reopening must not apply the edit twice');
    assert.deepEqual(leftovers, [], 'DS-50: orphan staging files must not remain after recovery');

    // Two more saves on different frames must extend the recovered revision, not
    // reuse the interrupted draft or discard the first edit on the next reload.
    await next.select('login');
    await next.ui('add-element').click();
    await next.ui('insert-input').click();
    await next.saved();
    const afterLogin = verifyFiles(dir);
    assert.equal(afterLogin.revision, 2);
    assert.match(text(frameFile(dir, 'login')), /<input/);
    await next.select('detail');
    await next.ui('add-element').click();
    await next.ui('insert-button').click();
    await next.saved();
    const afterDetail = verifyFiles(dir);
    assert.equal(afterDetail.revision, 3);
    const changes = (a, b) => Object.keys(b.checksums).filter(path => a.checksums[path] !== b.checksums[path]);
    assert.deepEqual(changes(recovered, afterLogin), ['frames/login/index.html']);
    assert.deepEqual(changes(afterLogin, afterDetail), ['frames/detail/index.html']);
    assert.deepEqual(afterDetail.assets, recovered.assets);
    const edited = tree(dir);
    await next.home();
    await next.forget(name);
    await next.studio.reload();
    await next.ui('new-project').waitFor();
    await next.pick(dir);
    await next.opened(name);
    await next.select('login');
    await expect(next.sheet.locator('input')).toHaveCount(1);
    await expect(next.sheet.locator('p')).toHaveText(['请使用账号', '双击编辑文字']);
    await next.select('detail');
    await expect(next.sheet.locator('button')).toHaveText('登录');
    assert.deepEqual(tree(dir), edited, 'a fresh open must retain both saves without replaying either');
    await next.home();
  };
}

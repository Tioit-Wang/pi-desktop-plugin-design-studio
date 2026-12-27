import { expect } from '@playwright/test';
import { bootStudio } from './boot.mjs';

const run = await bootStudio();
try {
  const { studio } = run;
  const ui = id => studio.getByTestId(id);
  const name = 'Studio Electron Smoke';
  await ui('new-project').click();
  await ui('project-name').fill(name);
  await expect(ui('create-project')).toBeEnabled();
  await ui('create-project').click();
  const stage = ui('board-stage');
  await expect(stage).toBeVisible();

  // A blank project starts with one artboard. Inspect its real sandboxed document.
  const frame = stage.frameLocator('iframe').first();
  const elements = frame.locator('[data-ds-id]');
  const ids = () => elements.evaluateAll(nodes => nodes.map(node => node.dataset.dsId));
  await frame.locator('body').waitFor({ state: 'attached' });
  const initial = await ids();
  await ui('add-text').click();
  await expect.poll(async () => (await ids()).length).toBeGreaterThan(initial.length);
  await expect(ui('undo')).toBeEnabled();
  await ui('undo').click();
  await expect.poll(ids).toEqual(initial);

  // Save a nonempty edit so reopening an untouched project cannot pass.
  await ui('add-text').click();
  await expect.poll(async () => (await ids()).length).toBeGreaterThan(initial.length);
  const saved = await ids();
  await expect(ui('save')).toBeEnabled();
  await ui('save').click();
  await ui('home').click();
  await expect(stage).toBeHidden();
  await expect(ui('new-project')).toBeVisible();
  await ui('project-card').getByText(name, { exact: true }).click();
  await expect(stage).toBeVisible();
  await expect.poll(ids).toEqual(saved);
} catch (error) {
  if (run.logs()) console.error(run.logs());
  throw error;
} finally {
  await run.close();
}
console.log('PASS DS-01/20/51: bundled Studio, create, edit, undo, save and reopen');

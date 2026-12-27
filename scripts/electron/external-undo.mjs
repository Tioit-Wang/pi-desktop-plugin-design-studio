import assert from 'node:assert/strict';
import {join} from 'node:path';
import {writeFileSync,readFileSync} from 'node:fs';
import {expect} from '@playwright/test';
import {bootStudio} from './boot.mjs';
import {workbench,board,frameFile,index} from './projects-ui.mjs';

const run=await bootStudio();
try {
  const w=workbench(run), name='未命名撤销回归';
  await w.create(name,'workspace');
  const root=join(run.projectPath,'design-studio',name);
  const path=frameFile(root,board(root).frames[0].id);
  const html=()=>readFileSync(path,'utf8');
  const original=html();
  const p=w.sheet.locator('p');
  for(let i=0;i<5;i++){
    const revision=index(root).revision;
    await w.ui('add-text').click();await w.saved();
    await expect(p).toHaveText('双击编辑文字');
    assert.equal(index(root).revision,revision+1);
    const inserted=html(),text=`外部替换 ${i}`;
    writeFileSync(path,inserted.replace('双击编辑文字',text));
    await expect(p).toHaveText(text);
    await w.ui('undo').click();await w.saved();
    assert.equal(html(),inserted);
    // Require the next editor event roundtrip to have completed before the
    // next click: the regression is an extra history entry on save echo.
    await w.ui('history').click();
    await expect(w.ui('history-close')).toBeVisible();
    await w.ui('history-close').click();
    await w.ui('undo').click();await w.saved();
    await expect(p).toHaveCount(0);assert.equal(html(),original);
    await expect(w.ui('undo')).toBeDisabled();
    await w.ui('redo').click();await w.saved();assert.equal(html(),inserted);
    await w.ui('redo').click();await w.saved();assert(html().includes(text));
    await w.ui('undo').click();await w.saved();await w.ui('undo').click();await w.saved();
    assert.equal(html(),original);
    assert.equal(index(root).revision,revision+7);
  }
  console.log('PASS DS-07/08: 5 uncheckpointed external edits, undo/redo and exact original disk HTML after 35 commits');
} finally {await run.close()}

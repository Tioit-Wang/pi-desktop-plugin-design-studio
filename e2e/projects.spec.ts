import { test, expect } from '@playwright/test'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { cp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeFrame, makeProject } from '../src/model'
import { saveProject, loadProject, watchProject, createSnapshot, nameSnapshot, restoreSnapshot, cleanupSnapshots } from '../plugin/projects/index'

// This is the open-file delivery path, not an Electron permission/UI test.
// Chromium opens the real migrated HTML directly, without Vite or state injection.
test('DS-03 DS-06 DS-08 DS-09 DS-10 迁移离线工程、外改冲突、命名历史与单页恢复', async ({ page }) => {
  const temp = mkdtempSync(join(realpathSync(process.env.PI_SCRATCH_DIR || tmpdir()), 'ds-offline-'))
  const a = join(temp,'A'), b = join(temp,'移动后'), history = join(temp,'history')
  const source = join(b,'frames/login/index.html')
  const url = pathToFileURL(source).href
  let close: (() => void) | undefined
  try {
    const p = makeProject('离线')
    const data = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="45" height="30"><rect width="45" height="30" fill="teal"/></svg>')
    p.assets.push({id:'logo',name:'徽标',kind:'svg',data})
    p.boards[0].frames.push({...makeFrame('登录', `<meta charset="utf-8"><h1>登录</h1><img alt="徽标" src="${data}"><details><summary>说明</summary><p>离线可用</p></details>`),id:'login'},
      {...makeFrame('详情','<meta charset="utf-8"><h1>详情</h1>'),id:'detail'})
    await saveProject(a,p)
    await cp(a,b,{recursive:true})
    rmSync(a,{recursive:true})
    await page.goto(url)
    await expect(page.getByRole('heading')).toHaveText('登录')
    await expect(page.getByAltText('徽标')).toHaveJSProperty('naturalWidth',45)
    await page.getByText('说明').click()
    await expect(page.getByText('离线可用')).toBeVisible()
    const initial = await loadProject(b)
    const version = await createSnapshot(history,initial)
    await nameSnapshot(history,version.id,'登录初稿')
    let events = 0
    close = watchProject(b, () => events++)
    writeFileSync(source,'<meta charset="utf-8"><h1>外部修改</h1>')
    await expect.poll(() => events).toBeGreaterThan(0)
    await expect(saveProject(b,{...initial, revision:1},0)).rejects.toThrow(/conflict/)
    await page.reload()
    await expect(page.getByRole('heading')).toHaveText('外部修改')
    const external = await loadProject(b)
    external.boards[0].frames[1].html = '<meta charset="utf-8"><h1>保留的修改</h1>'
    await createSnapshot(history,external,{kind:'trash'})
    await cleanupSnapshots(history,0)
    const restored = await restoreSnapshot(history,version.id,external,'login')
    await saveProject(b,restored,0)
    await page.reload()
    await expect(page.getByAltText('徽标')).toHaveJSProperty('naturalWidth',45)
    await page.goto(pathToFileURL(join(b,'frames/detail/index.html')).href)
    await expect(page.getByRole('heading')).toHaveText('保留的修改')
    expect(await loadProject(b)).toEqual(restored)
  } finally {
    close?.()
    rmSync(temp,{recursive:true,force:true,maxRetries:3})
  }
})

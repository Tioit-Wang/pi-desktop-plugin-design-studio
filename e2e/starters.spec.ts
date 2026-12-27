import {test,expect,type Page} from '@playwright/test'
import {pathToFileURL} from 'node:url'
import {blankProject} from '../src/workspace/home/projects'

const names=['企业落地页','手机软件（手机参考）','企业中台']
const cards=(page:Page)=>page.locator('[data-testid="project-card"][data-demo="true"]')
const demo=(page:Page,id:string)=>page.locator(`[data-project-id="demo-${id}"]`)
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})

async function ready(page:Page) {
  await expect(page.getByTestId('new-project')).toBeVisible()
  await expect(cards(page).locator('strong')).toHaveText(names)
  await expect(page.locator('.dsh-home main')).toBeVisible()
}

test('示例首次启动：同源两窗口竞争只保存三份，编辑和移除后不重置', async({page,context})=>{
  const peer=await context.newPage()
  await Promise.all([page.goto('/'),peer.goto('/')])
  await Promise.all([ready(page),ready(peer)])
  await peer.close()
  await demo(page,'landing').getByRole('button',{name:'项目操作'}).click()
  await button(page,'重命名').click()
  await page.getByTestId('project-name').fill('客户网站 · 已编辑')
  await page.getByTestId('save-name').click()
  await expect(demo(page,'landing').locator('strong')).toHaveText('客户网站 · 已编辑')
  await demo(page,'admin').getByRole('button',{name:'项目操作'}).click()
  await button(page,'从列表移除').click();await button(page,'确认移除').click()
  await expect(demo(page,'admin')).toHaveCount(0)
  await demo(page,'mobile').getByRole('button',{name:'项目操作'}).click()
  await button(page,'删除项目').click();await button(page,'移入回收站').click()
  await expect(cards(page)).toHaveCount(1)
  await button(page,'打开 客户网站 · 已编辑').click()
  const nodes=page.locator('.dsb-frame[data-level="Active"]').frameLocator('iframe').locator('p').filter({hasText:'双击编辑文字'})
  await page.getByTestId('add-text').click();await expect(nodes).toHaveCount(1)
  await page.getByTestId('save').click();await expect(page.locator('.ws-save')).toHaveText('已保存')
  await page.reload()
  await expect(cards(page).locator('strong')).toHaveText(['客户网站 · 已编辑'])
  await button(page,'回收站').click()
  await expect(cards(page).locator('strong')).toHaveText([names[1]])
  await demo(page,'mobile').getByRole('button',{name:'恢复项目',exact:true}).click()
  await button(page,'我的项目').click();await expect(cards(page)).toHaveCount(2)
  await button(page,'打开 客户网站 · 已编辑').click();await expect(nodes).toHaveCount(1)
})

test('窄屏首页：滚轮抵达第三个示例，宽屏三列、列表和搜索切换不丢卡片',async({page})=>{
  await page.goto('/');await ready(page)
  const positions=await cards(page).evaluateAll(els=>els.map(e=>(e as HTMLElement).offsetTop))
  expect(new Set(positions).size).toBe(1)
  await page.setViewportSize({width:360,height:650})
  const main=page.locator('.dsh-home main')
  await expect.poll(()=>main.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeGreaterThan(0)
  const delta=await demo(page,'admin').locator('strong').evaluate(n=>n.getBoundingClientRect().top-innerHeight/2)
  await main.hover();await page.mouse.wheel(0,delta)
  await expect.poll(()=>main.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
  await expect(demo(page,'admin').locator('strong')).toBeInViewport()
  await page.screenshot({path:'docs/reports/overview/chrome-narrow.png',animations:'disabled'})
  expect(await page.locator('html,body,.dsh-home,.dsh-home main').evaluateAll(nodes=>nodes.map(n=>n.scrollWidth-n.clientWidth))).toEqual([0,0,0,0])
  await button(page,'列表视图').click()
  await page.getByRole('searchbox').fill('企业')
  await expect(cards(page).locator('strong')).toHaveText([names[0],names[2]])
  await button(page,'打开 企业中台').click();await expect(page.getByTestId('board-stage')).toBeVisible()
})

for (const [index,entry] of ['lp-start','mb-start','ad-start'].entries()) {
  test(`${names[index]}：从真实项目卡打开，切换画板和流程，独立下载原型离线播放`,async({page,context},info)=>{
    await page.goto('/');await ready(page)
    await button(page,'打开 '+names[index]).click()
    const board=page.getByLabel('当前画板',{exact:true})
    expect(await board.locator('option').count()).toBeGreaterThanOrEqual(2)
    const first=await board.inputValue()
    await board.selectOption({index:1});await expect(board).not.toHaveValue(first)
    await board.selectOption(first)
    await page.getByTestId('mode-preview').click()
    const flow=page.getByLabel('预览流程')
    expect(await flow.locator('option').count()).toBeGreaterThanOrEqual(2)
    const original=await flow.inputValue()
    await flow.selectOption({index:1});await expect(flow).not.toHaveValue(original)
    await flow.selectOption(original)
    await expect(page.locator('.dsp-layer iframe').first().contentFrame().locator(`[data-ds-id="${entry}"]`)).toBeVisible()
    await button(page,'返回设计').click()
    await page.getByTestId('export').click()
    await page.getByTestId('exchange-format').selectOption('prototype')
    const downloaded=page.waitForEvent('download')
    await page.getByTestId('exchange-download').click()
    const file=info.outputPath('demo.html')
    await (await downloaded).saveAs(file)
    const offline=await context.browser()!.newContext({offline:true,viewport:{width:1600,height:1000}})
    try {
      const viewer=await offline.newPage()
      const requests:string[]=[]
      viewer.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url())})
      await viewer.goto(pathToFileURL(file).href)
      const target=viewer.locator('.dsp-layer iframe').first().contentFrame().locator(`[data-ds-id="${entry}"]`)
      await expect(target).toBeVisible()
      const art=viewer.locator('.dsp-layer iframe').first().contentFrame().locator('img[src^="data:image/webp"]')
      await expect.poll(()=>art.count()).toBeGreaterThanOrEqual(3)
      const pixels=await art.evaluateAll(async nodes=>Promise.all(nodes.map(async n=>{
        const image=n as HTMLImageElement
        await image.decode()
        const bounds=image.getBoundingClientRect()
        return {width:image.naturalWidth,height:image.naturalHeight,visible:bounds.width>0 && bounds.height>0,alt:image.alt}
      })))
      expect(pixels.every(p=>p.width>=120 && p.height>=120 && p.visible && p.alt.trim())).toBe(true)
      await target.click()
      await expect(viewer.getByRole('button',{name:'返回上页'})).toBeEnabled()
      await viewer.getByRole('button',{name:'重新开始'}).click()
      await expect(target).toBeVisible()
      expect(requests).toEqual([])
    } finally {await offline.close()}
  })
}

test('旧版 v1 数据库升级：同名用户工程和损坏记录原样保留，示例只创建一次',async({page})=>{
  // A static response on the app origin, without running the new editor before migration.
  await page.goto('/src/model.ts')
  const project=blankProject('企业中台')
  project.revision=12
  project.boards[0].frames[0].html='<main data-ds-id="old-main"><h1 data-ds-id="old-title">我的旧订单</h1></main>'
  const legacy={project,entries:[],mode:'design',selection:{boardId:project.boards[0].id,frameId:project.boards[0].frames[0].id}}
  await page.evaluate(sheet=>new Promise<void>((resolve,reject)=>{
    const req=indexedDB.open('pi.design.studio.local',1)
    req.onupgradeneeded=()=>{
      const store=req.result.createObjectStore('sheets')
      store.add(sheet,sheet.project.id);store.add({incomplete:true},'broken')
    }
    req.onsuccess=()=>{req.result.close();resolve()};req.onerror=()=>reject(req.error)
  }),legacy)
  await page.goto('/');await ready(page)
  await expect(page.getByTestId('project-card').locator('strong')).toHaveText([project.name,...names])
  await page.locator(`[data-project-id="${project.id}"]`).getByRole('button',{name:'打开 企业中台'}).click()
  await expect(page.locator('.dsb-frame[data-level="Active"]').frameLocator('iframe').locator('h1')).toHaveText('我的旧订单')
  await page.reload();await ready(page)
  const disk=await page.evaluate(()=>new Promise<unknown[]>((resolve,reject)=>{
    const req=indexedDB.open('pi.design.studio.local')
    req.onsuccess=()=>{
      const read=req.result.transaction('sheets').objectStore('sheets').getAll()
      read.onsuccess=()=>{req.result.close();resolve(read.result)};read.onerror=()=>reject(read.error)
    };req.onerror=()=>reject(req.error)
  }))
  expect(disk).toHaveLength(5);expect(disk).toContainEqual(legacy);expect(disk).toContainEqual({incomplete:true})
})

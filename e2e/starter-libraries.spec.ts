import {test,expect,type FrameLocator,type Page} from '@playwright/test'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

type Starter = {
  key:string
  name:string
  frame:string
  instance:string
  component:string
  library:string
  previewFlow:string
  newText:string
  destination:string
  destinationMarker:string
  kitFlow:string
  kitNext:string
  kitPrev:string
  kitTry:string
}

const starters: Starter[] = [
  {
    key:'landing', name:'企业落地页', frame:'lp-home', instance:'lp-start',
    component:'kit-shadcn-button', library:'shadcn/ui', previewFlow:'lp-flow-tour',
    newText:'立即预约现场演示', destination:'lp-book', destinationMarker:'lp-book-form',
    kitFlow:'lp-flow-kits', kitNext:'lp-kit-next', kitPrev:'lp-kit-prev', kitTry:'lp-kit-try',
  },
  {
    key:'admin', name:'企业中台', frame:'ad-f-overview', instance:'ad-start',
    component:'kit-antd-button', library:'Ant Design', previewFlow:'ad-flow-main',
    newText:'开始处理今日审核', destination:'ad-f-orders', destinationMarker:'ad-tab-all',
    kitFlow:'ad-flow-kits', kitNext:'ad-kit-next', kitPrev:'ad-kit-prev', kitTry:'ad-kit-try',
  },
]

const homeReady = async (page:Page) => {
  await expect(page.getByTestId('new-project')).toBeVisible()
  await expect(page.locator('.dsh-home main')).toBeVisible()
}
const openStarter = async (page:Page, name:string) => {
  await page.getByRole('button',{name:'打开 '+name,exact:true}).click()
  await expect(page.getByTestId('board-stage')).toBeVisible()
}
const designFrame = (page:Page, frameId:string) => page.getByTestId(`frame-${frameId}`).frameLocator('iframe')
const peers = (frame:FrameLocator, targetId:string) =>
  frame.locator('[data-ds-component]').evaluateAll((nodes,target) => nodes
    .filter(node => node.getAttribute('data-ds-id') !== target)
    .map(node => ({
      id:node.getAttribute('data-ds-id'),
      component:node.getAttribute('data-ds-component'),
      overrides:node.getAttribute('data-ds-overrides'),
      text:(node.textContent || '').trim(),
    })), targetId)

async function expectEditedInstance(page:Page, spec:Starter, newText:string) {
  const frame = designFrame(page, spec.frame)
  const target = frame.locator(`[data-ds-id="${spec.instance}"]`)
  await expect(target).toHaveText(newText)
  await expect(target).toHaveAttribute('data-ds-component', spec.component)
  const overrides = JSON.parse((await target.getAttribute('data-ds-overrides')) || '{}')
  expect(overrides).toMatchObject({ variant:'次要', values:{ text:newText } })
  await expect(target).toHaveCSS('background-color','rgb(255, 255, 255)')
  await expect(target).toHaveCSS('border-top-width','1px')
  await expect(target).toHaveCSS('border-top-style','solid')
  await expect(target).not.toHaveCSS('color','rgb(255, 255, 255)')
}

test.describe('示例库 · 企业示例首屏实例', () => {
  for (const spec of starters) {
    test(`${spec.name}：启用 ${spec.library} 库，编辑首屏 ${spec.instance} 为次要变体并跨页、保存刷新且不污染同库实例`, async({page}) => {
      await page.setViewportSize({width:1800,height:1100})
      await page.goto('/')
      await homeReady(page)
      await openStarter(page, spec.name)
      const frame = designFrame(page, spec.frame)
      const target = frame.locator(`[data-ds-id="${spec.instance}"]`)
      await expect(target).toBeVisible()
      const before = await peers(frame, spec.instance)
      expect(before.length).toBeGreaterThan(0)

      // 从真实图层树选中已有首屏实例，再打开资源 → 组件。
      await page.getByTestId(`layer-${spec.instance}`).click()
      await page.getByTestId('resources').click()
      const panel = page.getByTestId('components-panel')
      await expect(panel).toBeVisible()

      // 管理库摘要与当前库按钮共同证明该库已在当前作用域启用。
      await expect(panel.locator('summary')).toContainText(spec.library)
      const details = panel.locator('details')
      if (!(await details.evaluate(node => (node as HTMLDetailsElement).open))) await panel.locator('summary').click()
      await expect(panel.getByRole('button',{name:'停用此库',exact:true})).toBeVisible()

      // 当前库和按钮组件；若面板未随选中实例自动定位，则通过真实控件选择。
      await panel.getByLabel('浏览组件库').selectOption(spec.library)
      const componentButton = panel.locator('.ds-kit-list').first().getByRole('button',{name:'按钮',exact:true})
      await expect(componentButton).toBeVisible()
      if ((await componentButton.getAttribute('aria-pressed')) !== 'true') await componentButton.click()

      await panel.getByLabel('参数 text',{exact:true}).fill(spec.newText)
      await panel.getByLabel('变体',{exact:true}).selectOption('次要')
      const apply = panel.getByRole('button',{name:/^应用(?:实例|覆盖)$/})
      await expect(apply).toBeEnabled()
      await apply.click()

      // 真实 DOM：只替换当前实例，文案与次要变体均生效，其他组件实例原样保留。
      await expectEditedInstance(page, spec, spec.newText)
      expect(await peers(frame, spec.instance)).toEqual(before)

      await page.getByTestId('save').click()
      await expect(page.locator('.ws-save')).toHaveText('已保存')

      // 预览中点击已修改的实例，真实跨画布到 lp-book / ad-f-orders。
      await page.getByTestId('mode-preview').click()
      const player = page.getByTestId('prototype-player')
      await expect(player).toBeVisible()
      const flows = page.getByLabel('预览流程')
      if (await flows.locator(`option[value="${spec.previewFlow}"]`).count()) await flows.selectOption(spec.previewFlow)
      const startFrame = page.getByTestId(`prototype-frame-${spec.frame}`)
      await expect(startFrame).toBeVisible()
      const cta = startFrame.contentFrame().locator(`[data-ds-id="${spec.instance}"]`)
      await expect(cta).toHaveText(spec.newText)
      await cta.click()
      const destination = page.getByTestId(`prototype-frame-${spec.destination}`)
      await expect(destination).toBeVisible()
      await expect(destination.contentFrame().locator(`[data-ds-id="${spec.destinationMarker}"]`)).toBeVisible()
      await page.getByRole('button',{name:'返回设计',exact:true}).click()

      // 刷新后重新从首页打开，修改和次要变体仍在，其他同库/同页实例未被波及。
      await page.reload()
      await homeReady(page)
      await openStarter(page, spec.name)
      await expectEditedInstance(page, spec, spec.newText)
      expect(await peers(designFrame(page, spec.frame), spec.instance)).toEqual(before)
    })
  }
})

async function bootstrapEvidence(frame:FrameLocator):Promise<boolean> {
  const wrappers = frame.locator('[data-ds-bs]')
  if (await wrappers.count() === 0) return false
  const sheet = frame.locator('style[data-ds-bootstrap]')
  expect(await sheet.count()).toBeGreaterThan(0)
  const license = (await sheet.first().textContent()) || ''
  expect(license).toContain('Bootstrap v5.3')
  expect(license).toContain('The Bootstrap Authors')
  expect(license).toContain('Permission is hereby granted')
  const control = wrappers.locator('.btn, .form-control, .form-check-input, .form-select, .form-range').first()
  await expect(control).toBeVisible()
  const proof = await control.evaluate(node => {
    const style = getComputedStyle(node)
    return {
      className: typeof node.className === 'string' ? node.className : node.getAttribute('class') || '',
      backgroundColor: style.backgroundColor,
      color: style.color,
      borderColor: style.borderTopColor,
      borderRadius: style.borderTopLeftRadius,
      fontSize: style.fontSize,
      appearance: style.appearance,
    }
  })
  const blue = 'rgb(13, 110, 253)'
  const classes = proof.className
  const applied = classes.includes('form-check-input') || classes.includes('form-range') ? proof.appearance === 'none'
    : classes.includes('btn-outline-primary') ? proof.color === blue || proof.borderColor === blue
    : classes.includes('btn-primary') ? proof.backgroundColor === blue
    : (classes.includes('btn') || classes.includes('form-control') || classes.includes('form-select')) &&
      proof.borderRadius === '6px' && proof.fontSize === '16px'
  expect(applied, `Bootstrap 计算样式未生效：${JSON.stringify(proof)}`).toBe(true)
  return true
}

test.describe('示例库 · 独立原型离线流程', () => {
  for (const spec of starters) {
    test(`${spec.name}：独立下载原型断网后切到 ${spec.kitFlow}，往返 A/B、进入${spec.destination}并验证真实 Bootstrap 样式与 MIT`, async({page,context},info) => {
      await page.setViewportSize({width:1800,height:1100})
      await page.goto('/')
      await homeReady(page)
      await openStarter(page, spec.name)

      await page.getByTestId('export').click()
      await page.getByTestId('exchange-format').selectOption('prototype')
      const downloaded = page.waitForEvent('download')
      await page.getByTestId('exchange-download').click()
      const download = await downloaded
      expect(await download.failure()).toBeNull()
      const file = info.outputPath(`${spec.key}-prototype.html`)
      await download.saveAs(file)

      const source = await readFile(file,'utf8')
      expect(source).toContain('The Bootstrap Authors')
      expect(source).toContain('Permission is hereby granted')

      // 独立离线上下文打开下载的 HTML，所有交互只用真实点击/选择控件。
      const offline = await context.browser()!.newContext({offline:true,viewport:{width:1800,height:1100},locale:'zh-CN'})
      try {
        const viewer = await offline.newPage()
        const requests:string[] = []
        viewer.on('request',req => { if (/^https?:/.test(req.url())) requests.push(req.url()) })
        await viewer.goto(pathToFileURL(file).href)
        await expect(viewer.getByTestId('prototype-player')).toBeVisible()

        const flow = viewer.getByLabel('预览流程')
        await expect(flow.locator(`option[value="${spec.kitFlow}"]`)).toHaveCount(1)
        await flow.selectOption(spec.kitFlow)

        // Playwright frameLocator 会在 iframe 因过渡被替换后重新解析，等待目标元素可见再点击。
        const main = () => viewer.locator('.ds-player .dsp-content > .dsp-layer:first-child > iframe').contentFrame()
        await expect(main().locator(`[data-ds-id="${spec.kitNext}"]`)).toBeVisible()
        let bootstrapped = await bootstrapEvidence(main())

        // A → B
        await main().locator(`[data-ds-id="${spec.kitNext}"]`).click()
        await expect(main().locator(`[data-ds-id="${spec.kitPrev}"]`)).toBeVisible()
        await expect(main().locator(`[data-ds-id="${spec.kitNext}"]`)).toHaveCount(0)
        bootstrapped = await bootstrapEvidence(main()) || bootstrapped

        // B → A
        await main().locator(`[data-ds-id="${spec.kitPrev}"]`).click()
        await expect(main().locator(`[data-ds-id="${spec.kitNext}"]`)).toBeVisible()
        await expect(main().locator(`[data-ds-id="${spec.kitPrev}"]`)).toHaveCount(0)

        // A → B，再从 B 进入真实预约表单 / 订单列表。
        await main().locator(`[data-ds-id="${spec.kitNext}"]`).click()
        await expect(main().locator(`[data-ds-id="${spec.kitTry}"]`)).toBeVisible()
        await main().locator(`[data-ds-id="${spec.kitTry}"]`).click()
        await expect(main().locator(`[data-ds-id="${spec.destinationMarker}"]`)).toBeVisible()
        await expect(main().locator(`[data-ds-id="${spec.kitPrev}"]`)).toHaveCount(0)

        expect(bootstrapped).toBe(true)
        expect(requests).toEqual([])
      } finally {
        await offline.close()
      }
    })
  }
})

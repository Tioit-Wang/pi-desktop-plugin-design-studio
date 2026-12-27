import {test,expect,type Locator,type Page} from '@playwright/test'

const frame = (page:Page)=>page.getByTestId('frame-home').locator('iframe')
const inside = (page:Page)=>frame(page).contentFrame()
const element = (page:Page,id:string)=>inside(page).locator(`[data-ds-id="${id}"]`)
const selection = (page:Page,id:string)=>inside(page).locator(`[data-ds-selection="${id}"]`)
async function source(page:Page,html:string) {
  await page.getByTestId('mode-source').click()
  const editor=page.getByTestId('source-editor')
  const code=editor.locator('.cm-content')
  await code.click()
  await code.press('Control+a')
  await page.keyboard.insertText(html)
  await code.press('Control+s')
  await expect(editor.locator('footer [role="status"]')).toHaveText('已同步')
  await page.getByTestId('mode-design').click()
  await expect(element(page,'hero')).toBeVisible()
  await page.getByTestId('layer-hero').click()
  await expect(selection(page,'hero')).toBeVisible()
}
// Use the real rendered zoom: a transformed iframe's client rect and local CSS
// coordinates are different coordinate systems, even when the board is at fit.
async function center(page:Page,node:Locator) {
  const bounds=await frame(page).boundingBox()
  if (!bounds) throw Error('画布不可见')
  const pos=await node.evaluate(n=>{
    const r=n.getBoundingClientRect()
    return {x:(r.left+r.width/2)/innerWidth,y:(r.top+r.height/2)/innerHeight}
  })
  return {x:bounds.x+pos.x*bounds.width,y:bounds.y+pos.y*bounds.height}
}
async function drag(page:Page,start:Locator,dx:number,dy:number) {
  const p=await center(page,start)
  await page.mouse.move(p.x,p.y)
  await page.mouse.down()
  await page.mouse.move(p.x+dx,p.y+dy,{steps:8})
  await page.mouse.up()
}

test.beforeEach(async({page})=>{await page.goto('/?sample=1')})

test('DS-18 源码加入不受信页面后仍在独立源内运行，禁用脚本、框架与网络',async({page})=>{
  const outgoing:string[]=[]
  await page.route('https://example.invalid/**',route=>{outgoing.push(route.request().url());return route.abort()})
  await source(page,`<main><h1 data-ds-id="hero">安全预览</h1><a href="https://example.invalid/go" target="_top">外链</a>
    <img src="https://example.invalid/img" onerror="document.body.textContent='错误'">
    <iframe src="https://example.invalid/sub"></iframe><script>document.body.textContent='已执行'</script></main>`)
  await expect(frame(page)).toHaveAttribute('sandbox','allow-scripts')
  await expect(element(page,'hero')).toHaveText('安全预览')
  await expect(inside(page).locator('iframe, [onerror], a[href], img[src]')).toHaveCount(0)
  await expect(inside(page).locator('script')).toHaveCount(1)
  expect(await frame(page).evaluate(n=>(n as HTMLIFrameElement).contentDocument===null)).toBe(true)
  expect(outgoing).toEqual([])
})

test('DS-19 / DS-23 / DS-30 手动选取不生成专家事件，多选与双击改字可撤销',async({page})=>{
  await page.getByTestId('layer-hero').click()
  await expect(selection(page,'hero')).toBeVisible()
  const cta=await center(page,element(page,'cta'))
  await page.keyboard.down('Shift')
  await page.mouse.click(cta.x,cta.y)
  await page.keyboard.up('Shift')
  await expect(selection(page,'hero')).toBeVisible()
  await expect(selection(page,'cta')).toBeVisible()
  await expect(inside(page).locator('[data-ds-cursor]')).toHaveCount(0)
  const title=element(page,'hero')
  const at=await center(page,title)
  await page.mouse.dblclick(at.x,at.y)
  await expect(title).toHaveAttribute('contenteditable','plaintext-only')
  await page.keyboard.insertText('新的山野 <路线>')
  await page.keyboard.press('Enter')
  await expect(title).toHaveText('新的山野 <路线>')
  await expect(title).not.toHaveAttribute('contenteditable','plaintext-only')
  await page.getByTestId('undo').click()
  await expect(title).toHaveText('发现山野')
})

test('DS-19 / DS-23 滚动后穿透嵌套目标，移动、尺寸手柄和选框仍对应实际元素',async({page})=>{
  await source(page,`<main style="height:1800px;position:relative"><h1 data-ds-id="hero">长页</h1>
    <div data-ds-id="card" style="position:absolute;top:930px;left:48px;width:180px;height:80px;background:#cef;display:block">
    <span data-ds-id="leaf" style="display:block;padding:20px">深层文字</span></div></main>`)
  const box=await frame(page).boundingBox()
  await page.mouse.move(box!.x+box!.width/2,box!.y+box!.height/2)
  await page.mouse.wheel(0,650)
  const card=element(page,'card')
  await expect.poll(()=>card.evaluate(n=>n.getBoundingClientRect().top)).toBeLessThan(700)
  const point=await center(page,element(page,'leaf'))
  await page.mouse.click(point.x,point.y)
  await expect(selection(page,'leaf')).toBeVisible()
  await page.keyboard.down('Alt')
  await page.mouse.click(point.x,point.y)
  await page.keyboard.up('Alt')
  await expect(selection(page,'card')).toBeVisible()
  await drag(page,inside(page).locator('[data-ds-handle="se"]'),32,16)
  await expect.poll(()=>card.evaluate(n=>n.getBoundingClientRect().width)).toBeGreaterThan(200)
  await expect.poll(()=>card.evaluate(n=>n.getBoundingClientRect().top)).toBeLessThan(700)
  const leaf=element(page,'leaf')
  await drag(page,leaf,20,16)
  await expect(leaf).toHaveCSS('position','relative')
  await expect(selection(page,'leaf')).toBeVisible()
  const actual=await leaf.evaluate(n=>n.getBoundingClientRect().y)
  expect(Math.abs(await selection(page,'leaf').evaluate(n=>n.getBoundingClientRect().y)-actual)).toBeLessThan(1)
})

test('DS-23 在 Flex 布局拖动改的是源顺序而不是绝对坐标',async({page})=>{
  await source(page,`<main><h1 data-ds-id="hero">布局测试</h1><div data-ds-id="row" style="display:flex;gap:12px;padding:20px">
    <button data-ds-id="first" style="width:90px;height:60px">甲</button><button data-ds-id="second" style="width:90px;height:60px">乙</button></div></main>`)
  const a=element(page,'first'), b=element(page,'second')
  const p=await center(page,a),q=await center(page,b)
  await drag(page,a,q.x-p.x+15,0)
  await expect(element(page,'row').locator('button').first()).toHaveText('乙')
  await expect(a).toHaveCSS('position','static')
  await page.getByTestId('undo').click()
  await expect(element(page,'row').locator('button').first()).toHaveText('甲')
})

test('DS-19 父侧实测事件报告可定位的溢出、对比度和坏图，忽略隐藏层',async({page})=>{
  const markup=`<main style="background:white"><h1 data-ds-id="hero">问题检查</h1>
    <p data-ds-id="pale" style="color:#eee;font-size:16px">浅色文字</p>
    <div data-ds-id="cut" style="width:40px;white-space:nowrap;overflow:hidden">超出容器的一段说明</div>
    <img data-ds-id="broken" style="width:40px;height:40px" src="data:image/png;base64,AQ==">
    <span data-ds-id="hidden" hidden style="color:white">隐藏</span></main>`
  await source(page,markup)
  async function inspectPale(){
  // Observe the public event only; the actual selection comes from a user click.
  const result=page.evaluate(()=>new Promise<{style:Record<string,string>;rect:{width:number};issues:{elementId:string;kind:string}[]}>(resolve=>{
    function read(e:Event) {
      const d=(e as CustomEvent).detail
      if (d.frameId==='home' && d.elementId==='pale') {window.removeEventListener('ds:inspect',read);resolve(d)}
    }
    window.addEventListener('ds:inspect',read)
  }))
  const p=await center(page,element(page,'pale'))
  await page.mouse.click(p.x,p.y)
  await expect(selection(page,'pale')).toBeVisible()
  return result
  }
  const report=await inspectPale()
  expect(report.style['font-size']).toBe('16px')
  expect(report.rect.width).toBeGreaterThan(0)
  expect(report.issues.map(i=>`${i.elementId}:${i.kind}`)).toEqual(expect.arrayContaining(['pale:contrast','cut:overflow','broken:image']))
  expect(report.issues.some(i=>i.elementId==='hidden')).toBe(false)
  await source(page,markup.replace('width:40px;white-space','width:320px;white-space'))
  await expect(element(page,'cut')).toHaveCSS('width','320px')
  const repaired=await inspectPale()
  expect(repaired.issues.some(i=>i.elementId==='cut' && i.kind==='overflow')).toBe(false)
  expect(repaired.issues.map(i=>`${i.elementId}:${i.kind}`)).toEqual(expect.arrayContaining(['pale:contrast','broken:image']))
})

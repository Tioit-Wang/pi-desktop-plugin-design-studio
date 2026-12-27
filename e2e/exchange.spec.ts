import {test,expect,type Page} from '@playwright/test'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {unzipSync,strFromU8} from 'fflate'

async function save(page:Page,format:string) {
  await page.getByTestId('exchange-format').selectOption(format)
  const error=page.getByTestId('exchange-export').getByRole('alert')
  const result=Promise.race([page.waitForEvent('download'),error.waitFor({state:'visible',timeout:0}).then(async()=>{throw Error(await error.innerText())})])
  const [file]=await Promise.all([result,page.getByTestId('exchange-download').click()])
  expect(await file.failure()).toBeNull()
  return file
}
async function data(page:Page,format:string) { return readFile(await (await save(page,format)).path()) }
async function openImport(page:Page) {
  if(!await page.getByTestId('import').isVisible()) await page.getByTestId('home').click()
  await page.getByTestId('import').click()
}

test('DS-45 静态目录保留相对样式和页面导航，原目录不变，脚本不执行',async({page},info)=>{
  await page.goto('/?sample=1');await openImport(page)
  const dir=info.outputPath('site');await mkdir(dir,{recursive:true})
  const html='<link rel="stylesheet" href="theme.css"><a href="z.html">进入详情</a><script>document.body.textContent="页面已执行"</script>'
  await writeFile(join(dir,'index.html'),html);await writeFile(join(dir,'theme.css'),'a{color:#f03257}')
  await writeFile(join(dir,'z.html'),'<h1>目录第二页</h1>')
  await page.getByTestId('exchange-folder').setInputFiles(dir)
  await expect(page.getByTestId('exchange-summary')).toContainText('1 条交互')
  await expect(page.getByTestId('exchange-summary')).toContainText('脚本')
  await page.getByTestId('exchange-open').click()
  await page.getByTestId('mode-preview').click()
  const frame=page.getByTestId('prototype-player').locator('iframe').first().contentFrame()
  await expect(frame.getByText('进入详情')).toHaveCSS('color','rgb(240, 50, 87)')
  await frame.getByText('进入详情').click()
  await expect(frame.getByText('目录第二页')).toBeVisible()
  expect(await readFile(join(dir,'index.html'),'utf8')).toBe(html)
})

test('DS-45 第三方格式在确认前说明转换和有损范围',async({page})=>{
  await page.goto('/?sample=1');await openImport(page)
  const samples={Figma:{document:{children:[{type:'CANVAS',children:[{type:'FRAME',name:'首页'}]}]}},Sketch:{_class:'page',layers:[{_class:'artboard',name:'首页'}]},Penpot:{objects:{a:{id:'a',type:'frame',name:'首页'}}}}
  for(const [name,sample] of Object.entries(samples)) {
    await page.getByTestId('exchange-files').setInputFiles({name:name+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sample))})
    await expect(page.getByTestId('exchange-summary')).toContainText(name+' 有损转换')
    await expect(page.getByTestId('exchange-summary')).toContainText('不保留')
  }
})

test('DS-46 倍率 PNG 实际像素、局部导出、整板 PDF 页数',async({page})=>{
  await page.goto('/?sample=1');await page.getByTestId('layer-hero').click();await page.getByTestId('export').click()
  await page.getByTestId('exchange-export').getByRole('button',{name:'2×'}).click()
  const png=await data(page,'png')
  expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual([780,1688])
  const colors=await page.evaluate(async b64=>{
    const image=new Image();image.src='data:image/png;base64,'+b64;await image.decode()
    const c=document.createElement('canvas');c.width=c.height=64
    const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0,64,64)
    return new Set(new Uint32Array(ctx.getImageData(0,0,64,64).data.buffer)).size
  },png.toString('base64'))
  expect(colors).toBeGreaterThan(3)
  await page.getByTestId('exchange-scope').selectOption('element')
  const rect=await page.getByTestId('frame-home').frameLocator('iframe').locator('h1').evaluate(el=>{
    const r=el.getBoundingClientRect();return [Math.ceil(2*r.width),Math.ceil(2*r.height)]
  })
  expect(rect[1]).toBeGreaterThan(0);expect(rect[1]).toBeLessThan(500)
  for(let i=0;i<8;i++){
    const crop=await data(page,'png')
    expect([crop.readUInt32BE(16),crop.readUInt32BE(20)]).toEqual(rect)
    await expect(page.locator('iframe[aria-hidden="true"][sandbox="allow-scripts"]')).toHaveCount(0)
  }
  await page.getByTestId('exchange-scope').selectOption('board')
  const pdf=(await data(page,'pdf')).toString('latin1')
  expect(pdf.startsWith('%PDF-')).toBeTruthy();expect(pdf.match(/\/Type\s*\/Page\b/g)?.length).toBeGreaterThanOrEqual(2)
})

test('DS-47 脱离宿主离线打开 HTML、查看器并演示，工程 ZIP 再导入',async({page,context},info)=>{
  await page.goto('/?sample=1');await page.getByTestId('export').click()
  const html=info.outputPath('index.html'),viewer=info.outputPath('viewer.html'),archive=info.outputPath('project.zip')
  await (await save(page,'html')).saveAs(html);await (await save(page,'viewer')).saveAs(viewer);await (await save(page,'project')).saveAs(archive)
  const offline=await context.newPage();await context.setOffline(true)
  try {
    await offline.goto(pathToFileURL(html).href);await expect(offline.getByText('发现山野')).toBeVisible();await expect(offline.locator('[data-ds-id="hero"]')).toHaveCount(1)
    await offline.goto(pathToFileURL(viewer).href);await expect(offline.locator('article iframe').first().contentFrame().getByText('发现山野')).toBeVisible()
    const initial=await offline.locator('output').textContent();await offline.locator('#minus').click();await expect(offline.locator('output')).not.toHaveText(initial!)
    await offline.getByRole('button',{name:'演示'}).click();await expect(offline.frameLocator('main > iframe').getByTestId('prototype-player')).toBeVisible()
    await offline.getByRole('button',{name:'返回画板'}).click();await expect(offline.locator('article').first()).toBeVisible()
  } finally {await context.setOffline(false);await offline.close()}
  await page.getByTestId('exchange-close').click();await openImport(page)
  await page.getByTestId('exchange-files').setInputFiles(archive);await expect(page.getByTestId('exchange-summary')).toContainText('张画布')
  await page.getByTestId('exchange-open').click();await expect(page.getByTestId('frame-home').locator('iframe').contentFrame().getByText('发现山野')).toBeVisible()
})

test('DS-48 固定交付基准后添加文字，只下载有关页面差异',async({page})=>{
  await page.goto('/?sample=1');await page.getByTestId('export').click();await page.getByTestId('exchange-format').selectOption('handoff')
  await page.getByTestId('exchange-pin').click()
  const ref=JSON.parse(await page.getByTestId('exchange-export').locator('textarea').inputValue())
  expect(ref.readOnly).toBeTruthy();expect(ref.frameId).toBe('home')
  const v1=unzipSync(await data(page,'handoff'));expect(v1['frames/detail.html']).toBeDefined()
  await page.getByTestId('exchange-close').click();await page.getByTestId('add-text').click();await page.getByTestId('export').click()
  const delta=unzipSync(await data(page,'diff')),manifest=JSON.parse(strFromU8(delta['handoff.json']))
  expect(manifest.baseRevision).toBe(ref.revision);expect(manifest.revision).toBeGreaterThan(ref.revision)
  expect(delta['frames/home.html']).toBeDefined();expect(delta['frames/detail.html']).toBeUndefined();expect(delta['DESIGN.md']).toBeUndefined()
})

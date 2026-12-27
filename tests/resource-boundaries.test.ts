import test from 'node:test'
import assert from 'node:assert/strict'
import {framesOf, makeProject, type Asset} from '../src/model'
import {templates} from '../src/resources/templates'
import {installed, instantiate, limit, loadShelf, pack, unpack} from '../src/resources/templates/packages'
import {mergeImages, palette, readImage, removeImage, validImage} from '../src/resources/assets/library'

const shop = () => pack(templates.find(t => t.id === 'atelier')!.create(), '器物店', '个人')
const svg = (xml: string) => 'data:image/svg+xml;base64,' + Buffer.from(xml).toString('base64')
const image: Asset = {id:'asset-red', name:'红色', kind:'svg', data:svg('<svg><rect fill="red"/></svg>')}

test('模板大小按 UTF-8 字节计算，恰好 4 MiB 可导入，多一个字节拒绝', () => {
  const raw = JSON.stringify(shop())
  const exact = raw + ' '.repeat(limit - Buffer.byteLength(raw))
  assert.ok(exact.length < limit)
  assert.equal(unpack(exact).name, '器物店')
  assert.throws(() => unpack(exact + ' '), /模板超过 4 MB/)
})

test('模板元数据允许 200 字符，拒绝超长来源', () => {
  const b = {...shop(), source:'甲'.repeat(200)}
  assert.equal(unpack(JSON.stringify(b)).source, b.source)
  assert.throws(() => unpack(JSON.stringify({...b, source:b.source + '乙'})), /来源/)
})

test('发行号需为正安全整数，不能截断小数或不精确整数', () => {
  const b = shop()
  for (const release of [0, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => unpack(JSON.stringify({...b, release})), /不兼容的模板版本/)
  }
})

test('工程版本单独校验，不因外层模板版本兼容而放行', () => {
  const b = shop()
  const files = {'project.json':{...b.files['project.json'], version:2}}
  assert.throws(() => unpack(JSON.stringify({...b, files})), /不兼容的工程版本/)
})

test('流程起始画布失效时拒绝模板，即使所有跳转目标仍在', () => {
  const b = shop()
  b.files['project.json'].flows[0].start = 'gone'
  assert.throws(() => unpack(JSON.stringify(b)), /原型目标画布/)
})

test('模板禁止引用未嵌入的外部素材', () => {
  const b = shop()
  b.files['project.json'].assets.push({...image, data:'https://example.invalid/a.svg'})
  assert.throws(() => unpack(JSON.stringify(b)), /素材必须嵌入模板/)
})

test('模板库区分初次使用、损坏容器及单条损坏记录', () => {
  assert.deepEqual(loadShelf(null), [])
  assert.throws(() => loadShelf('{}'), /模板库损坏/)
  const b = shop()
  assert.throws(() => loadShelf(JSON.stringify([b, {...b, name:' '} ])), /有效名称/)
})

test('同名不同编号模板并存，同编号更新不改变传入列表', () => {
  const a = shop(), b = shop(), list = [a, b]
  const next = {...b, release:2}
  assert.deepEqual(installed(list, next), [next, a])
  assert.deepEqual(list.map(x => x.release), [1, 1])
})

test('两份模板副本各自重建变体组但保留组内关系及局部热点', () => {
  const b = shop(), project = b.files['project.json']
  const [a, c] = framesOf(project)
  a.variantGroup = c.variantGroup = 'group-a'
  const first = instantiate(b), second = instantiate(b)
  const [x, y] = framesOf(first)
  assert.ok(x.variantGroup && x.variantGroup !== 'group-a')
  assert.equal(x.variantGroup, y.variantGroup)
  assert.notEqual(x.variantGroup, framesOf(second)[0].variantGroup)
  assert.deepEqual(first.links.map(l => l.elementId), project.links.map(l => l.elementId))
})

test('SVG 接受本地渐变引用及 UTF-8 声明，拒绝额外根节点', () => {
  const xml = '<?xml version="1.0" encoding="UTF-8"?><svg><defs><linearGradient id="g"/></defs><rect fill="url(#g)"/></svg>'
  assert.ok(validImage(svg(xml)))
  assert.equal(validImage(svg(xml + '<svg></svg>')), false)
})

test('SVG 解码后的 1000000 字节上限独立于文件上传上限', () => {
  const xml = '<svg>' + ' '.repeat(1000000 - '<svg></svg>'.length) + '</svg>'
  assert.ok(validImage(svg(xml)))
  assert.equal(validImage(svg(xml + ' ')), false)
})

test('单图超过 8 MiB 时在读取和解码前失败', async () => {
  const file = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'large.png')
  await assert.rejects(readImage(file), /单图限 8 MB/)
})

test('同一标识不同内容不应覆盖已有图片', () => {
  const list = [structuredClone(image)]
  assert.throws(() => mergeImages(list, [{...image, data:svg('<svg><circle/></svg>')}]), /标识冲突/)
  assert.deepEqual(list, [image])
})

test('删除时校验快照内容，旧记录不能删除已替换的同编号图片', () => {
  const p = makeProject('替换')
  const current = {...image, data:svg('<svg><path/></svg>')}
  p.assets.push(current)
  assert.throws(() => removeImage(p, image), /素材已变化/)
  assert.deepEqual(p.assets, [current])
})

test('主色采样保留 alpha 128、排除 127，最多返回六组颜色', () => {
  const pixels = [255, 255, 255, 127]
  for (let i = 0; i < 7; i++) pixels.push(i * 16, 0, 0, 128)
  assert.deepEqual(palette(new Uint8ClampedArray(pixels)), ['#000000','#100000','#200000','#300000','#400000','#500000'])
})

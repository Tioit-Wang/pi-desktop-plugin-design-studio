import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { catalog, kits } from '../src/components/catalog'
import { inventory } from '../src/resources/templates/packages'
import { templates } from '../src/resources/templates'
import * as lucide from 'lucide-react'

const api = import(new URL('../scripts/licenses.mjs', import.meta.url).href)
const read = (file: string) => readFileSync(new URL('../' + file, import.meta.url), 'utf8')

test('rejects missing, copyleft and unreviewed grants, including ambiguous alternatives', async () => {
  const { selectLicense } = await api
  for (const license of [undefined, '', 'GPL-3.0', 'LGPL-2.1', 'AGPL-3.0-only', 'MIT OR GPL-2.0', 'UNLICENSED', 'Custom']) {
    assert.throws(() => selectLicense('example', license), /unreviewed license/)
  }
  assert.throws(() => selectLicense('jspdf', 'MIT'), /redistribution review/)
  assert.throws(() => selectLicense('dompurify', '(MPL-2.0 OR Apache-2.0)'))
  assert.equal(selectLicense('lucide-react', 'ISC'), 'ISC AND MIT')
  assert.throws(() => selectLicense('other', '(MPL-2.0 OR Apache-2.0)'))
})

test('offline NOTICE and inventory are deterministic, complete and linked to real files', async t => {
  const dir = mkdtempSync(join(process.env.PI_SCRATCH_DIR || tmpdir(), 'ds-licenses-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { writeLicenses } = await api
  const matrix = await writeLicenses(dir)
  const notice = readFileSync(join(dir, 'NOTICE.txt'), 'utf8')
  const data = readFileSync(join(dir, 'resources.json'), 'utf8')
  assert.deepEqual(JSON.parse(data), matrix)
  assert.deepEqual(readdirSync(dir).sort(), ['NOTICE.txt', 'resources.json'])
  await writeLicenses(dir)
  assert.equal(readFileSync(join(dir, 'NOTICE.txt'), 'utf8'), notice)
  assert.equal(readFileSync(join(dir, 'resources.json'), 'utf8'), data)
  const lock = JSON.parse(read('package-lock.json')).packages
  assert.deepEqual(matrix.dependencies.map((d: {path:string}) => d.path), Object.keys(lock).filter(k => k && !lock[k].dev).sort())
  for (const dep of matrix.dependencies) {
    assert.equal(dep.version, lock[dep.path].version)
    assert.ok(dep.files.length && notice.includes(dep.id) && dep.selected && dep.source)
    for (const f of dep.files) assert.ok(notice.includes(read(`${dep.path}/${f}`)), `${dep.id} ${f}`)
  }
  assert.match(notice, /Cole Bemis/)
  assert.ok(!Object.keys(lock).some(path => /node_modules\/(jspdf|dompurify|pako|rgbcolor)$/.test(path)))
  assert.deepEqual(matrix.releaseBlockers, [])
  assert.doesNotMatch(notice, /RELEASE BLOCKER|jspdf@/i)
  const rows = new Map<string, typeof matrix.resources[number]>()
  for (const r of matrix.resources) {
    assert.ok(!rows.has(r.id) && read(r.file).trim() && r.source && r.version && r.license && r.offline && r.editing)
    assert.equal(r.origin, 'builtin')
    rows.set(r.id, r)
  }
  for (const item of inventory) assert.equal(rows.get(item.id).license, item.license)
  for (const kit of kits) {
    const row = rows.get('kit-' + kit.id)
    assert.equal(row.mode, kit.id === 'bootstrap' ? 'official-css-subset' : kit.id === 'native' ? 'browser-html' : 'html-adaptation')
    assert.deepEqual(row.components.map((c: {id:string}) => c.id), catalog(kit).map(c => c.id))
  }
  for (const item of templates) {
    const row = rows.get(item.id)
    assert.equal(rows.get(row.style).kind, 'style')
    assert.equal(rows.get(row.platform).kind, 'platform')
    assert.deepEqual(row.frames, item.create().boards.flatMap(b => b.frames.map(f => f.name)))
  }
  for (const icon of rows.get('lucide').icons) assert.ok(Object.hasOwn(lucide, icon.id), icon.id)
  assert.equal(matrix.fontReferences.bundled, false)
  assert.deepEqual(matrix.extensions, [])
  const manifest = JSON.parse(read('expert/manifest.json'))
  assert.deepEqual([...rows.values()].filter(r => r.kind === 'skill').map(r => r.file), manifest.versions[manifest.latest].skills)
})

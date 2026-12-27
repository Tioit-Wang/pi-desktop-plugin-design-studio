// Compare the actual PluginPack archive with both build output and the host's built-in tree.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { unzipSync } from 'fflate';

process.chdir(join(import.meta.dirname, '..'));
const runtime = 'dist/runtime';
const { id, version } = JSON.parse(readFileSync(join(runtime, 'manifest.json'), 'utf8'));
assert.equal(id, 'pi.design.studio');
const path = `${runtime}/dist/${id}-${version}.piplug`;
const archive = readFileSync(path);
const files = unzipSync(archive);
const entries = Object.keys(files).sort();
const builtin = `../host-design-studio/apps/desktop/resources/plugins/${id}`;
for (const root of [runtime, builtin]) {
  const disk = readdirSync(root, { recursive: true }).filter(f => statSync(join(root, f)).isFile())
    .map(f => f.split(sep).join('/')).filter(f => root !== runtime || !f.startsWith('dist/')).sort();
  assert.deepEqual(disk, entries);
  for (const file of entries) assert(readFileSync(join(root, file)).equals(files[file]), `Mismatch: ${root}/${file}`);
}
const result = { verifiedAt: new Date(), package: path, sha256: createHash('sha256').update(archive).digest('hex'),
  bytes: archive.length, identicalToBuiltin: true, entries: entries.map(file => ({ file, bytes: files[file].length })) };
writeFileSync('docs/reports/package.json.txt', JSON.stringify(result, null, 2) + '\n');
console.log(`PASS ${entries.length} identical files, ${result.bytes} bytes, SHA256 ${result.sha256}`);

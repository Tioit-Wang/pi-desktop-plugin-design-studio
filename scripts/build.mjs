import { build as vite } from 'vite'
import { build } from 'esbuild'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writeLicenses } from './licenses.mjs'

process.chdir(join(import.meta.dirname,'..'))
// The host and the Vite preview must embed the same scoped, licensed upstream CSS.
execFileSync(process.execPath,['--import','tsx','scripts/demo-bootstrap.mjs','--check'],{stdio:'inherit'})
execFileSync(process.execPath,['scripts/demo-art.mjs','--check'],{stdio:'inherit'})
const out='dist/runtime'
const read=path=>readFileSync(path,'utf8')
const json=path=>JSON.parse(read(path))
const write=(path,text)=>writeFileSync(join(out,path),text)
const manifest=json('manifest.json'),expert=json('expert/manifest.json')
manifest.contributes.experts=[expert]
rmSync(out,{recursive:true,force:true})
mkdirSync(out,{recursive:true})
await vite({logLevel:'error'})
// Electron loads the work panel via file:, not a module server. Vite emits one classic IIFE.
const html=read(out+'/views/index.html').replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/,'<script defer src="$1"></script>').replaceAll(' crossorigin','')
if(!html.includes('defer src="./assets/editor.js"'))throw Error('Unexpected editor output')
write('views/index.html',html)
for(const [entry,file,platform,format] of [['plugin/main.ts','main.js','node','cjs'],['plugin/composer.ts','composer.mjs','browser','esm'],['src/presentation/main.ts','views/presentation.js','browser','iife']]){
  await build({entryPoints:[entry],outfile:join(out,file),platform,format,bundle:true,target:platform==='node'?'node22':'chrome125',minify:true,legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'}})
}
write('manifest.json',JSON.stringify(manifest,null,2)+'\n')
const version=expert.versions[expert.latest]
write('package.json',JSON.stringify({private:true,type:'commonjs'})+'\n')
for(const path of [version.promptFile,...version.skills])cpSync(path,join(out,path))
for(const path of ['start.html','start.js','presentation.html'])cpSync('views/'+path,join(out,'views',path))
cpSync('src/workspace/shell/scrollbars.css',join(out,'views/scrollbars.css'))
const matrix=await writeLicenses(out)
if(matrix.releaseBlockers.length)throw Error('Unresolved license issues')
console.log(`${manifest.id}@${manifest.version}: ${matrix.resources.length} offline resources; ${matrix.dependencies.length} dependency notices`)
if(process.argv.includes('--builtin')){
  const root=resolve('../host-design-studio')
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
  if(!git('branch','--show-current').startsWith('feat/design-studio-'))throw Error('Expected Design Studio worktree')
  const dest=join(root,'apps/desktop/resources/plugins',manifest.id)
  if(existsSync(dest)&&json(join(dest,'manifest.json')).id!==manifest.id)throw Error('Mismatched builtin directory')
  cpSync(out,dest,{recursive:true})
  console.log('Bundled:',dest)
}
if(process.argv.includes('--upgrade-fixture')){
  const dir='dist/previous'
  rmSync(dir,{force:true,recursive:true});cpSync(out,dir,{recursive:true})
  writeFileSync(join(dir,'manifest.json'),JSON.stringify({...manifest,version:manifest.version+'-simulated.1'},null,2)+'\n')
}

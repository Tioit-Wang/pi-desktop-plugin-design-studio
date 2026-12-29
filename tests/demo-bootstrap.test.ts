import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'

// Intercept only the generated file read; never rewrite a developer checkout.
test('D06 Bootstrap check accepts LF and CRLF but not CSS drift',()=>{
  for(const mode of ['lf','crlf','drift']) {
    const result=spawnSync(process.execPath,['--import','tsx','--input-type=module','-e',`
      import fs from 'node:fs'
      import {syncBuiltinESMExports} from 'node:module'
      const read=fs.readFileSync
      fs.readFileSync=(path,...rest)=>{
        const value=read(path,...rest)
        if(!String(path).endsWith('bootstrap.generated.ts'))return value
        const lf=value.replaceAll('\\r\\n','\\n')
        return '${mode}'==='crlf'?lf.replaceAll('\\n','\\r\\n'):'${mode}'==='drift'?lf.replace('{','{color:red;'):lf
      }
      syncBuiltinESMExports()
      process.argv.push('--check')
      await import('./scripts/demo-bootstrap.mjs')
    `],{encoding:'utf8'})
    assert.equal(result.status,mode==='drift'?1:0,mode+': '+result.stderr)
    if(mode==='drift')assert.match(result.stderr,/Out of date/)
  }
})

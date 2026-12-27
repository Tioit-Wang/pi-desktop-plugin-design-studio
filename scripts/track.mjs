import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseLedger, sync} from './tasks.mjs';

// Update the Markdown source first, never edit the query database by hand.
const [action,ids,when,actor,note,unit='—',e2e='—']=process.argv.slice(2);
if (!['start','review','accept','block'].includes(action)||!ids||!actor||!note||/[|\n]/.test([actor,note,unit,e2e].join(' '))) throw Error('track.mjs start|review|accept|block 01,03 UTC actor note [unit] [e2e]');
const state={start:'进行中',review:'待验收',accept:'已验收',block:'阻塞'}[action];
const root=resolve('.');
const path=resolve('TODO.md');
let text=readFileSync(path,'utf8');
const current=parseLedger(text,root);
for (const id of ids.split(',').map(n=>'DS-'+n.padStart(2,'0'))){
  const row=current.tasks.find(t=>t.id===id);
  if(!row) throw Error(id);
  const prev=row.runs.at(-1);
  const prefix=`| ${id} | `;
  const old=prefix+row.status+' |';
  if(!text.includes(old)) throw Error(`Missing row: ${id}`);
  text=text.replace(old,prefix+state+' |');
  if(action==='start'){
    if(prev&&!prev.end) throw Error(`Already running: ${id}`);
    text=text.trimEnd()+`\n${prefix}${actor} | ${when} | — | — | — | ${note} |\n`;
  }else{
    if(!prev||prev.end) throw Error(`No active interval: ${id}`);
    const latest=text.lastIndexOf(prefix);
    if(latest<text.indexOf('## 执行记录')) throw Error(`Missing interval: ${id}`);
    text=text.slice(0,latest)+`${prefix}${actor} | ${prev.start} | ${when} | ${unit} | ${e2e} | ${note} |`+text.slice(text.indexOf('\n',latest));
  }
}
parseLedger(text,root);
writeFileSync(path,text);
const summary=sync(root); console.log(summary.statuses);

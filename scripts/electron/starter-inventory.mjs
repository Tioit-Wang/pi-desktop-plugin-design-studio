import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'parse5';
import { json, text, verifyFiles } from './projects-ui.mjs';

// Read the host's private on-disk files, not a second factory invocation.
export function inventory(root, key) {
  const project=verifyFiles(root);
  const defs=json(join(root,project.components));
  const libraries=json(join(root,project.libraries));
  const links=json(join(root,project.links));
  const flows=json(join(root,project.flows));
  const catalog=new Map(defs.map(d=>[d.id,d]));
  const frames=[];
  const business=new Set();
  const used=new Set();
  const pictures=project.assets.filter(a=>a.path.endsWith('.webp')).map(a=>({id:a.id,name:a.name,path:a.path,sha256:project.checksums[a.path],uses:[]}));
  assert.equal(pictures.length,key==='admin'?4:3);
  for(const b of project.boards){
    const board=json(join(root,b.path));
    for(const f of board.frames){
      const active=f.libraries??board.libraries??libraries;
      const states=[];
      for(const [state,html] of Object.entries({'':text(join(root,f.source)),...f.states})){
        const instances=[];
        const ids=new Set();
        let bootstrap=0;
        function walk(node){
          const attrs=Object.fromEntries((node.attrs??[]).map(a=>[a.name,a.value]));
          if(attrs['data-ds-bootstrap'])bootstrap++;
          const id=attrs['data-ds-id'],def=attrs['data-ds-component'];
          if(!state && node.tagName==='img' && attrs.src?.endsWith('.webp')) {
            const image=pictures.find(pic=>`../../${pic.path}`===attrs.src);
            assert(image&&id&&attrs.alt?.trim(),`${f.id}: missing art or alt`);
            image.uses.push({frame:f.id,element:id,alt:attrs.alt});
          }
          if(id){assert(!ids.has(id),`${f.id}/${state}: duplicate ${id}`);ids.add(id)}
          if(def?.startsWith('kit-')){
            const item=catalog.get(def);
            assert(id && item && active.includes(item.library),`${f.id}: ${def} not available`);
            const overrides=JSON.parse(attrs['data-ds-overrides']);
            const to=links.filter(l=>l.from===f.id&&l.elementId===id).map(l=>({trigger:l.trigger,action:l.action,to:l.to}));
            instances.push({id,library:item.library,definition:def,name:item.name,overrides,to});
            used.add(item.library);
            if(!state&&!f.linkedTo&&!/^(lp|ad|mb)-kit-/.test(f.id))business.add(f.id);
          }
          for(const child of node.childNodes??[])walk(child);
        }
        walk(parse(html));
        assert.equal(bootstrap,Number(instances.some(i=>i.library==='Bootstrap')),`${f.id} CSS`);
        if(bootstrap)assert(html.includes('The Bootstrap Authors')&&html.includes('Permission is hereby granted'));
        states.push({state:state||'默认',bootstrap,instances});
      }
      frames.push({id:f.id,name:f.name,board:board.name,source:f.source,active,states});
    }
  }
  const expected={landing:['shadcn/ui','Bootstrap'],admin:['Ant Design','Element Plus','Bootstrap'],mobile:['Vant','自研 iOS']};
  for(const name of expected[key])assert(used.has(name),`${key}: missing ${name}`);
  if(key!=='mobile')assert(business.size>=3,`${key}: fewer than 3 business pages with built-in instances`);
  assert(pictures.every(pic=>pic.uses.length>0));
  const summary={id:project.id,name:project.name,revision:project.revision,boards:project.boards.length,frames:frames.length,
    flows:flows.length,links:links.length,definitions:defs.length,assets:project.assets.length,
    builtins:defs.filter(c=>c.id.startsWith('kit-')).length,libraries:[...used],business:[...business],
    instances:frames.reduce((count,f)=>count+f.states[0].instances.length,0)};
  console.log('Host files',JSON.stringify(summary));
  writeFileSync(`docs/reports/overview/${key}-inventory.json`,JSON.stringify({summary,pictures,flows,frames},null,2)+'\n');
}

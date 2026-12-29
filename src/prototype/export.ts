import {parse, parseFragment, serialize, type DefaultTreeAdapterTypes as Tree} from 'parse5'
import {framesOf, type Project} from '../model'
import {simulationData} from './data'
import {designDocument, safeDocument} from '../runtime/html'
import {bridge} from './bridge'
import {engine, type Snapshot} from './engine'
import {mount, playerCSS} from './player'

// JSON is always data, including when nested in a <script> or a page with hostile state names.
const json=(value:unknown)=>JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026')
// tsx can preserve debug names via esbuild's __name helper. Keep serialized functions self-contained.
const portable=(fn:Function)=>`(()=>{const __name=x=>x;return (${fn.toString()})})()`

export function snapshot(project:Project, flowId?:string):Snapshot {
  const screens=framesOf(project).map(({id,name,width,height,state,states,html})=>{
    const pages=Object.fromEntries(Object.entries({...states,'':html}).map(([key,source])=>{
      const channel=crypto.randomUUID(), nonce=crypto.randomUUID()
      const safe=designDocument(source,project.tokens,nonce,channel).source
      let authorized:string|undefined
      if(/<script[\s/>]/i.test(source)) {
        // Place the trusted bootstrap in the head structurally, never splice into user markup.
        const root=parse(source)
        const find=(parent:Tree.ParentNode,tag:string)=>parent.childNodes.find((n):n is Tree.Element=>n.nodeName===tag)!
        find(find(root,'html'),'head').childNodes.unshift(...parseFragment(`<script>${channel}</script>`).childNodes)
        authorized=safeDocument(serialize(root),project.tokens,true)
      }
      return [key,{safe,authorized,channel}]
    }))
    return {id,name,width,height,state,pages}
  })
  return {id:project.id,flowId,screens,flows:project.flows,links:project.links,data:simulationData(project)}
}

export function bootstrap() {
  return `${portable(bridge)}(CHANNEL,FRAME,${portable(engine)}({}))`
}

/** One complete offline document; no editor, host APIs, assets library or other project metadata. */
export function standalonePrototype(project:Project,flowId?:string):string {
  return documentFor(project,flowId)
}

// Only a live presentation receives this per-session key; downloaded files are disconnected.
export const selectedFlows=new Map<string,string>()
const sessions=new Map<string,{key:string;flowId?:string}>()
export function presentationPrototype(project:Project,flowId?:string) {
  flowId??=selectedFlows.get(project.id)
  const key=sessions.get(project.id)?.key??crypto.randomUUID()
  sessions.set(project.id,{key,flowId})
  return documentFor(project,flowId,key)
}
export function syncPresentation(project:Project) {
  const session=sessions.get(project.id)
  if(!session || typeof BroadcastChannel==='undefined') return
  const channel=new BroadcastChannel(session.key)
  channel.postMessage(snapshot(project,session.flowId));channel.close()
}
export function closePresentation(projectId:string) { sessions.delete(projectId) }
function documentFor(project:Project,flowId?:string,key?:string) {
  const body=json(snapshot(project,flowId))
  const script=`${portable(mount)}(document.getElementById('prototype'),JSON.parse(document.getElementById('data').textContent),${portable(engine)},${json(bootstrap())},undefined,${json(key||'')})`
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:; frame-src about:; base-uri 'none'; form-action 'none'; connect-src 'none'"><title>原型演示</title><style>html,body,#prototype{margin:0;height:100%;overflow:hidden}${playerCSS}</style></head><body><main id="prototype"></main><script id="data" type="application/json">${body}</script><script>${script.replace(/<\/script/gi,'<\\/script')}</script></body></html>`
}

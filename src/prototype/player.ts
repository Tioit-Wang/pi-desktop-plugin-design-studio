import type {Link} from '../model'
import type {engine, Signal, Snapshot} from './engine'

export const playerCSS=`
.ds-player{height:100%;width:100%;min-height:0;display:flex;flex-direction:column;font:13px/1.4 system-ui,sans-serif;background:var(--bg,#eceef3);color:var(--text,#293041);position:relative;isolation:isolate}
.ds-player *{box-sizing:border-box}.ds-player header{display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:8px;background:var(--panel,white);border-bottom:1px solid var(--border,#dde1eb)}
.ds-player button,.ds-player select{font:inherit;cursor:pointer;color:inherit;padding:5px 8px;background:var(--panel,white);border-radius:6px;border:1px solid var(--border,#dde1eb);max-width:148px;white-space:nowrap}
.ds-player button:hover:not(:disabled),.ds-player button[aria-pressed=true]{color:var(--accent,#5255d5);background:var(--tint,#efefff)}.ds-player button:disabled{opacity:.4;cursor:default}
.ds-player .dsp-stage{position:relative;flex:1;overflow:hidden;min-height:0}.ds-player .dsp-device{position:absolute;left:50%;top:50%;background:white;overflow:hidden;box-shadow:0 6px 40px #19244229;transform-origin:center}
.ds-player .dsp-device.framed{outline:9px solid #232632;border-radius:32px}.ds-player .dsp-content,.ds-player .dsp-layer{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden}
.ds-player iframe{display:block;width:100%;height:100%;border:0;background:white;color-scheme:light}.ds-player .dsp-mask{background:#13182870;padding:20px;cursor:pointer}.ds-player .dsp-mask iframe{border-radius:14px;box-shadow:0 12px 44px #1318284d;cursor:auto}
.ds-player output{font:12px/1.6 system-ui,sans-serif;display:block;text-align:center;color:var(--muted,#576176);padding:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ds-player.dsp-focus{position:fixed;inset:0;z-index:9999;background:#191b22}.ds-player.dsp-focus header>*:not(.dsp-focus-toggle),.ds-player.dsp-focus output{display:none}.ds-player.dsp-focus header{position:absolute;right:12px;top:12px;z-index:3;background:none;border:0}
.ds-player .dsp-warning{color:var(--danger,#b03640);font-weight:600}
`

/** Shared DOM player: the only parent-side response to page messages is a prototype action. */
export function mount(root:HTMLElement, initial:Snapshot, factory:typeof engine, bootstrap:string,
  controls?:{exit?:()=>void; present?:(id?:string)=>void; select?:(id?:string)=>void; onPause?:(paused:boolean)=>void}, syncKey?:string) {
  let project=initial, rules=factory(project), run=rules.start(project.flowId)
  let paused=false, latest:Snapshot|undefined, landscape=false, framed=false, safe=false, scripts=false
  let timerBudget=0
  const timers:number[]=[]
  const layers:{node:HTMLDivElement;iframe:HTMLIFrameElement;id:string;key:string;channel:string;ready:boolean;link?:Link;smart?:Signal['shapes']}[]=[]
  const view=document.createElement('div')
  view.className='ds-player';view.dataset.testid='prototype-player'
  root.replaceChildren(view)
  function add<K extends keyof HTMLElementTagNameMap>(parent:HTMLElement, tag:K, cls='') {
    const node=document.createElement(tag);node.className=cls;parent.append(node);return node
  }
  const bar=add(view,'header'),stage=add(view,'div','dsp-stage'),device=add(stage,'div','dsp-device'),content=add(device,'div','dsp-content'),status=add(view,'output')
  status.dataset.testid='prototype-status'
  function button(label:string,fn:()=>void) {
    const b=add(bar,'button');b.type='button';b.textContent=label;b.onclick=fn;return b
  }
  function select(label:string,fn:()=>void) {
    const s=add(bar,'select');s.setAttribute('aria-label',label);s.onchange=fn;return s
  }
  function toggle(label:string,fn:(on:boolean)=>void) {
    const b=button(label,()=>{const on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));fn(on)})
    b.setAttribute('aria-pressed','false');return b
  }
  if(controls?.exit) button('返回设计',controls.exit)
  const flows=select('预览流程',()=>{restart(flows.value,true);controls?.select?.(flows.value)})
  const back=button('返回上页',goBack)
  button('重新开始',()=>restart(flows.value))
  const devices=select('预览设备',layout)
  for(const [id,[label]] of Object.entries(rules.devices)) devices.add(new Option(label,id))
  toggle('旋转',v=>{landscape=v;layout()})
  toggle('设备外框',v=>{framed=v;layout()})
  toggle('安全区',v=>{safe=v;layout()})
  const focus=toggle('沉浸',v=>{view.classList.toggle('dsp-focus',v);focus.textContent=v?'退出沉浸':'沉浸'})
  focus.className='dsp-focus-toggle'
  const sync=toggle('暂停同步',v=>{
    sync.textContent=v?'恢复同步':'暂停同步'
    // A host-backed panel keeps its revision cursor and pending snapshot together.
    if(controls?.onPause) return controls.onPause(v)
    paused=v
    if(!v && latest) update(latest)
  })
  const scriptBtn=button('允许页面 JS',()=>{
    if(!scripts && !window.confirm('仅在本次预览中运行项目的内联脚本？脚本可读写模拟数据并改变页面。只允许可信项目。')) return
    scripts=!scripts;scriptLabel();restart(flows.value)
  })
  function scriptLabel(){scriptBtn.textContent=scripts?'禁用页面 JS':'允许页面 JS';scriptBtn.classList.toggle('dsp-warning',scripts)}
  if(controls?.present) button('独立演示',()=>controls.present?.(run.active?.id))
  function layout() {
    const frame=rules.screen(run.layers()[0])
    if(!frame){status.textContent='暂无可播放画布';device.hidden=true;return}
    device.hidden=false
    const {width,height,inset}=rules.viewport(devices.value,landscape,frame,safe)
    const padding=framed?56:24
    const scale=Math.max(.01,Math.min((stage.clientWidth-padding)/width,(stage.clientHeight-padding)/height,1))
    device.classList.toggle('framed',framed)
    Object.assign(device.style,{width:width+'px',height:height+'px',transform:`translate(-50%, -50%) scale(${scale})`})
    content.style.inset=inset.map(n=>n+'px').join(' ')
    const state=run.states.get(run.current())
    status.textContent=[rules.screen(run.current())?.name,state,`${width} × ${height}`,`${Math.round(scale*100)}%`,run.active?.description].filter(Boolean).join('  ·  ')
    back.disabled=!run.history.length && !run.overlays.length
  }
  function stopTimers(){timers.splice(0).forEach(id=>clearTimeout(id))}
  function restart(id?:string,resetDevice=false,automatic=false) {
    if(!automatic) timerBudget=0
    stopTimers();run=rules.start(id);flows.replaceChildren()
    for(const f of project.flows) flows.add(new Option(f.name,f.id))
    if(!project.flows.length) flows.add(new Option('默认流程',''))
    flows.value=run.active?.id||''
    if(resetDevice) devices.value=Object.hasOwn(rules.devices,run.active?.device||'')?run.active!.device!:'frame'
    content.replaceChildren();layers.length=0;draw()
  }
  function goBack() {
    const link:Link={id:'',from:run.current(),to:'',trigger:'click',action:'back',transition:'fade',duration:180}
    if(run.apply(link,{trigger:'click',ids:[]})) draw(link)
  }
  function post(layer:typeof layers[number],extra:Record<string,unknown>={}) {
    if(layer.ready) layer.iframe.contentWindow?.postMessage({channel:layer.channel,frame:layer.id,context:run.context(layer.id),...extra},'*')
  }
  function play(link:Link,signal:Signal,automatic=false) {
    if(link.action==='restart') restart(flows.value,false,automatic)
    else if(link.action==='scroll') post(layers.at(-1)!,{scroll:link.targetElement})
    else draw(link,signal.shapes)
  }
  function draw(link?:Link,smart?:Signal['shapes']) {
    stopTimers();layout()
    const ids=run.layers()
    while(layers.length>ids.length) layers.pop()!.node.remove()
    ids.forEach((id,i)=>{
      const f=rules.screen(id)
      if(!f) return
      const key=run.states.get(id)||'',page=Object.hasOwn(f.pages,key)?f.pages[key]:f.pages['']
      if(layers[i]?.id===id && layers[i].key===key) {post(layers[i]);return}
      while(layers.length>i) layers.pop()!.node.remove()
      const node=add(content,'div',i?'dsp-layer dsp-mask':'dsp-layer'),iframe=document.createElement('iframe')
      // A hidden cross-origin frame may not receive animation ticks. Let it
      // lay out, but block input until its first configured frame is ready.
      iframe.style.opacity='0';iframe.inert=true
      if(i) {
        node.dataset.testid='prototype-mask';node.onclick=e=>{if(e.target===node && i===layers.length-1) goBack()}
        iframe.style.maxWidth=f.width+'px';iframe.style.maxHeight=f.height+'px'
      }
      iframe.title=f.name;iframe.dataset.testid='prototype-frame-'+id
      iframe.setAttribute('sandbox','allow-scripts');iframe.referrerPolicy='no-referrer'
      const channel=crypto.randomUUID()
      const code=bootstrap.replace('CHANNEL',()=>JSON.stringify(channel)).replace('FRAME',()=>JSON.stringify(id).replaceAll('<','\\u003c'))
      const source=scripts && page.authorized?page.authorized:page.safe
      layers.push({node,iframe,id,key,channel,ready:false,link,smart})
      iframe.srcdoc=source.replace(page.channel,()=>code.replace(/<\/script/gi,'<\\/script'))
      node.append(iframe)
    })
    layers.forEach((layer,i)=>{layer.node.inert=i!==layers.length-1})
    // Move focus out of the previous frame before the new document loads.
    // Chromium can otherwise deliver Escape to the now-inert trigger frame.
    const top=layers.at(-1)
    if(top && layers.length>1 && !top.ready) {
      top.node.tabIndex=-1
      top.node.focus({preventScroll:true})
    }
  }
  function ready(layer:typeof layers[number]) {
    if(layer.ready) return
    layer.ready=true
    const links=project.links.filter(l=>l.from===layer.id),link=layer.link
    const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:Math.min(5000,Math.max(0,link?.duration||0))
    const smart=link?.transition==='smart'?layer.smart:undefined
    if(duration && link && link.transition!=='none' && !smart) {
      const poses:Record<string,string>={left:'translateX(-100%)',slide:'translateX(100%)',up:'translateY(100%)',down:'translateY(-100%)',zoom:'scale(.86)'}
      const transform=Object.hasOwn(poses,link.transition)?poses[link.transition]:'none'
      layer.iframe.animate([{opacity:0,transform},{opacity:1,transform:'none'}],{duration,easing:'ease-out'})
    }
    post(layer,{handlers:links.map(({trigger,elementId})=>({trigger,elementId})),duration,smart,scroll:link?.targetElement})
  }
  function configured(layer:typeof layers[number]) {
    if(!layer.ready || !layer.iframe.inert) return
    // Do not expose buttons until the child has installed the current handlers.
    // Let Chromium publish the updated hit-test region for this sandbox
    // before exposing its first interactive frame.
    layer.iframe.inert=false
    requestAnimationFrame(()=>requestAnimationFrame(()=>{layer.iframe.style.opacity=''}))
    const links=project.links.filter(l=>l.from===layer.id)
    for(const timer of links.filter(l=>l.trigger==='load'||l.trigger==='delay')) {
      timers.push(window.setTimeout(()=>{
        if(layers.at(-1)!==layer) return
        if(++timerBudget>64){stopTimers();status.textContent='已停止循环自动跳转，请重新开始';return}
        const event={trigger:timer.trigger,ids:timer.elementId?[timer.elementId]:[]}
        const {changed,visual}=run.dispatch(event,timer.id)
        if(visual) play(visual,event,true)
        else if(changed) post(layer)
      },timer.trigger==='load'?0:Math.max(16,Math.min(timer.delay??500,3600000))))
    }
  }
  function receive(e:MessageEvent) {
    const layer=layers.at(-1),msg=e.data
    if(!layer || e.source!==layer.iframe.contentWindow || e.origin!=='null' || !msg || msg.channel!==layer.channel || msg.frame!==layer.id) return
    const signal:Signal=msg.signal
    if(!signal || !Array.isArray(signal.ids) || signal.ids.length>512 || !signal.ids.every(id=>typeof id==='string' && /^[\w-]{1,256}$/.test(id))) return
    if(signal.trigger==='ready'){ready(layer);return}
    if(signal.trigger==='configured'){configured(layer);return}
    if(!layer.ready || typeof signal.trigger!=='string' || !Object.hasOwn(rules.triggers,signal.trigger) || ['delay','load'].includes(signal.trigger)) return
    if(signal.binding!==undefined && typeof signal.binding!=='string' || signal.value!==undefined && !['boolean','string'].includes(typeof signal.value)) return
    if(signal.key!==undefined && typeof signal.key!=='string' || typeof signal.value==='string' && signal.value.length>65536) return
    if(signal.item!==undefined) try {if(JSON.stringify(signal.item).length>65536) return} catch {return}
    if(signal.shapes && (typeof signal.shapes!=='object' || Object.keys(signal.shapes).length>200 || !Object.values(signal.shapes).every(r=>r && [r.x,r.y,r.width,r.height].every(Number.isFinite)))) return
    if(signal.trigger==='key' && signal.key==='Escape') {escape();return}
    timerBudget=0
    const {changed,visual}=run.dispatch(signal)
    if(visual) play(visual,signal)
    else if(changed) post(layer)
  }
  function escape(){if(run.overlays.length) goBack();else if(view.classList.contains('dsp-focus')) focus.click()}
  const keydown=(e:KeyboardEvent)=>{if(e.key==='Escape') escape()}
  function update(next:Snapshot) {
    if(next.id!==project.id) return
    if(paused){latest=next;return}
    latest=undefined;project=next;rules=factory(next);scripts=false;scriptLabel();restart(run.active?.id)
  }
  const syncChannel=syncKey && typeof BroadcastChannel!=='undefined'?new BroadcastChannel(syncKey):null
  if(syncChannel) syncChannel.onmessage=e=>{if(e.data?.id===project.id) update(e.data)}
  if(!controls && !syncChannel) sync.remove()
  const resize=new ResizeObserver(layout);resize.observe(stage)
  window.addEventListener('message',receive);window.addEventListener('keydown',keydown)
  restart(project.flowId,true)
  function dispose(){stopTimers();resize.disconnect();syncChannel?.close();window.removeEventListener('message',receive);window.removeEventListener('keydown',keydown);view.remove()}
  if(!controls) window.addEventListener('pagehide',dispose,{once:true})
  return {dispose,update}
}

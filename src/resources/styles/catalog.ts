import platforms from '../../../resources/platforms.json'
export {platforms}
export type Platform = typeof platforms[number]
export function metrics(p:Platform){
  return {'safe-top':p.top+'px','safe-bottom':p.bottom+'px','touch-size':p.touch+'px',gutter:p.gutter+'px'}
}
function theme(id:string,name:string,primary:string,paper:string,ink:string,surface:string,radius:string,font:string){
  return {id,name,tokens:{primary,paper,ink,surface,radius,font}}
}
export const styles=[
  theme('clay','陶土手记','#984527','#f4eee6','#34241a','#fffaf4','20px','Georgia,SimSun,serif'),
  theme('ice','雾面玻璃','#185ac6','#e8f1fd','#162749','#ffffffbd','24px','system-ui,sans-serif'),
  theme('signal','夜航仪表','#bdff72','#11171b','#ecf3ef','#212a2f','8px','ui-monospace,monospace'),
  theme('press','独立刊物','#ac2236','#fffdf4','#201e1a','#f4efdd','0px','Georgia,SimSun,serif'),
  theme('iris','鸢尾协作','#5b42ce','#f3f2fa','#252039','#ffffff','14px','system-ui,sans-serif'),
  theme('pine','松林清晨','#12604d','#e6f1e9','#15372e','#fcfffa','32px','system-ui,sans-serif')
]
export type Theme=typeof styles[number]
// Only bundled values go into generated documents; user HTML is never used as a thumbnail.
export function page(body:string,css:string,p:Platform,s:Theme){
  const vars=Object.entries({...metrics(p),...s.tokens}).map(([k,v])=>`--${k}:${v}`).join(';')
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
  :where(:root){${vars}}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 var(--font)}main{max-width:1480px;margin:auto;padding:calc(var(--safe-top) + 16px) var(--gutter) calc(var(--safe-bottom) + 16px)}h1,h2,h3,p{margin:0 0 12px}h1{line-height:1.1;letter-spacing:-.045em;font-size:clamp(34px,5vw,68px)}small{letter-spacing:.12em;font:12px/1.6 monospace}button,input,textarea{font:inherit;color:inherit}button{cursor:pointer;border:0;border-radius:var(--radius);background:var(--surface);padding:8px 17px;min-height:var(--touch-size)}.cta{background:var(--primary);color:var(--paper);font-weight:700}.card{border-radius:var(--radius);background:var(--surface);padding:22px}.line{display:flex;align-items:center;justify-content:space-between;gap:12px}.grid{display:grid;gap:18px}.dim{opacity:.7}.mark{color:var(--primary)}hr{border:0;border-top:1px solid currentColor;opacity:.16;margin:22px 0}${css}</style></head><body><main>${body}</main></body></html>`
}
export function specimen(p:Platform,s:Theme){
  const headline=['手作的时间','晴间多云','今日能量','城市旁白','产品调研','徒步日志'][styles.indexOf(s)]
  const art=[
    '<div style="height:80%;aspect-ratio:.86;background:repeating-radial-gradient(ellipse at 50% 0%,#af583a 0 6px,#cf8059 7px 9px);border-radius:24% 24% 52% 52%;box-shadow:12px 16px 20px #71311155"></div>',
    '<strong style="font-size:78px;color:#184882">☀ 24°</strong>',
    '<div class="ring">82%</div>',
    '<b style="font-size:clamp(84px,16vw,160px);line-height:1;color:var(--primary)">Aa.</b>',
    '<section class="card"><b>用户访谈 · 08</b><hr>整理记录　 ↗</section>',
    '<b style="font-size:50px;color:var(--surface)">6.2 km</b>'
  ][styles.indexOf(s)]
  return page(`<header class="line"><b>Studio / ${s.name}</b><small>01 — 06</small></header><hr><div class="grid"><div class="art">${art}</div><section><small class="mark">MONDAY　/　09:41</small><h1>${headline}</h1><article class="card line"><span>本周记录</span><b>12　→</b></article><br><button class="cta">查看详情　↗</button></section></div>`,`.grid{align-items:center;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr))}.art{height:clamp(220px,37vh,440px);display:grid;place-items:center;border-radius:var(--radius);background:${['#ecd0b8','linear-gradient(30deg,#c9f0ff,#85a6ee)','var(--surface)','repeating-linear-gradient(90deg,#0001 0 1px,transparent 1px 40px)','linear-gradient(135deg,#a09afa,#f4d8f4)','linear-gradient(155deg,#b8ccae 36%,#4f875f 36% 53%,#20584c 53%)'][styles.indexOf(s)]}}.ring{display:grid;place-items:center;width:156px;height:156px;border:14px solid var(--primary);border-left-color:#384842;border-radius:100%;font-size:40px}h1{margin:16px 0 28px}`,p,s)
}

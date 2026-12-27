import {makeProject,makeFrame,uid} from '../model'
import {platforms,styles,page,metrics} from './styles/catalog'

const cup=`<div class="still"><div class="cup"></div><small>NO. 07　/　STONEWARE</small></div>`
const shopCss=`.still{position:relative;background:linear-gradient(148deg,#ebcfae 56%,#d7af8a 56%);height:310px;border-radius:var(--radius);display:grid;place-items:center;overflow:hidden}.still small{position:absolute;bottom:14px;left:18px}.cup{position:relative;width:142px;height:146px;background:linear-gradient(90deg,#572715,#aa5130 22%,#d17b4a 56%,#7b371e);border-radius:8% 8% 31% 31%;box-shadow:-26px 22px 21px #682a1c55;transform:rotate(-10deg)}.cup:before{content:'';position:absolute;inset:-8px 0 auto;height:21px;background:#662711;border:5px solid #d88c60;border-radius:50%}.cup:after{content:'';position:absolute;top:29px;left:98%;width:40px;height:61px;border:16px solid #9e4824;border-left:0;border-radius:0 60px 60px 0}header{margin-bottom:32px}.cta{width:100%;margin-top:24px;padding:16px}h2{margin:20px 0 6px}`
const mountain=`<div class="mountain"><small>27° 11′ N　 ·　 100° 13′ E</small><h2>雨后，云杉坪</h2></div>`
const scenery=`.mountain{display:flex;flex-direction:column;justify-content:space-between;color:white;padding:28px;min-height:340px;border-radius:var(--radius);background:linear-gradient(23deg,#203932 27%,transparent 27%),linear-gradient(-35deg,#385d52 38%,transparent 38%),linear-gradient(38deg,#799987 48%,transparent 48%),radial-gradient(circle at 68% 30%,#ffecaf 0 9%,transparent 9.2%),linear-gradient(#7599ad,#d5e9db)}.mountain h2{font-size:32px}`
const columns=`.grid{grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr))}`
const rows=(items:string[])=>items.map((it,i)=>`<div class="line"><small>0${i+1}</small><b style="flex:1">${it}</b><span>↗</span></div><hr>`).join('')
const chart=`<div class="line" style="height:200px;align-items:end">${[31,52,43,78,62,52,89,65,68,92,80,100].map(h=>`<div style="flex:1;height:${h}%;background:var(--primary);opacity:${h/120+.15};border-radius:6px"></div>`).join('')}</div>`

type Scene=[name:string,body:string,css?:string]
function entry(id:string,name:string,category:string,device:string,look:string,scenes:Scene[],guide:string,edges:[number,string,number][]=[]){
  const platform=platforms.find(p=>p.id===device)!,style=styles.find(s=>s.id===look)!
  const render=([,body,css='']:Scene)=>page(body,css,platform,style)
  return {id,name,category,platform,style,guide,preview:render(scenes[0]),create(){
    const project=makeProject(name),board=project.boards[0]
    board.name=platform.name
    project.platform=device;project.style=look;project.tokens={...metrics(platform),...style.tokens};project.design=guide
    board.frames=scenes.map((scene,i)=>makeFrame(scene[0],render(scene),platform.width,platform.height,i*(platform.width+90)))
    project.links=edges.map(([from,elementId,to])=>({id:uid('link'),from:board.frames[from].id,elementId,to:board.frames[to].id,trigger:'click',action:'navigate',transition:'fade',duration:250}))
    if(edges.length)project.flows.push({id:uid('flow'),start:board.frames[0].id,name:'选购与确认',description:guide})
    return project
  }}
}
export const templates=[
  entry('atelier','山形器物 · 移动商店','项目','ios','clay',[
    ['本期精选',`<header class="line"><b>山形　/　UTSUWA</b><small>VOL. 04</small></header><p class="mark">日用器物 · 秋季特辑</p><h1>手心的一点暖</h1><br>${cup}<div class="line"><h2>赤陶马克杯</h2><b>¥ 168</b></div><span class="dim">山茶红　/　手拉坯　/　300 ml</span><button class="cta" data-ds-id="view">查看器物　→</button>`,shopCss],
    ['器物详情',`<header class="line"><button data-ds-id="back">← 精选</button><small>07 / 12</small></header>${cup}<h2>赤陶马克杯　¥ 168</h2><p>微粗的砂质表面，裹着半哑光釉。每一只都留有制作者的指痕。</p><hr><div class="line"><b>釉色</b><span>● 山茶红</span></div><button class="cta" data-ds-id="buy">确认选购　→</button>`,shopCss],
    ['订单确认',`<small>UTSUWA　/　ORDER</small><section style="margin:80px 0 44px"><span class="mark" style="font-size:64px">✓</span><h1>已为你预留</h1><p>周六 14:00 后可到南山店自取。</p></section><article class="card"><b>取件码　S-107</b><hr><p>赤陶马克杯　× 1</p><div class="line"><span>到店支付</span><strong>¥ 168</strong></div></article><button class="cta" data-ds-id="again">返回精选</button>`,shopCss]
  ],'以器物为视觉中心。预览时点击「查看器物」→「确认选购」→「返回精选」；仅演示，不提交订单。',[[0,'view',1],[1,'back',0],[1,'buy',2],[2,'again',0]]),
  entry('studio','灵感档案 · 桌面编辑器','项目','macos','ice',[
    ['图库',`<header class="line"><b style="color:#ca5347">● <span style="color:#dbac40">●</span> <span style="color:#60ac67">●</span></b><b>Archive　/　作品集</b><button>＋ 新建</button></header><hr><div class="grid"><aside class="card"><h3>资料库</h3><hr>${rows(['所有照片','个人收藏','最近导入','共享相簿'])}</aside><article><h1>滇西北</h1>${mountain}<p>秋日远足 · 16 张照片</p></article><aside class="card"><h3>图片信息</h3><hr><p>DSC_0931</p><small>24 mm　 f/8　 ISO 200</small><hr><label>曝光<input type="range"></label><br><label>色温<input type="range"></label></aside></div>`,scenery+'.grid{grid-template-columns:210px 1fr 230px}@media(max-width:860px){.grid{grid-template-columns:1fr}}']
  ],'为摄影师组织素材；保留左侧资料库、中央预览与右侧参数，缩窄时将参数下移。'),
  entry('copilot','知页 · AI 研究台','项目','web','iris',[
    ['研究对话',`<div class="grid"><aside class="card"><h2 class="mark">✦　知页</h2><button class="cta">＋ 新的研究</button><hr>${rows(['城市夜行调查','低碳社区案例','访谈提纲'])}</aside><article><div class="line"><b>探索模式　⌄</b><small>本地资料　·　3 篇</small></div><hr><p style="text-align:right">夜间公共空间有哪些设计机会？</p><br><section class="card"><b class="mark">✦　研究摘要</b><h2>从「看得见」到「愿意停留」</h2><p>受访者更偏好连续的步行照明，而不是孤立的高亮路灯。考虑将座椅、低位灯和导视整合为街角休息点。</p><hr><details open><summary>引用来源 · 02</summary><p>街区观察笔记 · 第 4 页<br>居民访谈记录 · 第 9 页</p></details></section><br><section class="card"><textarea aria-label="追问" placeholder="继续追问…" style="background:none;border:0;width:100%"></textarea><div class="line"><span>＋ 添加资料</span><button class="cta">发送 ↑</button></div></section></article></div>`,'.grid{grid-template-columns:260px 1fr;min-height:85vh}article{width:min(100%,800px);margin:32px auto}h2{margin:22px 0}@media(max-width:720px){.grid{grid-template-columns:1fr}}']
  ],'仅使用明确标注的示例数据；展示可展开的引用、等待、取消与重新生成状态；不得自动调用服务。'),
  entry('journal','远行手帐','页面','ipados','pine',[
    ['游记',`<header class="line"><h2>旅行笔记</h2><button>＋ 写游记</button></header><hr><div class="grid"><aside>${rows(['云杉坪','白沙古镇','虎跳峡','泸沽湖'])}</aside><article class="card">${mountain}<br><small>DAY 03　/　10 月 21 日</small><h2>沿着栈道走进森林</h2><p>薄雾从草甸的边缘升起来，木板在脚下发出轻响。再往前一步，雪山就在视野的尽头。</p></article></div>`,scenery+'.grid{grid-template-columns:1fr 3fr}@media(max-width:680px){.grid{grid-template-columns:1fr}}']
  ],'平板横向优先，章节列表与长文独立分栏。'),
  entry('pulse','能源监测台','页面','windows','signal',[
    ['实时概览',`<header class="line"><b>◈　GRID / 03　　华东园区</b><button>导出报表 ↓</button></header><hr><div class="grid">${['今日发电量','自用比例','减排估算'].map((t,i)=>`<article class="card"><p>${t}</p><h2 class="mark">${['842.3 kWh','76.8 %','435 kg'][i]}</h2></article>`).join('')}</div><br><div class="grid"><article class="card"><h2>分时出力</h2>${chart}<small>06:00　　　　　　　　　18:00</small></article><aside class="card"><h2>设备状态</h2>${rows(['东区阵列 · 正常','逆变器 A · 维护','西区阵列 · 正常'])}</aside></div>`,columns+'h2{font-size:32px}']
  ],'突出异常和单位，不仅依赖颜色传达设备状态。'),
  entry('habits','晨间习惯','页面','android','pine',[
    ['今日习惯',`<header class="line"><h1>早上好</h1><button>周三 08</button></header><p>今天也从小事开始。</p><section class="card"><b>过去七天</b>${chart}</section><br><h2>今日清单</h2>${['晒太阳 10 分钟','喝一杯水','阅读 20 分钟'].map((v,i)=>`<label class="card line"><span>${v}</span><input type="checkbox" ${i===1?'checked':''}></label><br>`).join('')}<button class="cta" style="float:right">＋ 添加习惯</button>`,'.line input{width:24px;height:24px;accent-color:var(--primary)}']
  ],'主要操作靠右下，勾选区域包含整行文字。'),
  entry('print','独立杂志 · 首屏','布局','web','press',[
    ['刊物首页',`<header class="line"><b>FIELD NOTES　/　田野</b><small>VOL. 18　　2026</small></header><hr><h1>消失的地平线<span class="mark">.</span></h1><div class="grid">${mountain}<article><small>ESSAY　/　01</small><h2>在山间，寻找方向</h2><p>六位行者，三条穿越森林的路。一场关于风景与记忆的对话。</p><button class="cta">阅读全文 ↗</button></article></div><hr>${rows(['建筑与自然的边界','植物图鉴：松与杉'])}`,scenery+'h1{font-size:10vw}.grid{grid-template-columns:2fr 1fr;align-items:center}@media(max-width:700px){.grid{grid-template-columns:1fr}}']
  ],'编排强对比的大标题与图文，保留刊期、文章索引和阅读入口。'),
  entry('kanban','三列任务看板','布局','web','iris',[
    ['迭代看板',`<header class="line"><h1>春季迭代</h1><button class="cta">＋ 新建任务</button></header><hr><div class="grid">${['待处理','进行中','已交付'].map((v,i)=>`<section><h3>${v}　02</h3>${['招募种子用户','准备测试脚本','调整导航层级','整理动效规范','搭建图标库','确认品牌色'].slice(i*2,i*2+2).map((task,j)=>`<article class="card"><small class="mark">DS–${i+1}${j+1}</small><h2>${task}</h2><hr><span>周${j?'四':'三'}　·　设计组</span></article><br>`).join('')}</section>`).join('')}</div>`,columns]
  ],'卡片统一呈现编号、负责人、期限；窄屏纵向排列。')
]
export const guides=[
  {id:'flow-review',name:'移动端路径评审',text:'以首次访问者身份，从首屏逐一检查主要操作到完成页的路径。列出断链、返回方式、安全区与触控尺寸问题。先提出修复建议，确认后保留原稿另建方案。'},
  {id:'adaptive',name:'跨设备重排',text:'保留现有内容、交互目标与品牌变量，为 390、834、1440 px 创建三个视口。手机单列、平板主从、桌面限宽；检查长中文、焦点顺序、空状态与横向溢出。'},
  {id:'ai-states',name:'AI 产品状态设计',text:'围绕同一条虚构问题设计空白、生成中、带引用的回答、取消与重试五种状态。用本地示例，不调用真实服务；说明数据来源、错误恢复和键盘操作。'}
]

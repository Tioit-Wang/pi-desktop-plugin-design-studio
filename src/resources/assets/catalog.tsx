import {useEffect,useState} from 'react'
import {House,Search,Settings,Heart,Star,User,Users,Menu,X,Plus,Minus,Check,ChevronRight,ArrowLeft,ArrowRight,Camera,Image,Mail,Bell,MapPin,Calendar,Clock,Cloud,Download,Upload,Trash2,Pencil,Copy,Share2,ShoppingCart,Bookmark,Lock,Eye,Play,Pause,File,Folder,MessageCircle,Phone,Sun,Moon,Music,Globe,Send,RefreshCw,Link,ChartBar,Shield,Wallet,Compass,Mountain, type LucideIcon} from 'lucide-react'
import license from 'lucide-react/LICENSE?raw'
import {matches} from './library'
import {getFrame,type StudioProps} from '../../model'
import {patchElement} from '../../document'

const icons:[LucideIcon,string,string][]=[
  [House,'首页 主页 家','Home House'],[Search,'搜索 查找','Search'],[Settings,'设置 齿轮','Settings'],[Heart,'心形 爱心 喜欢','Heart'],[Star,'星星 收藏','Star'],[User,'用户 个人','User'],[Users,'团队 群组','Users'],[Menu,'菜单','Menu'],[X,'关闭 取消','Close X'],[Plus,'添加 加号','Plus'],[Minus,'减少 减号','Minus'],[Check,'勾选 完成','Check'],[ChevronRight,'更多 下一个','Chevron Right'],[ArrowLeft,'返回 左箭头','Arrow Left'],[ArrowRight,'前进 右箭头','Arrow Right'],[Camera,'相机 拍照','Camera'],[Image,'图片 相册','Image'],[Mail,'邮件 信封','Mail'],[Bell,'通知 铃铛','Bell'],[MapPin,'位置 地图 定位','Map Pin'],[Calendar,'日历 日期','Calendar'],[Clock,'时间 时钟','Clock'],[Cloud,'云 天气','Cloud'],[Download,'下载','Download'],[Upload,'上传','Upload'],[Trash2,'删除 垃圾桶','Trash'],[Pencil,'编辑 铅笔','Pencil Edit'],[Copy,'复制','Copy'],[Share2,'分享','Share'],[ShoppingCart,'购物车','Shopping Cart'],[Bookmark,'书签 收藏','Bookmark'],[Lock,'锁 安全','Lock'],[Eye,'查看 眼睛','Eye'],[Play,'播放','Play'],[Pause,'暂停','Pause'],[File,'文件','File'],[Folder,'文件夹','Folder'],[MessageCircle,'消息 对话','Message Circle'],[Phone,'电话','Phone'],[Sun,'太阳 亮色','Sun'],[Moon,'月亮 深色','Moon'],[Music,'音乐','Music'],[Globe,'地球 网络','Globe'],[Send,'发送','Send'],[RefreshCw,'刷新','Refresh'],[Link,'链接','Link'],[ChartBar,'图表 数据','Chart Bar'],[Shield,'盾牌 安全','Shield'],[Wallet,'钱包','Wallet'],[Compass,'指南针 探索','Compass'],[Mountain,'山峰','Mountain']
]
export function Icons({query,insert}:{query:string,insert:StudioProps['insert']}) {
  const results=icons.filter(([,cn,en])=>matches(query,cn,en,en.replaceAll(' ','')))
  return <><details><summary>Lucide 0.562.0 · ISC / MIT 许可 · {results.length} 个</summary><pre style={{whiteSpace:'pre-wrap'}}>{license}</pre></details>
    <div className="as-icons">{results.map(([Icon,cn,en])=><button key={en} title={cn+' · '+en} aria-label={'插入 '+cn+' '+en} onClick={e=>{
      const svg=e.currentTarget.querySelector('svg')!.cloneNode(true) as SVGElement
      svg.setAttribute('aria-label',en); svg.removeAttribute('aria-hidden')
      insert(`<!-- ${license.replaceAll('--','—')} -->${svg.outerHTML}`)
    }}><Icon size={24}/>{cn.split(' ')[0]}</button>)}</div></>
}
const fonts=['system-ui','serif','sans-serif','monospace','Arial','Segoe UI','Georgia','Times New Roman','Verdana','Courier New','Microsoft YaHei','SimSun','SimHei','PingFang SC','Noto Sans SC','Inter','Roboto']
const aliases:Record<string,string>={'Microsoft YaHei':'微软雅黑','SimSun':'宋体','SimHei':'黑体','PingFang SC':'苹方','Noto Sans SC':'思源黑体'}
export function Fonts({query,studio:s}:{query:string,studio:StudioProps}) {
  const [status,setStatus]=useState<Record<string,boolean>>({})
  useEffect(()=>{
    let active=true
    void Promise.all(fonts.map(async (name,i)=>{
      try {if (i>=4) await new FontFace('localProbe',`local("${name}")`).load(); return [name,true]}
      catch {return [name,false]}
    })).then(pairs=>{if (active) setStatus(Object.fromEntries(pairs))})
    return ()=>{active=false}
  },[])
  return <><div className="muted">仅引用本机字体，不打包字体文件。请自行核实商用许可。缺字回退到系统字体；选择画布文字后应用。</div>
    {fonts.filter(name=>matches(query,name,aliases[name]||'')).map(name=>{
      const family=`${name.includes(' ')?`"${name}"`:name}, system-ui, sans-serif`
      return <div className="row" key={name}><div style={{flex:1}}><span>{aliases[name]||name}</span><div style={{fontFamily:family,fontSize:17}}>山野 Aa 123</div></div>
        <button className="btn" disabled={!status[name] || !s.selection.elementId || !s.frame || s.frame.locked} onClick={()=>s.commit('应用字体',p=>{
          const f=getFrame(p,s.frame?.id)
          if (f && !f.locked) f.html=patchElement(f.html,s.selection.elementId!,{style:{'font-family':family}})
        })}>{status[name]===undefined?'检测中':status[name]?'应用':'缺失 / 回退'}</button></div>
    })}</>
}

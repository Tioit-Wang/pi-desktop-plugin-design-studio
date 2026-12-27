import {useEffect,useRef,useState} from 'react'
import {uid,type Asset,type StudioProps} from '../../model'
import {crop,hex,palette,validImage} from './library'

const initial={size:100,x:50,y:50,gray:0,brightness:100,mask:'无'}
export function Editor({asset,studio:s,save}:{asset:Asset,studio:StudioProps,save:(a:Asset)=>void}) {
  const [edit,set]=useState(initial), [colors,setColors]=useState<string[]>([]), [sample,pick]=useState('')
  const canvas=useRef<HTMLCanvasElement>(null)
  const [image,loaded]=useState<HTMLImageElement>()
  const [error,fail]=useState(false)
  useEffect(()=>{
    const img=new Image()
    img.onload=()=>loaded(img); img.onerror=()=>fail(true); img.src=asset.data
    return ()=>{img.onload=img.onerror=null}
  },[asset.data])
  useEffect(()=>{
    const c=canvas.current
    if (!c || !image) return
    const box=crop(image.naturalWidth,image.naturalHeight,edit.x,edit.y,edit.size)
    const k=Math.min(1,2048/Math.max(box.width,box.height))
    c.width=Math.max(1,Math.round(k*box.width)); c.height=Math.max(1,Math.round(k*box.height))
    const ctx=c.getContext('2d',{willReadFrequently:true})!
    ctx.filter=`grayscale(${edit.gray}%) brightness(${edit.brightness}%)`
    if (edit.mask==='椭圆') ctx.ellipse(c.width/2,c.height/2,c.width/2,c.height/2,0,0,Math.PI*2)
    if (edit.mask==='圆角') ctx.roundRect(0,0,c.width,c.height,Math.min(c.width,c.height)*.16)
    if (edit.mask!=='无') ctx.clip()
    ctx.drawImage(image,box.left,box.top,box.width,box.height,0,0,c.width,c.height)
    setColors(palette(ctx.getImageData(0,0,c.width,c.height).data)); pick('')
  },[image,edit])
  function slider(key:Exclude<keyof typeof initial,'mask'>,title:string,min=0,max=100) {
    return <label className="row">{title}<input style={{flex:1}} aria-label={title} type="range" min={min} max={max} value={edit[key]} onChange={e=>set({...edit,[key]:+e.target.value})}/>{edit[key]}%</label>
  }
  return <section className="stack as-edit">
    {error?'无法解码图片':<canvas ref={canvas} title="单击局部取色" onClick={e=>{
      const c=e.currentTarget, r=c.getBoundingClientRect()
      const pixel=c.getContext('2d')!.getImageData((e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height,1,1).data
      pick(pixel[3]?hex(pixel):'透明')
    }}/>}
    <div className="row">局部取色 <output>{sample||'点击图像'}</output></div>
    <div className="row">提取色板{colors.map(color=><button key={color} style={{background:color,width:28,height:26,borderRadius:5,border:'1px solid var(--border)'}} title={color} aria-label={'选色 '+color} onClick={()=>pick(color)}/>)}</div>
    <div className="row"><button className="btn" disabled={!sample.startsWith('#')} onClick={()=>s.commit('保存取色',p=>{p.tokens[uid('sample')]=sample})}>保存取色到变量</button>
      <button className="btn" disabled={!colors.length} onClick={()=>s.commit('保存提取色板',p=>{for (const color of colors) p.tokens[uid('swatch')]=color})}>保存色板到变量</button></div>
    {slider('size','裁剪比例',5)}{slider('x','水平位置')}{slider('y','垂直位置')}{slider('gray','灰度')}{slider('brightness','亮度',10,200)}
    <label className="row">蒙版<select className="field" value={edit.mask} onChange={e=>set({...edit,mask:e.target.value})}>{['无','椭圆','圆角'].map(mask=><option key={mask}>{mask}</option>)}</select></label>
    <div className="muted">原图保持不变 · PNG 副本最长边 2048 px</div>
    <div className="row"><button className="btn" onClick={()=>set(initial)}>恢复原图</button>
      <button className="btn primary" disabled={!image} onClick={()=>{
        const data=canvas.current!.toDataURL()
        if (!validImage(data)) return s.notify('副本过大，请缩小裁剪范围')
        save({id:uid('asset'),name:asset.name+' · 副本.png',kind:'image',data,tags:[asset.id]})
      }}>保存副本</button></div>
  </section>
}

import {makeProject,makeFrame} from '../model'
export function example(){
  const p=makeProject('山野旅行 · 移动端')
  const b=p.boards[0];b.id='mobile';b.name='移动端'
  const style=`<style>*{box-sizing:border-box}body{margin:0;background:#f7f8f2;color:#1a372c;font:16px/1.6 system-ui}main{padding:30px 24px}h1{font-size:34px;letter-spacing:1px;margin:20px 0}button{border:0;border-radius:24px;padding:14px 25px;color:white;background:#1d5946;font:inherit}figure{height:262px;margin:24px 0;border-radius:24px;background:radial-gradient(circle at 68% 21%,#ffedb7 0 7%,transparent 7.4%),linear-gradient(150deg,transparent 54%,#315d4d 54.3%),linear-gradient(28deg,#68977a 46%,transparent 46.2%),linear-gradient(#bbd7cd,#fbeed4)}small{color:#497262;letter-spacing:3px}p{margin:8px 0 24px;color:#52695d}</style>`
  b.frames.push({...makeFrame('发现',`${style}<main data-ds-id="root"><small>FIELD NOTES　/　01</small><h1 data-ds-id="hero">发现山野</h1><p>把周末留给一条不熟悉的小路。</p><figure></figure><button data-ds-id="cta">探索路线</button></main>`),id:'home'},
    {...makeFrame('路线详情',`${style}<main><small>TRAIL　/　02</small><h1>溪谷环线</h1><figure></figure><p>6.8 公里　·　约 2 小时　·　初级</p><button>收藏路线</button></main>`,390,844,480),id:'detail'})
  return p
}

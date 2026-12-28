// 墨线 INKLINE · 官网样式（按页拆分，避免把整站 CSS 重复塞进每个画布；令牌由运行时注入 :root）
// 约定：只用具体属性过渡（background-color / transform 等），不使用 transition:all；动效缓动取 var(--ease)。
export const BASE_CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font-family:var(--font-body);font-size:16px;line-height:1.62;-webkit-font-smoothing:antialiased}
[hidden]{display:none!important}
img,svg{display:block;max-width:100%}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer}
:focus-visible{outline:2px solid var(--focus);outline-offset:3px}
::selection{background:var(--accent);color:#fff}
h1,h2,h3,h4,p,ul,dl,dd,dt,figure{margin:0}
.mono{font-family:var(--font-mono);font-size:11px;letter-spacing:.18em;text-transform:uppercase}
.eyebrow{display:inline-flex;align-items:center;gap:10px;font-family:var(--font-mono);font-size:11.5px;font-weight:600;letter-spacing:.2em;color:var(--text-2);text-transform:uppercase}
.eyebrow i{display:inline-block;flex:none;width:8px;height:8px;background:var(--accent)}
.top-anchor{display:block;width:0;height:0}
.site-head{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:clamp(12px,2.6vw,40px);height:var(--nav-h);padding:0 clamp(20px,4.6vw,72px);background:var(--bg);border-bottom:1px solid var(--border)}
.brand{display:inline-flex;align-items:center;gap:10px;flex:none;padding:6px 4px;border:0;border-radius:6px;background:none;color:var(--text)}
.brand svg{width:30px;height:30px;flex:none}
.brand-cn{font-size:20px;font-weight:800;line-height:1;letter-spacing:.06em}
.brand-en{font-family:var(--font-mono);font-size:9.5px;font-weight:600;line-height:1;letter-spacing:.24em;color:var(--text-soft);padding-top:2px}
.nav{display:flex;align-items:center;gap:clamp(12px,2.2vw,32px);min-width:0}
.nav-link{position:relative;display:inline-flex;align-items:center;padding:10px 2px;border:0;background:none;font-size:14px;font-weight:500;line-height:1;letter-spacing:.05em;color:var(--text);opacity:.8;white-space:nowrap;transition:opacity .18s,color .18s}
button.nav-link:hover{opacity:1;color:var(--accent)}
.nav-link[aria-current=page]{opacity:1}
.nav-link[aria-current=page]::after{content:"";position:absolute;left:2px;right:2px;bottom:2px;height:2px;background:var(--accent)}
.nav-cta{display:inline-flex;align-items:center;gap:8px;flex:none;height:40px;margin-left:auto;padding:0 17px;border:1px solid var(--ink);border-radius:8px;background:var(--ink);color:var(--paper);font-size:13px;font-weight:600;line-height:1;letter-spacing:.06em;white-space:nowrap;transition:background-color .18s,border-color .18s,transform .18s var(--ease)}
.nav-cta svg{width:14px;height:14px}
.nav-cta:hover{background:var(--accent);border-color:var(--accent);transform:translateY(-1px)}
.nav-cta:active{transform:translateY(0) scale(.98)}
.lp-cmp-btn{transition:background-color .18s,border-color .18s,color .18s,transform .18s var(--ease)}
.lp-cmp-btn:hover{--btn-bg:var(--accent-press);--btn-bd:var(--accent-press);transform:translateY(-1px)}
.lp-cmp-btn-ghost:hover{--btn-bg:var(--ink);--btn-bd:var(--ink);--btn-fg:var(--paper)}
.lp-cmp-btn:hover svg{transform:translateX(4px)}
.lp-cmp-btn:active{transform:translateY(0) scale(.985)}
.lp-cmp-btn:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.lp-cmp-btn[disabled]{pointer-events:none}
.lp-cmp-btn svg{transition:transform .2s var(--ease)}
@media (max-width:960px){.brand-en{display:none}}
@media (max-width:760px){.site-head{gap:10px;padding:0 16px}.brand-cn{font-size:18px}.nav{display:none}.head-tel{display:none}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{transition-duration:.01ms!important;animation-duration:.01ms!important}.lp-cmp-btn:hover,.nav-cta:hover{transform:none}}
`;

export const HOME_CSS = `
.svg-lab{font-family:var(--font-mono);font-size:9.5px;letter-spacing:.1em}
.hero{display:grid;grid-template-columns:minmax(0,1.04fr) minmax(0,.96fr);grid-template-rows:1fr auto;column-gap:clamp(16px,3.4vw,56px);min-height:calc(100svh - var(--nav-h));padding:clamp(18px,3vh,40px) clamp(20px,4.6vw,72px) 0}
.hero-copy{align-self:center;min-width:0;padding-bottom:clamp(14px,2.4vh,30px)}
.hero h1{margin-top:20px;font-family:var(--font-display);font-weight:800;font-size:clamp(46px,5.3vw,86px);line-height:1.03;letter-spacing:-.03em}
.accent{color:var(--accent)}
.hero .lede{max-width:31em;margin-top:24px;font-size:clamp(15px,1.2vw,17px);line-height:1.78;color:var(--text-2)}
.hero-actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:30px}
.hero-note{display:flex;flex-wrap:wrap;gap:6px 22px;margin-top:24px;padding:0;list-style:none;font-size:13px;color:var(--text-soft)}
.hero-note li{display:flex;align-items:center;gap:9px}
.hero-note li::before{content:"";width:14px;height:1px;background:var(--accent)}
.art{position:relative;align-self:center;min-width:0}
.art>svg{width:100%;height:auto}
.tag-precision{position:absolute;top:5%;right:1%;display:flex;flex-direction:column;gap:5px;min-width:126px;padding:11px 14px 12px;background:var(--surface);border:1px solid var(--border);border-radius:12px;box-shadow:0 18px 34px -24px rgba(20,24,28,.55)}
.tag-precision .mono{font-size:9.5px;color:var(--text-soft);letter-spacing:.14em}
.tag-precision b{font-family:var(--font-display);font-weight:600;font-size:26px;line-height:1;letter-spacing:-.01em;white-space:nowrap}
.tag-precision b small{font-size:13px;font-weight:500;color:var(--text-soft);margin-left:2px}
.tag-fig{position:absolute;left:1%;bottom:3.5%;display:flex;align-items:center;gap:9px;font-family:var(--font-mono);font-size:9.5px;font-weight:600;letter-spacing:.18em;color:var(--text-soft)}
.tag-fig i{width:26px;height:1px;background:var(--text-soft)}
.hero-specs{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin-top:clamp(8px,1.8vh,22px);border-top:1px solid var(--border)}
.spec{display:flex;flex-direction:column;gap:5px;min-width:0;padding:16px 0 18px clamp(12px,1.6vw,24px);border-left:1px solid var(--border)}
.spec:first-child{border-left:0;padding-left:0}
.spec b{font-family:var(--font-display);font-weight:600;font-size:clamp(22px,2.2vw,33px);line-height:1;letter-spacing:-.015em;white-space:nowrap}
.spec b small{font-size:.5em;font-weight:500;color:var(--text-soft);margin-left:2px}
.spec span{font-size:12px;letter-spacing:.06em;color:var(--text-soft)}
.section{padding:clamp(48px,7.6vh,88px) clamp(20px,4.6vw,72px)}
.sec-head{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,340px);gap:16px 48px;align-items:end;margin-bottom:clamp(24px,3.6vh,42px)}
.sec-head h2{margin-top:14px;font-family:var(--font-display);font-weight:800;font-size:clamp(30px,3.3vw,48px);line-height:1.08;letter-spacing:-.02em}
.sec-note{font-size:14px;line-height:1.78;color:var(--text-soft)}
.scenes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(14px,1.8vw,24px)}
.scene{display:flex;flex-direction:column;min-width:0;min-height:286px;padding:24px 24px 22px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-l);transition:transform .26s var(--ease),border-color .2s,box-shadow .26s var(--ease)}
.scene:hover{transform:translateY(-4px);border-color:rgba(20,24,28,.45);box-shadow:0 26px 44px -36px rgba(20,24,28,.5)}
.scene-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.scene-top>.mono{font-size:11px;color:var(--text-soft);padding-top:6px}
.scene-ico{display:grid;place-items:center;width:54px;height:54px;border-radius:14px;background:var(--accent-soft);color:var(--accent-press)}
.scene-ico svg{width:28px;height:28px}
.scene h3{margin-top:20px;font-size:21px;font-weight:800;letter-spacing:.01em}
.scene p{margin:8px 0 20px;font-size:14px;line-height:1.75;color:var(--text-2)}
.scene-meta{display:flex;gap:26px;margin-top:auto;padding-top:16px;border-top:1px solid var(--border)}
.scene-meta dt{font-family:var(--font-mono);font-size:9.5px;letter-spacing:.14em;color:var(--text-soft);text-transform:uppercase}
.scene-meta dd{margin-top:4px;font-family:var(--font-display);font-size:14.5px;font-weight:600;white-space:nowrap}
.band{background:var(--ink);color:var(--paper)}
.tech{display:grid;grid-template-columns:minmax(0,.94fr) minmax(0,1.06fr);gap:clamp(24px,4.4vw,68px);align-items:center;padding:clamp(46px,7vh,84px) clamp(20px,4.6vw,72px)}
.band .eyebrow{color:#BDB7AA}
.tech h2{margin-top:14px;font-family:var(--font-display);font-weight:800;font-size:clamp(28px,3.1vw,46px);line-height:1.12;letter-spacing:-.02em}
.tech-lede{max-width:33em;margin-top:16px;font-size:14.5px;line-height:1.8;color:#C6C0B3}
.tech-list{list-style:none;margin:22px 0 0;padding:0}
.tech-list li{display:grid;grid-template-columns:20px 148px minmax(0,1fr) auto;gap:8px 14px;align-items:baseline;padding:13px 0;border-top:1px solid rgba(244,240,231,.17)}
.tech-list .mono{font-size:10px;color:#FF9C7A}
.tech-list strong{font-size:14.5px;font-weight:700;letter-spacing:.02em}
.tech-list li>span:nth-child(3){font-size:13px;line-height:1.65;color:#B5AFA2}
.tech-list em{font-style:normal;font-family:var(--font-mono);font-size:12.5px;color:var(--paper);white-space:nowrap}
.tech-art{min-width:0}
.tech-art>svg{width:100%;height:auto}
.tech-cap{margin-top:10px;font-size:9.5px;color:#8F897D;letter-spacing:.18em}
.cta-band{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:22px 36px;padding:clamp(36px,5.6vh,60px) clamp(20px,4.6vw,72px);background:var(--surface-2);border-top:1px solid var(--border)}
.cta-band h2{margin-top:12px;font-family:var(--font-display);font-weight:800;font-size:clamp(28px,3vw,44px);line-height:1.1;letter-spacing:-.02em}
.cta-note{margin-top:10px;max-width:34em;font-size:14px;color:var(--text-2)}
.cta-actions{display:flex;flex-wrap:wrap;gap:12px}
.site-foot{display:grid;grid-template-columns:1.5fr .8fr .9fr;gap:24px 40px;padding:38px clamp(20px,4.6vw,72px) 26px;border-top:1px solid var(--border);font-size:13px;color:var(--text-soft)}
.foot-brand{display:flex;align-items:flex-start;gap:13px}
.foot-brand img{width:30px;height:30px;border-radius:7px;flex:none}
.foot-brand strong{display:block;font-size:15px;color:var(--text);letter-spacing:.04em}
.foot-brand p{max-width:23em;margin-top:5px;line-height:1.7}
.foot-col{display:flex;flex-direction:column;align-items:flex-start;gap:3px}
.foot-col h4{margin:3px 0 8px;font-size:10px;color:var(--text-soft)}
.foot-col p{margin:0 0 5px}
.foot-link{padding:4px 0;border:0;border-bottom:1px solid transparent;background:none;font-size:13px;color:var(--text);text-align:left;transition:color .16s,border-color .16s}
.foot-link:hover{color:var(--accent);border-color:var(--accent)}
.foot-bottom{grid-column:1/-1;display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 24px;margin-top:4px;padding-top:16px;border-top:1px solid var(--border);font-size:12px}
@media (max-width:1080px){.tech-list li{grid-template-columns:20px 124px minmax(0,1fr) auto}}
@media (max-width:960px){.hero{grid-template-columns:minmax(0,1fr);min-height:0;padding-top:26px;row-gap:8px}.hero-copy{padding-bottom:0}.art{width:100%;max-width:600px;margin:4px auto 0}.hero-specs{margin-top:22px}.sec-head{grid-template-columns:minmax(0,1fr)}.scenes{grid-template-columns:minmax(0,1fr)}.scene{min-height:0}.scene p{margin-bottom:18px}.tech{grid-template-columns:minmax(0,1fr)}.tech-art{max-width:560px}.site-foot{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.foot-brand{grid-column:1/-1}}
@media (max-width:760px){.hero{padding:18px 16px 0}.hero h1{margin-top:16px;font-size:clamp(40px,11.4vw,58px)}.hero .lede{margin-top:16px;font-size:15px;line-height:1.75}.hero-actions{gap:10px;margin-top:22px}.hero-note{gap:4px 16px;margin-top:18px;font-size:12.5px}.art{margin-top:6px}.tag-precision{top:2%;right:0;min-width:0;padding:8px 10px 9px;border-radius:10px}.tag-precision .mono{font-size:8.5px;letter-spacing:.08em}.tag-precision b{font-size:19px}.tag-fig{display:none}.hero-specs{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:16px}.spec{padding:13px 0 14px 12px}.spec:nth-child(odd){border-left:0;padding-left:0}.spec:nth-child(n+3){border-top:1px solid var(--border)}.spec b{font-size:24px}.section{padding:44px 16px}.sec-head{margin-bottom:22px}.scene{padding:20px 18px 18px}.tech{padding:44px 16px}.tech-list li{grid-template-columns:18px minmax(0,1fr) auto;gap:4px 10px}.tech-list li>span:nth-child(3){grid-column:2/-1}.tech-list em{grid-row:1;grid-column:3}.cta-band{padding:36px 16px}.cta-actions{width:100%}.site-foot{grid-template-columns:minmax(0,1fr);gap:20px;padding:30px 16px 22px}}
@media (prefers-reduced-motion:reduce){.scene:hover{transform:none}}
`;

export const PRODUCT_CSS = `
.svg-lab{font-family:var(--font-mono);font-size:9.5px;letter-spacing:.1em}
.form-foot{margin-top:10px;font-size:12px;line-height:1.6;color:var(--text-soft)}
.product{display:grid;grid-template-columns:minmax(0,1.04fr) minmax(0,.96fr);gap:clamp(24px,3.4vw,56px);align-items:center;padding:clamp(24px,3.4vh,40px) clamp(20px,4.6vw,72px) clamp(20px,3vh,32px)}
.stage{position:relative;min-width:0;padding:18px 18px 14px;background:var(--surface-2);border:1px solid var(--border);border-radius:var(--radius-l)}
.stage-top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:6px;color:var(--text-2)}
.chip-static{display:inline-flex;align-items:center;height:26px;padding:0 10px;border:1px solid var(--border);border-radius:999px;background:var(--surface);font-size:11.5px;color:var(--text-2);white-space:nowrap}
.stage-svg{width:100%;height:auto}
.stage-foot{display:flex;flex-wrap:wrap;gap:6px 22px;margin-top:4px;padding-top:12px;border-top:1px solid var(--border);color:var(--text-soft)}
.info{min-width:0}
.info .eyebrow{margin-bottom:18px}
.seg{display:inline-flex;gap:4px;margin-bottom:20px;padding:4px;background:var(--surface-2);border:1px solid var(--border);border-radius:10px}
.seg-btn{height:38px;padding:0 18px;border:0;border-radius:7px;background:transparent;font-size:13.5px;font-weight:600;color:var(--text-2);transition:background-color .18s,color .18s}
.seg-btn:hover{color:var(--text)}
.seg-btn[aria-pressed=true]{background:var(--ink);color:var(--paper)}
.seg-btn:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.info h1{font-family:var(--font-display);font-weight:800;font-size:clamp(40px,4.2vw,64px);line-height:1.02;letter-spacing:-.02em}
.tagline{margin-top:12px;font-family:"Songti SC","Noto Serif SC","SimSun",serif;font-size:clamp(19px,1.8vw,24px);font-weight:700;letter-spacing:.04em}
.info-lede{max-width:34em;min-height:5.4em;margin-top:14px;font-size:15.5px;line-height:1.78;color:var(--text-2)}
.key-specs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));margin-top:22px;border-top:1px solid var(--border);border-bottom:1px solid var(--border)}
.key-specs>div{min-width:0;padding:14px 0 13px 14px;border-left:1px solid var(--border)}
.key-specs>div:first-child{border-left:0;padding-left:0}
.key-specs dt{font-size:11.5px;letter-spacing:.05em;color:var(--text-soft)}
.key-specs dd{margin-top:5px;font-family:var(--font-display);font-weight:600;font-size:clamp(21px,2vw,28px);line-height:1;letter-spacing:-.01em;white-space:nowrap}
.key-specs dd small{font-size:.5em;font-weight:500;color:var(--text-soft);margin-left:2px}
.info-buy{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px 20px;margin-top:22px}
.price span{display:block;margin-bottom:6px;color:var(--text-soft)}
.price b{font-family:var(--font-display);font-weight:600;font-size:clamp(24px,2.2vw,30px);letter-spacing:-.01em}
.price b small{font-family:var(--font-body);font-size:13px;font-weight:500;color:var(--text-soft);margin-left:2px}
.info-actions{display:flex;flex-wrap:wrap;gap:10px}
.product-band{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(16px,2.6vw,40px);padding:24px clamp(20px,4.6vw,72px) 26px;background:var(--ink);color:var(--paper)}
.product-band>div{min-width:0;padding-left:clamp(14px,1.6vw,24px);border-left:1px solid rgba(244,240,231,.18)}
.product-band>div:first-child{padding-left:0;border-left:0}
.product-band .mono{color:#FF9C7A}
.product-band b{display:block;margin:8px 0 6px;font-size:16.5px}
.product-band p{font-size:13px;line-height:1.7;color:#BDB7AA}
@media (max-width:960px){.product{grid-template-columns:minmax(0,1fr);align-items:start}.stage{max-width:640px}}
@media (max-width:760px){.product{gap:18px;padding:16px 16px 20px}.stage{padding:12px 12px 10px}.info .eyebrow{margin-bottom:14px;font-size:10.5px;letter-spacing:.14em}.seg{margin-bottom:16px}.info h1{font-size:clamp(38px,11vw,52px)}.info-lede{min-height:0;font-size:14.5px}.key-specs{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:18px}.key-specs>div{padding:12px 0 12px 12px}.key-specs>div:nth-child(odd){border-left:0;padding-left:0}.key-specs>div:nth-child(n+3){border-top:1px solid var(--border)}.key-specs dd{font-size:24px}.info-buy{margin-top:18px}.info-actions{width:100%}.info-actions .lp-cmp-btn{flex:1 1 auto}.product-band{grid-template-columns:minmax(0,1fr);gap:14px;padding:22px 16px 24px}.product-band>div{padding:14px 0 0;border-left:0;border-top:1px solid rgba(244,240,231,.18)}.product-band>div:first-child{padding-top:0;border-top:0}}
`;

export const BOOK_CSS = `
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;height:var(--btn-h);padding:0 22px;border:1px solid transparent;border-radius:8px;font-size:15px;font-weight:600;line-height:1;letter-spacing:.03em;white-space:nowrap;transition:background-color .18s,border-color .18s,color .18s,transform .18s var(--ease)}
.btn svg{width:16px;height:16px;transition:transform .22s var(--ease)}
.btn:hover svg{transform:translateX(4px)}
.btn:active{transform:translateY(1px) scale(.985)}
.btn-primary{background:var(--accent);border-color:var(--accent);color:#fff}
.btn-primary:hover{background:var(--accent-press);border-color:var(--accent-press)}
.btn-primary:focus-visible{outline-color:var(--ink)}
.btn-ghost{background:transparent;border-color:var(--text);color:var(--text)}
.btn-ghost:hover{background:var(--text);color:var(--bg)}
.btn-lg{height:54px;padding:0 28px;font-size:16px}
.form-foot{margin-top:10px;font-size:12px;line-height:1.6;color:var(--text-soft)}
.head-tel{margin-left:auto;font-family:var(--font-mono);font-size:10.5px;letter-spacing:.1em;color:var(--text-soft);white-space:nowrap}
.book{display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);gap:clamp(24px,4.2vw,68px);align-items:center;min-height:calc(100svh - var(--nav-h));padding:clamp(22px,3.4vh,40px) clamp(20px,4.6vw,72px) clamp(20px,3vh,34px)}
.book-copy{min-width:0}
.book h1{margin-top:18px;font-family:var(--font-display);font-weight:800;font-size:clamp(36px,3.9vw,58px);line-height:1.08;letter-spacing:-.025em}
.book .lede{max-width:29em;margin-top:18px;font-size:15.5px;line-height:1.78;color:var(--text-2)}
.assure{list-style:none;margin:22px 0 0;padding:0}
.assure li{display:flex;align-items:flex-start;gap:13px;padding:12px 0;border-top:1px solid var(--border)}
.assure-ico{display:grid;place-items:center;flex:none;width:26px;height:26px;margin-top:1px;border-radius:50%;background:var(--accent-soft);color:var(--accent-press)}
.assure strong{display:block;font-size:14.5px;font-weight:700}
.assure div span{display:block;margin-top:2px;font-size:13px;line-height:1.6;color:var(--text-soft)}
.mono-note{display:flex;align-items:flex-start;gap:9px;margin-top:22px;font-family:var(--font-mono);font-size:10px;line-height:1.75;letter-spacing:.1em;color:var(--text-soft);text-transform:uppercase}
.mono-note i{flex:none;width:6px;height:6px;margin-top:5px;background:var(--accent)}
.form-card{min-width:0;padding:clamp(20px,2.4vw,32px);background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-l);box-shadow:0 34px 64px -50px rgba(20,24,28,.55)}
.form-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:16px}
.form-head h2{font-size:19px;font-weight:800}
.form-head .mono{font-size:10px;color:var(--text-soft)}
.alert{display:flex;align-items:flex-start;gap:9px;margin-bottom:14px;padding:11px 13px;background:#FDEDE6;border:1px solid #F2B7A2;border-left:4px solid var(--accent);border-radius:8px;font-size:13px;line-height:1.6;color:#8A2A0E}
.alert svg{flex:none;width:16px;height:16px;margin-top:2px}
.alert strong{font-weight:700}
.fgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px 16px}
.field{display:flex;flex-direction:column;gap:6px;min-width:0}
.field>span:first-child{font-size:12.5px;font-weight:600;letter-spacing:.05em;color:var(--text-2)}
.field em{font-style:normal;margin-left:2px;color:var(--accent)}
.field-full{grid-column:1/-1}
.field input,.field select{width:100%;min-width:0;height:44px;padding:0 13px;border:1px solid var(--border);border-radius:8px;background:var(--bg);font-size:14.5px;color:var(--text);transition:border-color .16s,background-color .16s,box-shadow .16s}
.field input::placeholder{color:#9B978D}
.field input:hover,.field select:hover{border-color:#9B9589}
.field input:focus,.field select:focus{border-color:var(--ink);background:#fff;box-shadow:0 0 0 3px rgba(232,69,28,.18)}
.field input:focus:not(:focus-visible),.field select:focus:not(:focus-visible){outline:none}
.field select{appearance:none;-webkit-appearance:none;padding-right:34px;cursor:pointer}
.select-wrap{position:relative;display:block}
.select-wrap::after{content:"";position:absolute;top:50%;right:15px;width:7px;height:7px;margin-top:-6px;border-right:2px solid var(--text-2);border-bottom:2px solid var(--text-2);transform:rotate(45deg);pointer-events:none}
.slot-set{min-width:0;margin:14px 0 0;padding:0;border:0}
.slot-set legend{margin-bottom:8px;padding:0;font-size:12.5px;font-weight:600;letter-spacing:.05em;color:var(--text-2)}
.slot-set legend small{font-weight:400;color:var(--text-soft)}
.slot-row{display:flex;flex-wrap:wrap;gap:9px}
.chip{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 14px;border:1px solid var(--border);border-radius:8px;background:var(--bg);font-size:13.5px;color:var(--text);white-space:nowrap;transition:border-color .16s,background-color .16s,color .16s,transform .16s var(--ease)}
.chip:hover{border-color:var(--ink);transform:translateY(-1px)}
.chip:active{transform:translateY(0) scale(.98)}
.chip:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.chip-dot{display:grid;place-items:center;flex:none;width:15px;height:15px;border:1.5px solid currentColor;border-radius:50%;opacity:.75}
.chip-on{display:grid;place-items:center;width:10px;height:10px}.chip-on svg{width:10px;height:10px}
.chip:has(.chip-on:not([hidden])){border-color:var(--ink);background:var(--ink);color:var(--paper)}
.chip:has(.chip-on:not([hidden])) .chip-dot{opacity:1;border-color:var(--paper)}
.consent{display:flex;align-items:flex-start;gap:9px;margin-top:14px;font-size:12.5px;line-height:1.6;color:var(--text-soft);cursor:pointer}
.consent input{flex:none;width:17px;height:17px;margin:2px 0 0;accent-color:var(--accent)}
.consent em{font-style:normal;color:var(--text-2)}
.form-actions{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:18px}
@media (max-width:960px){.book{grid-template-columns:minmax(0,1fr)}.form-card{max-width:640px}}
@media (max-width:760px){.book{gap:22px;padding:18px 16px 26px}.book h1{font-size:clamp(34px,9.8vw,44px)}.assure{margin-top:18px}.form-card{padding:20px 16px}.fgrid{grid-template-columns:minmax(0,1fr);gap:12px}.form-actions .btn{flex:1 1 auto}}
@media (prefers-reduced-motion:reduce){.chip:hover{transform:none}}
`;

export const SUCCESS_CSS = `
.dim{color:var(--text-soft)}
.head-tel{margin-left:auto;font-family:var(--font-mono);font-size:10.5px;letter-spacing:.1em;color:var(--text-soft);white-space:nowrap}
.done{display:grid;grid-template-columns:minmax(0,1.02fr) minmax(0,.98fr);gap:clamp(28px,4.6vw,72px);align-items:center;min-height:calc(100svh - var(--nav-h));padding:clamp(26px,4vh,48px) clamp(20px,4.6vw,72px)}
.done-copy{min-width:0}
.seal{display:grid;place-items:center;width:62px;height:62px;margin-bottom:22px;border-radius:50%;background:var(--accent);color:#fff}
.done h1{margin-top:18px;font-family:var(--font-display);font-weight:800;font-size:clamp(38px,4.4vw,64px);line-height:1.06;letter-spacing:-.025em}
.done .lede{max-width:30em;margin-top:20px;font-size:16px;line-height:1.78;color:var(--text-2)}
.done-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:30px;padding-top:20px;border-top:1px solid var(--border)}
.done-steps div{display:flex;flex-direction:column;gap:4px;min-width:0}
.done-steps .mono{font-size:9.5px;color:var(--accent-press)}
.done-steps strong{font-size:13.5px}
.done-steps div span:last-child{font-size:12px;line-height:1.6;color:var(--text-soft)}
.receipt{min-width:0;padding:clamp(20px,2.4vw,32px);background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-l);box-shadow:0 34px 64px -50px rgba(20,24,28,.55)}
.receipt-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding-bottom:16px;border-bottom:1px solid var(--border)}
.receipt-head h2{margin-top:6px;font-size:22px;font-weight:800}
.pill{display:inline-flex;align-items:center;gap:7px;flex:none;height:28px;padding:0 11px;border-radius:999px;background:var(--accent-soft);color:#9A2E0D;font-size:12px;font-weight:600;white-space:nowrap}
.pill i{width:6px;height:6px;border-radius:50%;background:var(--accent)}
.rlist{margin:0}
.rrow{display:grid;grid-template-columns:92px minmax(0,1fr);gap:12px;align-items:baseline;padding:11px 0}
.rrow+.rrow{border-top:1px solid var(--border)}
.rrow dt{font-size:12px;letter-spacing:.05em;color:var(--text-soft)}
.rrow dd{min-height:1.5em;font-size:15px;font-weight:600;overflow-wrap:anywhere}
.receipt-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}
.receipt-note{margin-top:14px;font-size:11.5px;line-height:1.7;color:var(--text-soft)}
@media (max-width:960px){.done{grid-template-columns:minmax(0,1fr)}.receipt{max-width:640px}}
@media (max-width:760px){.done{gap:22px;padding:20px 16px 28px}.done h1{font-size:clamp(36px,10.4vw,48px)}.receipt{padding:20px 16px}.rrow{grid-template-columns:78px minmax(0,1fr)}.done-steps{grid-template-columns:minmax(0,1fr);gap:12px;margin-top:24px}}
`;

export const SPEC_CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--text);font-family:var(--font-body);font-size:14px;line-height:1.6;-webkit-font-smoothing:antialiased}
h2,h3,p,ul,figure{margin:0}
.mono{font-family:var(--font-mono);font-size:10px;letter-spacing:.16em;text-transform:uppercase}
.sheet{display:flex;flex-direction:column;gap:19px;min-height:100vh;padding:28px 44px 26px}
.sheet-head{display:flex;align-items:center;justify-content:space-between;gap:20px;padding-bottom:13px;border-bottom:2px solid var(--ink)}
.sheet-brand{display:flex;align-items:center;gap:12px}
.sheet-brand strong{display:block;font-size:19px;font-weight:800;letter-spacing:.02em;line-height:1.2}
.sheet-brand span{display:block;margin-top:3px;color:var(--text-soft);font-size:9.5px;letter-spacing:.18em}
.spec-tag{font-family:var(--font-mono);font-size:10.5px;letter-spacing:.14em;padding:7px 12px;border:1px solid var(--ink);border-radius:999px;white-space:nowrap}
.sheet h2{display:flex;align-items:center;gap:10px;margin-bottom:11px;font-size:16px;font-weight:800;line-height:1.3}
.idx{display:inline-grid;place-items:center;min-width:28px;height:20px;padding:0 6px;background:var(--ink);color:var(--paper);font-family:var(--font-mono);font-size:10px;font-weight:600;border-radius:4px}
.swatches{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:10px}
.sw{min-width:0;border:1px solid var(--border);border-radius:10px;overflow:hidden;background:var(--surface)}
.sw i{display:block;height:54px}
.sw div{padding:7px 10px 8px}
.sw b{display:block;font-size:12px;line-height:1.3}
.sw code{display:block;margin-top:3px;font-family:var(--font-mono);font-size:9px;color:var(--text-soft);white-space:nowrap}
.spec-cols{display:grid;grid-template-columns:1.12fr .88fr;gap:16px}
.spec-block{min-width:0;padding:15px 18px;border:1px solid var(--border);border-radius:14px;background:var(--surface)}
.type-display{font-family:var(--font-display);font-weight:800;font-size:35px;line-height:1.08;letter-spacing:-.02em;margin-bottom:11px}
.type-rows{display:grid;gap:5px}
.type-row{display:grid;grid-template-columns:124px minmax(0,1fr);gap:10px;align-items:baseline;font-size:12.5px;color:var(--text-2)}
.type-row b{font-family:var(--font-mono);font-size:9.5px;font-weight:500;letter-spacing:.1em;color:var(--text-soft)}
.scale{display:flex;align-items:flex-end;gap:9px;margin:2px 0 13px}
.scale span{display:flex;flex-direction:column;align-items:center;gap:5px;font-family:var(--font-mono);font-size:9px;color:var(--text-soft)}
.scale i{display:block;height:26px;background:var(--surface-2);border:1px solid var(--ink);border-radius:3px}
.scale .hot{background:var(--accent);border-color:var(--accent)}
.radii{display:flex;gap:10px}
.radii span{display:grid;place-items:center;flex:1;height:44px;border:1px solid var(--ink);background:var(--paper);font-family:var(--font-mono);font-size:9.5px;color:var(--text-2)}
.rhythm-note{margin-top:10px;font-size:11.5px;line-height:1.7;color:var(--text-soft)}
.comp-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.comp-card{display:flex;flex-direction:column;align-items:flex-start;gap:7px;min-width:0;padding:12px 15px 13px;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.comp-card b{font-size:13px;line-height:1.3}
.comp-card p{font-size:11.5px;line-height:1.65;color:var(--text-soft)}
.comp-card code{font-family:var(--font-mono);font-size:9px;letter-spacing:.05em;color:var(--accent-press)}
.comp-stage{display:flex;flex-wrap:wrap;gap:8px;align-items:center;min-height:50px;padding:8px 0 2px}
.metrics-stage{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.assets-stage{display:flex;gap:14px;align-items:center;padding:8px 0 2px}
.assets-stage figure{display:flex;flex-direction:column;align-items:center;gap:6px}
.assets-stage img{width:46px;height:46px;border-radius:10px}
.assets-stage figcaption{font-family:var(--font-mono);font-size:8.5px;color:var(--text-soft)}
.rules{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.rule{padding:12px 18px 13px;border:1px solid var(--border);border-radius:14px;background:var(--surface)}
.rule h3{display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:12.5px;font-weight:800}
.rule h3 i{display:inline-block;width:8px;height:8px;background:var(--accent)}
.rule.dont h3 i{width:10px;height:2px;background:var(--muted)}
.rule ul{display:grid;gap:3px;padding:0;list-style:none}
.rule li{position:relative;padding-left:14px;font-size:12px;line-height:1.62;color:var(--text-2)}
.rule li::before{content:"";position:absolute;left:0;top:.66em;width:5px;height:5px;background:var(--accent)}
.rule.dont li::before{top:.8em;width:8px;height:1.5px;background:var(--muted)}
`;

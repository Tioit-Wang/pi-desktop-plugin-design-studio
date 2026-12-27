import {test, type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {revealScrollbars} from '../src/workspace/shell/scrollbars'

function fixture(t:TestContext){
  t.mock.timers.enable({apis:['setTimeout']})
  class Panel {
    marked=false
    constructor(public inside=true){}
    closest(selector:string){assert.equal(selector,'#root');return this.inside?this:null}
    setAttribute(k:string,v:string){assert.equal(k,'data-scrolling');assert.equal(v,'');this.marked=true}
    removeAttribute(k:string){assert.equal(k,'data-scrolling');this.marked=false}
  }
  const old=Object.getOwnPropertyDescriptor(globalThis,'HTMLElement')
  Object.defineProperty(globalThis,'HTMLElement',{configurable:true,value:Panel})
  let handler:((event:{target:unknown})=>void)|undefined
  const stop=revealScrollbars({
    getElementById(){return null},
    addEventListener(name:string,fn:typeof handler,options:object){assert.equal(name,'scroll');assert.deepEqual(options,{capture:true,passive:true});handler=fn},
    removeEventListener(name:string,fn:typeof handler,capture:boolean){assert.equal(name,'scroll');assert.equal(handler,fn);assert(capture);handler=undefined}
  } as unknown as Document)
  t.after(()=>{if(handler)stop();if(old)Object.defineProperty(globalThis,'HTMLElement',old);else Reflect.deleteProperty(globalThis,'HTMLElement')})
  return {stop,Panel,scroll:(target:unknown)=>handler?.({target}),tick:(ms:number)=>t.mock.timers.tick(ms)}
}
test('DS-21 scroll hold lasts 300ms from the last event, not the first',t=>{
  const {Panel,scroll,tick}=fixture(t),el=new Panel();scroll(el);tick(250);scroll(el);tick(299);assert(el.marked);tick(1);assert(!el.marked)
})
test('DS-21 nested panels have independent holds and do not mark unrelated surfaces',t=>{
  const {Panel,scroll,tick}=fixture(t),a=new Panel(),b=new Panel(),other=new Panel(false);scroll(a);tick(200);scroll(b);scroll(other);scroll(null);tick(100);assert(!a.marked&&b.marked&&!other.marked);tick(200);assert(!b.marked)
})
test('DS-21 closing the view cancels pending hides, clears marks and removes the listener',t=>{
  const {Panel,scroll,tick,stop}=fixture(t),a=new Panel(),b=new Panel();scroll(a);scroll(b);assert(a.marked&&b.marked);stop();scroll(b);tick(500);assert(!a.marked&&!b.marked)
})
test('DS-21 a PI panel owning the scrolling marker does not get a second timer',()=>{
  const stop=revealScrollbars({getElementById(id:string){assert.equal(id,'pi-plugin-scrollbars');return {}}} as unknown as Document)
  stop()
})

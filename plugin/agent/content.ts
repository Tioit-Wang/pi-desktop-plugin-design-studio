import { parse, serialize, type DefaultTreeAdapterTypes as Tree } from 'parse5';
import { requireThat } from './schema';

const unsafe = '仅支持静态设计内容；脚本、外链、动态绑定或敏感属性不能写入';
const tags=new Set(('html head body title style main article aside header footer section nav div span p h1 h2 h3 h4 h5 h6 small strong em b i u s del ins sub sup time mark a br hr pre code blockquote ul ol li dl dt dd figure figcaption picture img table thead tbody tfoot tr th td caption col colgroup button input label select option optgroup textarea fieldset legend form output progress meter details summary address cite abbr kbd samp svg path g circle ellipse rect line polyline polygon').split(' '));
const attr=/^(?:id|class|style|role|aria-[\w-]+|data-ds-(?:id|name)|alt|title|lang|dir|width|height|type|placeholder|disabled|checked|readonly|required|selected|multiple|tabindex|for|rows|cols|colspan|rowspan|min|max|step|viewbox|fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|d|cx|cy|r|rx|ry|x|y|x1|x2|y1|y2|points|transform|opacity)$/i;
const cssRisk=/[\\@\u0000-\u0008\u000b\u000c\u000e-\u001f]|\/\*|(?:url|image(?:-set)?|src|expression|paint|element)\s*\(|(?:javascript|data|https?|file)\s*:|\/\//i;
export function checkStyle(key:string,value:string|null) {
  requireThat(/^(?:--)?[a-z][a-z0-9-]*$/.test(key) && (!value || (!cssRisk.test(value) && !/[;{}<>]/.test(value))),unsafe);
}
export function checkAttr(key:string) {
  requireThat(/^(?:class|role|aria-[a-z-]+|alt|title|placeholder|data-ds-name|lang|dir|disabled|checked|readonly|selected|required|tabindex)$/.test(key),unsafe);
}
export function clean(text:string) {
  return text.replace(/data:[\w.+/-]+(?:;[^,\s]+)*,[^\s"'<>)]*/gi,'[资源]')
    .replace(/(?:https?|file):\/\/[^\s"'<>)]*|(?:[a-z]:[\\/]|\/(?:Users|home|private|var|etc)\/)[^\s"'<>)]*/gi,'[地址]')
    .replace(/(?:bearer\s+|(?:password|passwd|secret|api[_-]?key|token)\s*[:=]\s*)["']?[^\s,;"'<>]+|\b(?:sk-|ghp_)[\w-]{12,}/gi,'[已隐藏]')
    .replace(/ds:[a-f\d-]{36}/gi,'[引用]');
}
// Parse rather than scanning tag text: character references in attributes are
// decoded before the CSS and URL checks. Never return the original source.
function inspect(html:string,write:boolean,instance=false) {
  const doc=parse(html);
  function visit(parent:Tree.ParentNode,depth:number) {
    requireThat(depth<120,'嵌套过深');
    parent.childNodes=parent.childNodes.filter(node=>{
      if('value' in node) {
        if('tagName' in parent && parent.tagName==='style' && cssRisk.test(node.value)) {
          requireThat(!write,unsafe); return false;
        }
        if(!write) node.value=clean(node.value);
        return true;
      }
      if(!('tagName' in node)) return node.nodeName==='#documentType';
      if(!tags.has(node.tagName)) { requireThat(!write,unsafe); return false; }
      node.attrs=node.attrs.filter(a=>{
        if(instance && /^data-ds-(?:component|overrides)$/.test(a.name)) return true;
        const ok=attr.test(a.name) && !a.prefix && (!/^(style|fill|stroke)$/.test(a.name) || !cssRisk.test(a.value));
        requireThat(ok||!write,unsafe);
        if(!write) a.value=clean(a.value);
        return ok;
      });
      if(!write && node.tagName==='textarea') node.childNodes=[];
      visit(node,depth+1);
      return true;
    });
  }
  visit(doc,0);
  return doc;
}
export function staticHtml(html:string,instance=false) {
  requireThat(html.length<=160000 && !/{{|<%|\$\{|\u0000/.test(html),unsafe);
  inspect(html,true,instance);
  return html;
}
export function sourceExcerpt(html:string) { return serialize(inspect(html,false)); }

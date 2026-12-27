import { parse, parseFragment, serialize, type DefaultTreeAdapterTypes as Tree } from 'parse5'

// Parse without creating a browser Document: even an inert DOMParser can fetch resources.
const omit = new Set(`base basefont link meta iframe frame frameset object embed portal fencedframe applet
  template noscript noembed noframes xmp plaintext foreignobject annotation-xml animate animatetransform
  animatemotion animatecolor set discard mpath handler listener`.split(/\s+/))
const unsafeAttribute = /^(?:on.*|nonce|srcdoc|srcset|imagesrcset|ping|target|download|action|formaction|formtarget|form|autofocus|autoplay|autocapitalize|contenteditable|is|manifest|background|longdesc|usemap|codebase|archive|profile|attributionsrc|popover|popovertarget|commandfor|credentialless|shadowrootmode)$/i
const image = /^data:image\/(?:png|gif|jpe?g|webp|avif|bmp|svg\+xml|x-icon)(?:;[^,]*)?,/i
const media = /^data:(?:audio|video)\/[\w.+-]+;base64,/i
const idPattern = /^[\w-]{1,256}$/

function cleanCss(value: string) {
  // CSP is authoritative, including for escaped syntax and image-set(). Also drop plain
  // external references so normal imports don't generate CSP errors in the console.
  return value.replace(/@import\b[^;]*;?/gi, '')
    .replace(/url\(\s*(['"]?)(?!['"])([^)]*?)\1\s*\)/gi, (all, _quote, url: string) =>
      /^(?:#[\w-]+$|data:(?:image|font|audio|video)\/)/i.test(url.trim()) ? all : 'none')
    .replaceAll('<', '\\3c ')
}

function cleanTree(root: Tree.ParentNode, scripts: boolean) {
  const ids = new Set<string>()
  const locked = new Set<string>()
  function visit(parent: Tree.ParentNode, frozen: boolean, depth: number) {
    if (depth > 512) { parent.childNodes = []; return }
    parent.childNodes = parent.childNodes.filter(node => {
      if (!('tagName' in node)) return node.nodeName === '#text'
      const tag = node.tagName.toLowerCase()
      if (omit.has(tag) || !/^[a-z][a-z0-9-]*$/.test(tag)) return false
      if (tag === 'script') {
        // Only an explicit, bridge-free preview may run inline HTML scripts. Never
        // downgrade an external/module/importmap/speculationrules script to classic JS.
        if (!scripts || node.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
          node.attrs.some(a => a.name === 'src' || (a.name === 'type' && !/^(?:|(?:text|application)\/javascript|module)$/i.test(a.value)))) return false
      }
      if (tag === 'style') {
        if (node.namespaceURI !== 'http://www.w3.org/1999/xhtml') return false
        for (const child of node.childNodes) if ('value' in child) child.value = cleanCss(child.value)
      }
      const readOnly = frozen || node.attrs.some(a => a.name === 'data-ds-locked' && /^(?:|true|1)$/.test(a.value))
      node.attrs = node.attrs.filter(a => {
        const name = a.name.toLowerCase()
        if (!/^[a-z_][\w.-]*$/.test(name) || unsafeAttribute.test(name)) return false
        // Named controls can shadow document and form methods used by the trusted runtime.
        if (!scripts && (name === 'name' || (name === 'id' && ['input','button','textarea','select'].includes(tag) &&
          /^(?:getAttribute|closest|style|children|matches|contains|querySelectorAll|checkVisibility|getBoundingClientRect|focus|parentElement|setPointerCapture)$/i.test(a.value)))) return false
        if (name === 'id' && /^(?:__proto__|constructor|prototype)$/i.test(a.value)) return false
        if (name === 'data-ds-id') {
          if (['head','title','style','script','html','body'].includes(tag) || !idPattern.test(a.value) || ids.has(a.value)) return false
          ids.add(a.value)
          if (readOnly) locked.add(a.value)
        }
        if (name === 'href') return ['use','image','textpath','lineargradient','radialgradient','pattern','filter'].includes(tag) &&
          (/^#[\w-]+$/.test(a.value) || (tag === 'image' && image.test(a.value)))
        if (name === 'src' || name === 'poster') {
          if (['img','image','input','source','video'].includes(tag) && image.test(a.value)) return true
          if (['audio','video','source'].includes(tag) && media.test(a.value)) return true
          return false
        }
        if (name === 'style') a.value = cleanCss(a.value)
        if (name === 'type' && tag === 'input' && /^(file|password)$/i.test(a.value)) a.value = 'text'
        return true
      })
      visit(node, readOnly, depth + 1)
      return true
    })
  }
  visit(root, false, 0)
  return { ids, locked }
}

function prepare(html: string, tokens: Record<string,string>, scripts: boolean, bridge?: {nonce:string; source:string}) {
  const root = parse(html)
  const allowed = cleanTree(root, scripts)
  const scriptPolicy = bridge ? `'nonce-${bridge.nonce}'` : scripts ? "'unsafe-inline'" : "'none'"
  const csp = `default-src 'none'; script-src ${scriptPolicy}; script-src-attr 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; connect-src 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`
  const vars = Object.entries(tokens).filter(([key,value]) => /^[\w-]+$/.test(key) && typeof value === 'string' && !/[;{}<>]/.test(value))
    .map(([key,value]) => `--${key}:${cleanCss(value)};`).join('')
  const header = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><style>:root{${vars}}</style>` +
    (bridge ? `<script nonce="${bridge.nonce}">${bridge.source.replace(/<\/script/gi, '<\\/script')}</script>` : '')
  const documentElement = root.childNodes.find((n): n is Tree.Element => n.nodeName === 'html')!
  const head = documentElement.childNodes.find((n): n is Tree.Element => n.nodeName === 'head')!
  head.childNodes.unshift(...parseFragment(header).childNodes)
  const source = '<!doctype html>' + serialize(root)
  return { ...allowed, source }
}

/** Bridge-free srcdoc. Always place it in an opaque-origin sandbox, even for trusted previews. */
export function safeDocument(html: string, tokens: Record<string,string>, scripts = false) {
  return prepare(html, tokens, scripts === true).source
}

export function designDocument(html: string, tokens: Record<string,string>, nonce: string, source: string) {
  if (!/^[a-zA-Z0-9_-]{16,128}$/.test(nonce)) throw Error('无效的运行时标识')
  return prepare(html, tokens, false, { nonce, source })
}

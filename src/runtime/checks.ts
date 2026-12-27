import type { Issue } from './protocol'

// This function is serialized into the frame. Do not capture parent globals or imports.
export function checkLayout(nodes: Element[]): Issue[] {
  const issues: Issue[] = []
  function opaque(value:string) {
    const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(value)
    if (!rgb) return
    const [r,g,b] = rgb.slice(1).map(v=>{
      const c = Number(v)/255
      return c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4
    })
    return .2126*r + .7152*g + .0722*b
  }
  for (const node of nodes) {
    if (issues.length >= 200) break
    const elementId = node.getAttribute('data-ds-id')!
    const rect = node.getBoundingClientRect()
    const style = getComputedStyle(node)
    if (style.display === 'none' || style.visibility !== 'visible' || node.closest('[hidden]') ||
        !node.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue
    const ignore = node.closest('[data-ds-ignore]')?.getAttribute('data-ds-ignore')?.split(/[,\s]+/) || []
    const report = (kind:Issue['kind'], message:string)=>{
      if (issues.length < 200 && !ignore.some(i=>['','true','all',kind].includes(i))) issues.push({elementId,kind,message})
    }
    if (node instanceof HTMLImageElement && node.complete && !node.naturalWidth) report('image','图片未加载：请检查本地素材或替换无效地址')
    if (!rect.width || !rect.height) continue
    const overflowX = node.clientWidth && node.scrollWidth - node.clientWidth > 1 && /^(hidden|clip|visible)$/.test(style.overflowX)
    const overflowY = node.clientHeight && node.scrollHeight - node.clientHeight > 1 && /^(hidden|clip)$/.test(style.overflowY)
    const out = (rect.left + scrollX < -1 || rect.right + scrollX > document.documentElement.clientWidth + 1) && !node.parentElement?.closest('[data-ds-ignore="overflow"]')
    let clipped = false
    let background: number|undefined, uncertain = false
    for (let p:Element|null=node;p;p=p.parentElement) {
      const s = getComputedStyle(p)
      if (p !== node && /^(auto|scroll|hidden|clip)$/.test(s.overflowX)) clipped = true
      if (s.opacity !== '1' || s.mixBlendMode !== 'normal') uncertain = true
      if (background === undefined) {
        if (s.backgroundImage !== 'none') uncertain = true
        if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') {
          background = opaque(s.backgroundColor)
          if (background === undefined) uncertain = true
        }
      }
    }
    if (overflowX || overflowY || (out && !clipped)) report('overflow',overflowY ? '内容超出容器高度，可能被截断' : '内容超出容器或画布宽度')
    const text = Array.from(node.childNodes).some(c=>c.nodeType === 3 && c.textContent?.trim())
    if (text && !uncertain) {
      const color = opaque(style.color), bg = background ?? 1
      if (color !== undefined) {
        const ratio = (Math.max(color,bg)+.05)/(Math.min(color,bg)+.05)
        const min = parseFloat(style.fontSize) >= (Number(style.fontWeight) >= 700 ? 18.66 : 24) ? 3 : 4.5
        if (ratio < min) report('contrast',`文字对比度 ${ratio.toFixed(2)}:1，建议至少 ${min}:1`)
      }
    }
    if (style.pointerEvents === 'none' || !(text || node.matches('button, input, img, a, [role="button"]'))) continue
    const x = rect.left + rect.width/2, y = rect.top + rect.height/2
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue
    const hit = document.elementsFromPoint(x,y).filter(n=>n.hasAttribute('data-ds-id'))
    if (hit.includes(node) && !node.contains(hit[0]) && !hit[0].contains(node)) report('occluded','元素中心被其他图层遮挡')
  }
  return issues
}

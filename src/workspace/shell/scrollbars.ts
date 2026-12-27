// Element scroll events do not bubble. A capture listener also covers panels
// created later, without touching the contents of any design iframe.
export function revealScrollbars(root: Document) {
  const markers = new Map<HTMLElement, ReturnType<typeof setTimeout>>()
  // A normal PI panel may already provide the same 300ms scroll marker.
  if (root.getElementById('pi-plugin-scrollbars')) return () => {}
  function clear(el: HTMLElement) {
    clearTimeout(markers.get(el))
    markers.delete(el)
    el.removeAttribute('data-scrolling')
  }
  function scroll(event: Event) {
    const el = event.target
    if (!(el instanceof HTMLElement) || !el.closest('#root')) return
    if (!markers.has(el)) el.setAttribute('data-scrolling', '')
    clearTimeout(markers.get(el))
    markers.set(el, setTimeout(() => clear(el), 300))
  }
  root.addEventListener('scroll', scroll, { capture: true, passive: true })
  return () => {
    root.removeEventListener('scroll', scroll, true)
    markers.forEach((_, el) => clear(el))
  }
}

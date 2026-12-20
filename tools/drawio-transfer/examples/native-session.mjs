// Native Draw.io example boundary. This is not the portable Diagram SDK.
export function createNativeSession(container, { xml, editorUrl = '/drawio/index.html', timeoutMs = 15000, onChange = () => {} }) {
  const url = new URL(editorUrl, location.href)
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== location.origin) throw Error('Local same-origin editor required')
  for (const [key, value] of Object.entries({ embed: 1, proto: 'json', configure: 1, offline: 1, pwa: 0, local: 1, plugins: 0, stealth: 1, lang: 'en' })) url.searchParams.set(key, value)
  const frame = document.createElement('iframe')
  frame.title = 'Draw.io diagram editor'
  frame.style.cssText = 'width:100%;height:80vh;border:0'
  const pending = new Map()
  let disposed = false, initialized = false, counter = 0, resolveReady, rejectReady
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject })
  const startTimer = setTimeout(() => rejectReady(Error('Editor initialization timed out')), timeoutMs)
  const send = message => { if (disposed) throw Error('Session disposed'); frame.contentWindow.postMessage(JSON.stringify(message), url.origin) }
  function receive(event) {
    if (disposed || event.source !== frame.contentWindow || event.origin !== url.origin || typeof event.data !== 'string' || event.data.length > 16 * 1024 * 1024) return
    let data
    try { data = JSON.parse(event.data) } catch { return }
    if (!data || typeof data !== 'object') return
    if (data.event === 'configure') send({ action: 'configure', config: {} })
    if (data.event === 'init' && !initialized) { initialized = true; send({ action: 'load', xml, autosave: 1 }) }
    if (data.event === 'load') { clearTimeout(startTimer); resolveReady() }
    if (data.event === 'autosave' && typeof data.xml === 'string') onChange(data.xml)
    if (data.event === 'export' && typeof data.xml === 'string') {
      const p = pending.get(data.message?.requestId)
      if (p) { clearTimeout(p.timer); pending.delete(data.message.requestId); p.resolve(data.xml) }
    }
    if (data.event === 'error' || data.error) {
      const error = Error(String(data.error ?? 'Draw.io error'))
      clearTimeout(startTimer); rejectReady(error)
      for (const p of pending.values()) { clearTimeout(p.timer); p.reject(error) }
      pending.clear()
    }
  }
  window.addEventListener('message', receive)
  frame.src = url.href
  container.append(frame)
  return {
    ready,
    async snapshot() {
      if (disposed) throw Error('Session disposed')
      await ready
      if (disposed) throw Error('Session disposed')
      return new Promise((resolve, reject) => {
        const requestId = `native-export-${++counter}`
        const timer = setTimeout(() => { pending.delete(requestId); reject(Error('Export timed out')) }, timeoutMs)
        pending.set(requestId, { resolve, reject, timer })
        send({ action: 'export', format: 'xml', requestId })
      })
    },
    dispose() {
      if (disposed) return
      disposed = true
      clearTimeout(startTimer); rejectReady(Error('Session disposed'))
      for (const p of pending.values()) { clearTimeout(p.timer); p.reject(Error('Session disposed')) }
      pending.clear()
      window.removeEventListener('message', receive)
      frame.remove()
    }
  }
}

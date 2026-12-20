import { createNativeSession } from './native-session.mjs'
const key = 'drawio-transfer-document'
const sample = '<mxfile host="transfer"><diagram id="overview" name="Overview"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="node" value="Portable node" style="shape=cylinder;whiteSpace=wrap;html=1;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="120" height="60" as="geometry"/></mxCell></root></mxGraphModel></diagram><diagram id="details" name="Details"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>'
const status = document.querySelector('#status')
let session, generation = 0
function validate(xml) {
  if (xml.length > 16 * 1024 * 1024 || /<!DOCTYPE/i.test(xml)) throw Error('Unsupported or oversized document')
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  if (doc.querySelector('parsererror') || !['mxfile', 'mxGraphModel'].includes(doc.documentElement.tagName)) throw Error('Invalid Draw.io XML')
  return xml
}
async function mount(xml) {
  validate(xml)
  const current = ++generation
  session?.dispose()
  status.textContent = 'Loading'
  session = createNativeSession(document.querySelector('#editor'), { xml, onChange: () => { status.textContent = 'Unsaved changes' } })
  await session.ready
  if (current === generation) status.textContent = 'Ready'
}
async function snapshot() {
  if (!session) throw Error('No active editor')
  return validate(await session.snapshot())
}
function action(id, handler) {
  document.querySelector(id).addEventListener('click', () => Promise.resolve().then(handler).catch(e => { status.textContent = e.message }))
}
action('#new', () => mount(sample))
action('#save', async () => { const xml = await snapshot(); localStorage.setItem(key, xml); status.textContent = 'Saved' })
action('#reopen', () => { const xml = localStorage.getItem(key); if (!xml) throw Error('No saved document'); return mount(xml) })
action('#download', async () => {
  const url = URL.createObjectURL(new Blob([await snapshot()], { type: 'application/xml' }))
  const link = document.createElement('a'); link.href = url; link.download = 'diagram.drawio'; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
})
action('#dispose', () => { ++generation; session?.dispose(); session = null; status.textContent = 'Closed' })
document.querySelector('#open').addEventListener('change', async event => {
  try { const file = event.target.files[0]; if (file) { if (file.size > 16 * 1024 * 1024) throw Error('Oversized document'); await mount(await file.text()) } }
  catch (e) { status.textContent = e.message }
})
window.addEventListener('beforeunload', () => session?.dispose())
mount(sample).catch(e => { status.textContent = e.message })

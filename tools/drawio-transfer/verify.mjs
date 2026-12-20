import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
const root = path.resolve(process.argv[2]), archive = path.resolve(process.argv[3])
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json')))
const declared = new Set(['manifest.json', 'files.tsv'])
for (const file of manifest.files) {
  if (declared.has(file.path) || file.path.includes('..') || path.isAbsolute(file.path)) throw Error('Invalid manifest path')
  declared.add(file.path)
  const bytes = fs.readFileSync(path.join(root, file.path))
  if (bytes.length !== file.bytes || sha(bytes) !== file.sha256) throw Error(`Payload drift: ${file.path}`)
}
function walk(dir, prefix = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isSymbolicLink()) throw Error('Unexpected link')
    return entry.isDirectory() ? walk(path.join(dir, entry.name), relative) : [relative]
  })
}
const actual = walk(root)
if (actual.length !== declared.size || actual.some(p => !declared.has(p))) throw Error('Archive file set mismatch')
if (!declared.has('vendor/drawio/images/manifest.json')) throw Error('Missing nested manifest regression')
console.log(JSON.stringify({ status: 'PASS', files: actual.length, archiveSha256: sha(fs.readFileSync(archive)), manifestSha256: sha(fs.readFileSync(path.join(root, 'manifest.json'))), nestedManifest: 'PRESENT', allPayloadHashes: 'PASS' }, null, 2))

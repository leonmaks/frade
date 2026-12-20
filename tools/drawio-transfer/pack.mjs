import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
const root = path.resolve(process.argv[2]), zip = path.resolve(process.argv[3])
if (!fs.existsSync(path.join(root, 'vendor/drawio/images/manifest.json'))) throw Error('Missing nested vendor manifest')
const excluded = new Set(['node_modules', '.vite-cache', '.git', 'test-results', 'playwright-report'])
function walk(dir, prefix = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isSymbolicLink()) throw Error(`Symlink prohibited: ${relative}`)
    if (entry.isDirectory()) return excluded.has(entry.name) ? [] : walk(path.join(dir, entry.name), relative)
    // Exclude only root control files; nested manifests are vendor payload.
    if (relative === 'manifest.json' || relative === 'files.tsv') return []
    const bytes = fs.readFileSync(path.join(root, relative))
    return [{ path: relative, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') }]
  })
}
const files = walk(root).sort((a,b) => a.path.localeCompare(b.path))
if (!files.some(f => f.path === 'vendor/drawio/images/manifest.json')) throw Error('Nested manifest omitted')
fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({ version: 1, nativeDrawioVersion: '31.5.2', files, controlFileSelfExclusions: ['manifest.json', 'files.tsv'] }, null, 2))
fs.writeFileSync(path.join(root, 'files.tsv'), 'path\tbytes\tsha256\n' + files.map(f => `${f.path}\t${f.bytes}\t${f.sha256}`).join('\n') + '\n')
const list = zip + '.paths.txt'
fs.writeFileSync(list, [...files.map(f => f.path), 'manifest.json', 'files.tsv'].map(f => path.basename(root) + '/' + f).join('\n') + '\n')
execFileSync('tar', ['-a', '-cf', zip, '-C', path.dirname(root), '-T', list])
const sha256 = crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex')
fs.writeFileSync(zip + '.sha256', `${sha256}  ${path.basename(zip)}\n`)
console.log(JSON.stringify({ zip, files: files.length + 2, sha256, bytes: fs.statSync(zip).size }))

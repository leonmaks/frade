import { writeFile, mkdir, mkdtemp } from 'node:fs/promises'
import { resolve, dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { kaFixtureInputs } from './ka-fixture-inputs.mjs'
const { stringify } = createRequire(
  new URL('../packages/adapter-yaml/package.json', import.meta.url),
)('yaml')
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
export async function createKaFixture(options = {}) {
  const destination = options.destination
    ? resolve(options.destination)
    : await mkdtemp(join(tmpdir(), 'frade-sberea-fixture-'))
  const { files, counts } = kaFixtureInputs(stringify)
  const manifest = {
    files: [],
    counts,
    objects: Object.values(counts).reduce((sum, count) => sum + count, 0),
    sourceBytes: 0,
  }
  for (const [path, text] of files) {
    const bytes = Buffer.from(text, 'utf8')
    const target = join(destination, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, bytes, { flag: 'wx' })
    manifest.files.push({ path, sha256: hash(bytes), bytes: bytes.length })
    if (path.startsWith('KA/')) manifest.sourceBytes += bytes.length
  }
  await writeFile(join(destination, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', {
    flag: 'wx',
  })
  return {
    destination,
    dataRoot: join(destination, 'KA'),
    metadataRoot: join(destination, 'metadata'),
    manifest,
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const value = await createKaFixture(process.argv[2] ? { destination: process.argv[2] } : {})
  console.log(
    JSON.stringify({
      destination: value.destination,
      dataFiles: value.manifest.files.filter((f) => f.path.startsWith('KA/')).length,
      objects: value.manifest.objects,
      types: Object.keys(value.manifest.counts).length,
      sourceBytes: value.manifest.sourceBytes,
    }),
  )
}

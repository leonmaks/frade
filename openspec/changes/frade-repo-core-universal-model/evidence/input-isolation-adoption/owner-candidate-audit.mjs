import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const evidence = 'openspec/changes/frade-repo-core-universal-model/evidence'
const adoption = `${evidence}/input-isolation-adoption`
const historical = `${evidence}/post-capacity-02-20261114`
const original = '907153f6e8ef12158d63fbdaa1dd80312c83cc67'
const supplier = '52aa4dbe8593be46ed777ed2b05c04d13e3b4c9c'
const merge = '553882870dda39bf2efe58576504abbfaed05e5e'
const firstPost = '86ffa84e567a93b66046eac32e1fa1c5b46329cf'
const dashboard = 'docs/engineering/BRANCH-STATUS.md'

function git(...args) {
  const result = spawnSync(
    'git',
    ['-c', 'core.longpaths=true', '-c', 'core.fsmonitor=false', ...args],
    { maxBuffer: 32 * 1024 * 1024 },
  )
  assert.equal(result.status, 0, String(result.stderr))
  return result.stdout
}

const lines = (buffer) => buffer.toString('utf8').trimEnd().split('\n').filter(Boolean)
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const bufferRecord = (bytes) => ({ bytes: bytes.length, sha256: sha256(bytes) })
const candidate = git('rev-parse', 'HEAD').toString().trim()
const savedAudit = read(`${adoption}/integrated-source-audit.json`)
const before = read(`${adoption}/pre-adoption-binding.json`)
const sealPath = `${evidence}/capacity-traceability-repair-20261114/source-sealed-final.json`

function commit(oid) {
  const raw = git('cat-file', 'commit', oid)
  const objectId = createHash('sha1').update(`commit ${raw.length}\0`).update(raw).digest('hex')
  assert.equal(objectId, oid)
  // Expose only tree and parent headers. Author/committer details and bodies stay local.
  const headers = lines(Buffer.from(raw.toString('utf8').split('\n\n')[0]))
  const tree = headers.find((line) => line.startsWith('tree ')).slice(5)
  return {
    oid,
    tree,
    parents: headers.filter((line) => line.startsWith('parent ')).map((line) => line.slice(7)),
  }
}

function diff(a, b) {
  const args = ['diff', '--raw', '--no-abbrev', '--no-renames', a, b]
  return lines(git(...args)).map((row) => {
    const [metadata, path] = row.split('\t')
    const [oldMode, newMode, oldOid, newOid, status] = metadata.slice(1).split(' ')
    return { status, path, oldMode, newMode, oldOid, newOid }
  })
}

function blobs(ref) {
  return new Map(
    lines(git('ls-tree', '-r', ref)).map((line) => {
      const [metadata, path] = line.split('\t')
      const [mode, type, oid] = metadata.split(' ')
      return [path, { mode, type, oid }]
    }),
  )
}

const commits = [...new Set([original, supplier, merge, firstPost, candidate])].map(commit)
const mergeParents = commits.find(({ oid }) => oid === merge).parents
assert.equal(mergeParents.length, 2)
assert.equal(mergeParents[1], supplier)
git('merge-base', '--is-ancestor', original, mergeParents[0])
git('merge-base', '--is-ancestor', merge, firstPost)
git('merge-base', '--is-ancestor', firstPost, candidate)
const supplierDiff = diff(original, supplier)
const supplierDelta = diff(supplier, merge)
assert.deepEqual(
  supplierDelta.map(({ path }) => path).sort(),
  savedAudit.donorDifferencePaths.toSorted(),
)
const afterReview = diff(firstPost, candidate)
const allowedFollowUp = ({ path }) => path === dashboard || path.startsWith(`${adoption}/`)
const sinceMerge = diff(merge, candidate)
assert.ok(sinceMerge.every(allowedFollowUp))
assert.ok(afterReview.every(allowedFollowUp))
const allCandidateDiff = diff(original, candidate)
const allSupplierCandidateDiff = diff(supplier, candidate)
const expectedOwnerPaths = new Set(supplierDelta.map(({ path }) => path))
assert.ok(
  allSupplierCandidateDiff.every((row) => expectedOwnerPaths.has(row.path) || allowedFollowUp(row)),
)

const stages = [original, supplier, merge, firstPost, candidate]
const stageFiles = new Map([...new Set(stages)].map((oid) => [oid, blobs(oid)]))
const supplierAdoption = supplierDiff.map(({ path }) => ({
  path,
  entries: stages.map((oid) => stageFiles.get(oid).get(path) ?? null),
}))
for (const { path, entries } of supplierAdoption) {
  if (path === dashboard) continue
  assert.deepEqual(entries[1], entries[2], path)
  assert.deepEqual(entries[1], entries[3], path)
  assert.deepEqual(entries[1], entries[4], path)
}
assert.equal(
  supplierAdoption.filter(
    ({ path, entries }) =>
      path.startsWith('exp/repo-core-anon/') &&
      entries[0] &&
      entries.slice(1).every((entry) => entry === null),
  ).length,
  48,
)

function readBlobRecords(refs) {
  const requests = [...refs]
  const result = spawnSync('git', ['-c', 'core.longpaths=true', 'cat-file', '--batch'], {
    input: requests.join('\n') + '\n',
    maxBuffer: 32 * 1024 * 1024,
  })
  assert.equal(result.status, 0, String(result.stderr))
  const records = new Map()
  let start = 0
  for (const oid of requests) {
    const headerEnd = result.stdout.indexOf(10, start)
    const [actualOid, type, size] = result.stdout
      .subarray(start, headerEnd)
      .toString('ascii')
      .split(' ')
    assert.equal(actualOid, oid)
    assert.equal(type, 'blob')
    const end = headerEnd + 1 + Number(size)
    const content = result.stdout.subarray(headerEnd + 1, end)
    assert.equal(
      createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex'),
      oid,
    )
    assert.equal(result.stdout[end], 10)
    records.set(oid, { oid, ...bufferRecord(content) })
    start = end + 1
  }
  assert.equal(start, result.stdout.length)
  return records
}

const sealed = read(sealPath).inputs
assert.equal(sealed.length, 358)
const originalFiles = stageFiles.get(original)
const candidateFiles = stageFiles.get(candidate)
const oids = new Set()
for (const { path } of sealed) {
  const old = originalFiles.get(path)
  const current = candidateFiles.get(path)
  assert.equal(Boolean(old), Boolean(current), path)
  if (!old) {
    assert.ok(path.startsWith('node_modules/.cache/ugm-capacity/'), path)
    continue
  }
  oids.add(old.oid)
  oids.add(current.oid)
}
const records = readBlobRecords(oids)
const rawSeal = sealed.map(({ path, bytes, sha256 }) => {
  const want = { bytes, sha256 }
  const workingBytes = readFileSync(path)
  const working = bufferRecord(workingBytes)
  const asLf = bufferRecord(
    Buffer.from(workingBytes.toString('utf8').replaceAll('\r\n', '\n'), 'utf8'),
  )
  const old = records.get(originalFiles.get(path)?.oid)
  const current = records.get(candidateFiles.get(path)?.oid)
  if (old) {
    const expectedBefore = before.preExistingSealDrift.find((entry) => entry.path === path)
    assert.equal(old.sha256, expectedBefore?.actual ?? sha256, path)
    const expectedAfter = savedAudit.changedSealEntries.find((entry) => entry.path === path)
    assert.equal(working.sha256, expectedAfter?.integrated ?? sha256, path)
    assert.ok(working.sha256 === current.sha256 || asLf.sha256 === current.sha256, path)
  } else {
    assert.deepEqual(working, want, path)
  }
  return {
    path,
    sealed: want,
    originalGit: old ?? null,
    candidateGit: current ?? null,
    working,
    ...(current && current.sha256 !== working.sha256 ? { workingLf: asLf } : {}),
  }
})
assert.equal(rawSeal.filter((row) => row.sealed.sha256 === row.working.sha256).length, 346)

const productionRoots = lines(git('ls-tree', '-r', '-t', original, '--', 'apps', 'packages'))
  .map((row) => row.split('\t'))
  .filter(([meta, path]) => meta.includes(' tree ') && /^(apps|packages)\/[^/]+\/src$/.test(path))
  .map(([, path]) => path)
const typedTrees = [
  ...productionRoots,
  `${evidence}/capacity-large-01-20261114`,
  `${evidence}/capacity-medium-01-20261114`,
]
const preservedTrees = typedTrees.map((path) => {
  const originalTree = git('rev-parse', `${original}:${path}`).toString().trim()
  const candidateTree = git('rev-parse', `${candidate}:${path}`).toString().trim()
  assert.equal(originalTree, candidateTree, path)
  return { path, originalTree, candidateTree }
})
assert.equal(
  allCandidateDiff.some(({ path }) => /^(apps|packages)\/[^/]+\/src\//.test(path)),
  false,
)

const custody = read(`${historical}/raw-preservation.json`)
const custodyRecords = new Map(
  custody.files.map(({ path, ...record }) => [`${historical}/${path}`, record]),
)
const common = git('rev-parse', '--path-format=absolute', '--git-common-dir').toString().trim()
const originalRun = join(
  common,
  'frade-workflow/runs/2026-11-14T18-12-23-749Z-af9dc6e6-4abd-4d5c-b181-904593b94dc6',
)
let originalRunMatches = 0
const historicFiles = before.capacityPost02RawFiles.map((row) => {
  const actual = bufferRecord(readFileSync(row.path))
  assert.equal(actual.sha256, row.sha256, row.path)
  assert.equal(actual.bytes, row.bytes, row.path)
  const copyRecord = custodyRecords.get(row.path)
  if (copyRecord) assert.deepEqual(actual, copyRecord, row.path)
  const relative = row.path.slice(historical.length + 1)
  // These outer stdout/stderr/exit captures lived alongside the copied run only.
  const sourceRun =
    copyRecord && !/^outer-run[.-]/.test(relative)
      ? bufferRecord(readFileSync(join(originalRun, relative)))
      : null
  if (sourceRun) {
    assert.deepEqual(actual, sourceRun, row.path)
    originalRunMatches += 1
  }
  return {
    path: row.path,
    before: { sha256: row.sha256, bytes: row.bytes },
    after: actual,
    copyRecord: copyRecord ?? null,
    sourceRun,
  }
})
const diskFiles = readdirSync(historical, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name).replaceAll('\\', '/'))
  .sort()
assert.deepEqual(diskFiles, historicFiles.map(({ path }) => path).sort())
assert.equal(historicFiles.length, 19)
assert.equal(custodyRecords.size, 17)
assert.equal(originalRunMatches, 14)
assert.equal(sha256(readFileSync(sealPath)), savedAudit.originalPinnedSealSha256)

const report = {
  stageOrder: stages,
  commits,
  mergeParents,
  supplierDiff,
  supplierDelta,
  sinceMerge,
  afterReview,
  allCandidateDiff,
  allSupplierCandidateDiff,
  supplierAdoption,
  preservedTrees,
  historicalSealSha256: sha256(readFileSync(sealPath)),
  rawSeal,
  historicFiles,
}
const properties = Object.entries(report).map(([key, value]) => {
  const serialized = Array.isArray(value)
    ? '[\n' + value.map((item) => '    ' + JSON.stringify(item)).join(',\n') + '\n  ]'
    : JSON.stringify(value)
  return '  ' + JSON.stringify(key) + ': ' + serialized
})
console.log('{\n' + properties.join(',\n') + '\n}')

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const logical = 'openspec/changes/frade-draw-multipage/evidence/'
const physical = 'docs/engineering/evidence/frade-draw-multipage-publication-20261027/profiles/variant-b-ci/'
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const raw = (file) => {
  assert.ok(file.startsWith(logical) && !file.split('/').includes('..'))
  return readFileSync(physical + file.slice(logical.length))
}
const load = (artifact) => {
  const bytes = raw(artifact.file)
  assert.equal(sha(bytes), artifact.sha256, artifact.file)
  return JSON.parse(bytes)
}
const sourceDigest = (inputs) => sha(JSON.stringify(inputs.map(({ file, canonicalSha256 }) => ({
  file, sha256: canonicalSha256,
})).sort((a,b) => a.file.localeCompare(b.file, 'en'))))
const key = (item) => item.file.replaceAll('\\', '/').split('/').at(-1) + '\0' + item.title
const manifestRaw = raw(logical + 'source-adoption-manifest.json')
const manifest = JSON.parse(manifestRaw)
assert.equal(sha(manifestRaw), '19de234c4aef84803f60d0c78398335cff0ac4fdabb32934f5038357e05d1860')
const inputs = manifest.currentInputs
assert.equal(inputs.length, 680)
assert.equal(new Set(inputs.map((item) => item.file)).size, 680)
assert.equal(sourceDigest(inputs), manifest.sourceSetSha256)
assert.equal(manifest.publicationControl.generation, 'variant-b-ci')
const records = [
  { role: 'desktop-build', record: manifest.desktopBuild.record },
  ...manifest.executions,
]
const roles = {}
const presentation = []
for (const item of records) {
  const record = load(item.record)
  assert.equal(record.role, item.role)
  assert.equal(record.exitCode, 0)
  for (const phase of ['before', 'after']) {
    const observed = load(record[phase])
    assert.deepEqual(observed, inputs)
    assert.equal(sourceDigest(observed), manifest.sourceSetSha256)
  }
  assert.equal(record.sourceSetBefore, manifest.sourceSetSha256)
  assert.equal(record.sourceSetAfter, manifest.sourceSetSha256)
  assert.ok(!Object.hasOwn(roles, item.role))
  if (!item.report) {
    assert.equal(item.role, 'desktop-build')
    assert.ok(record.outputs.length > 0)
    roles[item.role] = 0
    continue
  }
  const report = load(item.report)
  let cases
  if (record.runner === 'vitest') {
    assert.equal(report.success, true)
    assert.equal(report.numTotalTests, report.numPassedTests)
    assert.equal(report.numFailedTests + report.numPendingTests + (report.numTodoTests ?? 0), 0)
    cases = report.testResults.flatMap((suite) => suite.assertionResults.map((item) => {
      assert.equal(item.status, 'passed')
      return { file: suite.name, title: item.fullName }
    }))
    assert.equal(cases.length, report.numTotalTests)
  } else {
    assert.equal(record.runner, 'playwright')
    assert.equal(report.stats.unexpected + report.stats.flaky + report.stats.skipped, 0)
    assert.deepEqual(report.errors, [])
    const collect = (suite) => (suite.specs ?? []).map((spec) => {
      assert.equal(spec.ok, true)
      assert.equal(spec.tests.length, 1)
      assert.equal(spec.tests[0].expectedStatus, 'passed')
      assert.equal(spec.tests[0].results.length, 1)
      assert.equal(spec.tests[0].results[0].status, 'passed')
      return { file: spec.file, title: spec.title }
    }).concat((suite.suites ?? []).flatMap(collect))
    cases = report.suites.flatMap(collect)
    assert.equal(cases.length, report.stats.expected)
  }
  assert.deepEqual(cases.map(key).sort(), item.cases.map(key).sort())
  assert.equal(new Set(cases.map(key)).size, cases.length)
  if (['desktop-presentation', 'desktop-performance'].includes(item.role)) presentation.push(...cases)
  roles[item.role] = cases.length
}
const plan = JSON.parse(raw(logical + 'presentation-execution-plan.json'))
assert.deepEqual(presentation.map(key).sort(), plan.cases.map(key).sort())
assert.equal(presentation.length, 50)
assert.equal(Object.keys(roles).length, 8)
assert.equal(Object.values(roles).reduce((a,b) => a+b, 0), 919)
console.log(JSON.stringify({ inputs: inputs.length, pairedInventories: records.length * 2,
  presentation: presentation.length, roles, tests: 919, sourceSetSha256: manifest.sourceSetSha256 }))

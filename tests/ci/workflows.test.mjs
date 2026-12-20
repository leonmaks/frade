import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import {
  bindPlan,
  verifyDevelopment,
  releaseCandidate,
  verifyRelease,
  releaseInventory,
  requiredPlatforms,
  verifyEvidence,
  verifyUnitEvidence,
  windowsArgument,
} from '../../scripts/ci/workflows.mjs'

const require = createRequire(new URL('../../packages/adapter-yaml/package.json', import.meta.url))
const { parse } = require('yaml')
const yaml = (name) => parse(readFileSync('.github/workflows/' + name + '.yml', 'utf8'))
const candidate = 'a'.repeat(40)
const base = 'b'.repeat(40)
const checkId = 'c'.repeat(64)
const context = { event: 'pull_request', run: '412', attempt: '2', candidate }
const linuxCheck = { id: checkId, platform: 'linux', owner: 'repository' }
const plan = bindPlan(
  { version: 1, base, candidate, checks: [linuxCheck], signals: [], disposition: 'check' },
  context,
  '{}',
)
const group = (plan, platform, rows = []) => ({
  planDigest: plan.digest,
  run: context.run,
  attempt: context.attempt,
  candidate,
  platform,
  stages: { checkout: 'success', setup: rows.length ? 'success' : 'not-required' },
  rows,
})
const passing = group(plan, 'linux', [{ id: checkId, candidate, status: 'success' }])

test('development trigger and stable coordinator are separate from release dispatch', () => {
  const ordinary = yaml('ci')
  const release = yaml('release-ci')
  assert.deepEqual(Object.keys(ordinary.on).sort(), ['pull_request', 'push'])
  assert.deepEqual(Object.keys(release.on), ['workflow_dispatch'])
  assert.equal(ordinary.permissions.contents, 'read')
  assert.equal(ordinary.jobs.coordinator.name, 'CI result')
  assert.equal(ordinary.jobs.coordinator.if, 'always()')
  assert.deepEqual(ordinary.jobs.coordinator.needs, ['plan', 'linux', 'windows'])
  assert.equal(
    ordinary.jobs.plan.steps.find(({ uses }) => uses?.startsWith('actions/checkout')).with[
      'fetch-depth'
    ],
    0,
  )
  assert.equal(release.on.workflow_dispatch.inputs.candidate.required, true)
  assert.equal(release.jobs.readiness.if, 'always()')
  assert.doesNotMatch(
    JSON.stringify(ordinary),
    /check:all|"run":"pnpm (check|test:e2e|test:desktop)"/,
  )
})

test('coordinator binds status, event SHA, plan digest, run and attempt', () => {
  const jobs = { plan: 'success', linux: 'success', windows: 'skipped' }
  assert.equal(verifyDevelopment(plan, context, jobs, [passing]), true)
  for (const bad of ['failure', 'cancelled', 'skipped', undefined]) {
    assert.throws(
      () => verifyDevelopment(plan, context, { ...jobs, linux: bad }, [passing]),
      /linux/,
    )
  }
  assert.throws(
    () => verifyDevelopment(plan, context, { ...jobs, plan: 'failure' }, [passing]),
    /planner/i,
  )
  assert.throws(() => verifyDevelopment(plan, context, jobs, []), /missing/i)
  assert.throws(() => verifyDevelopment(plan, context, jobs, [passing, passing]), /duplicate/i)
  for (const change of [
    { run: '413' },
    { attempt: '1' },
    { candidate: base },
    { planDigest: 'forged' },
  ]) {
    assert.throws(
      () => verifyDevelopment(plan, context, jobs, [{ ...passing, ...change }]),
      /binding/i,
    )
  }
  assert.throws(
    () =>
      verifyDevelopment(
        { ...plan, plan: { ...plan.plan, signals: ['windows-checkout'] } },
        context,
        jobs,
        [passing],
      ),
    /plan/i,
  )
  assert.throws(
    () => verifyDevelopment(plan, context, jobs, [{ ...passing, rows: [] }]),
    /missing/i,
  )
  assert.throws(
    () =>
      verifyDevelopment(plan, context, jobs, [
        { ...passing, stages: { checkout: 'failure', setup: 'not-run' } },
      ]),
    /checkout/i,
  )
  assert.throws(
    () =>
      verifyDevelopment(plan, context, jobs, [
        { ...passing, stages: { checkout: 'success', setup: 'failure' } },
      ]),
    /setup/i,
  )
  assert.throws(
    () =>
      verifyDevelopment(plan, context, jobs, [
        { ...passing, rows: [{ id: checkId, candidate, status: 'skipped' }] },
      ]),
    /unsuccessful/i,
  )
})

test('long-path-only Windows work is mandatory without selecting package suites', () => {
  const bound = bindPlan({ ...plan.plan, signals: ['windows-checkout'] }, context, '{}')
  assert.deepEqual(requiredPlatforms(bound.plan), ['linux', 'windows'])
  const jobs = { plan: 'success', linux: 'success', windows: 'success' }
  const linux = group(bound, 'linux', passing.rows)
  const windows = group(bound, 'windows')
  assert.equal(verifyDevelopment(bound, context, jobs, [linux, windows]), true)
  assert.throws(
    () => verifyDevelopment(bound, context, { ...jobs, windows: 'skipped' }, [linux]),
    /windows/,
  )
  assert.throws(() => verifyDevelopment(bound, context, jobs, [linux]), /missing/i)
})

test('release requires the dispatched branch commit and every mandatory evidence item', () => {
  const release = { event: 'workflow_dispatch', run: '412', attempt: '2', candidate }
  assert.equal(releaseCandidate(release, 'refs/heads/release-candidate', candidate), candidate)
  for (const [source, ref, input] of [
    [context, 'refs/heads/release', candidate],
    [release, 'refs/tags/v1', candidate],
    [release, 'refs/heads/release', base],
    [release, 'refs/heads/release', 'main'],
  ])
    assert.throws(() => releaseCandidate(source, ref, input))
  const rows = Object.entries(releaseInventory).map(([platform, checks]) => ({
    ...release,
    platform,
    stages: { checkout: 'success', setup: 'success' },
    rows: checks.map(({ id }) => ({ id, status: 'success' })),
  }))
  const jobs = { input: 'success', linux: 'success', windows: 'success' }
  assert.equal(verifyRelease(release, jobs, rows), true)
  assert.throws(() => verifyRelease(release, { ...jobs, windows: 'skipped' }, rows), /windows/)
  assert.throws(() => verifyRelease(release, jobs, rows.slice(0, 1)), /missing/i)
  assert.throws(
    () => verifyRelease(release, jobs, [{ ...rows[0], rows: rows[0].rows.slice(1) }, rows[1]]),
    /missing/i,
  )
  assert.throws(
    () => verifyRelease(release, jobs, [{ ...rows[0], candidate: base }, rows[1]]),
    /binding/i,
  )
})

test('literal Windows arguments and machine browser outcomes fail closed', () => {
  assert.equal(windowsArgument('tests/spike/view\\.spec\\.ts$'), '"tests/spike/view\\.spec\\.ts$"')
  for (const unsafe of ['a"&other', '%PATH%', 'a!b', 'a\nb'])
    assert.throws(() => windowsArgument(unsafe), /argument/i)
  assert.equal(
    verifyEvidence({ stats: { expected: 1, unexpected: 0, flaky: 0, skipped: 0 } }),
    true,
  )
  for (const stats of [
    { expected: 0 },
    { expected: 1, skipped: 1 },
    { expected: 1, flaky: 1 },
    { expected: 1, unexpected: 1 },
  ]) {
    assert.throws(() => verifyEvidence({ stats }), /browser evidence/i)
  }
})

test('CLI endpoints use Git trees and route isolated, consumer, documentation and release inputs', () => {
  const parent = realpathSync(process.env.RUNNER_TEMP || tmpdir())
  const root = mkdtempSync(join(parent, 'frade-c3-routing-'))
  const cli = resolve('scripts/ci/workflows.mjs')
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'core.fsmonitor=false',
        '-c',
        'core.longpaths=true',
        '-c',
        'user.name=C3',
        '-c',
        'user.email=c3@example.test',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd: root, encoding: 'utf8' },
    ).trim()
  const file = (name, body) => {
    const target = join(root, name)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, body)
  }
  const commit = () => {
    git('add', '.')
    git('commit', '-qm', 'fixture')
    return git('rev-parse', 'HEAD')
  }
  const run = (event, sha, payload, options = {}) => {
    const eventPath = join(root, '.git', 'event.json')
    const report = join(root, '.git', 'report')
    const output = join(root, '.git', 'outputs')
    writeFileSync(eventPath, JSON.stringify(payload))
    writeFileSync(output, '')
    const result = spawnSync(process.execPath, [cli, 'plan', report], {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        GITHUB_EVENT_NAME: event,
        GITHUB_SHA: sha,
        GITHUB_RUN_ID: '88',
        GITHUB_RUN_ATTEMPT: '1',
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_OUTPUT: output,
        ...options,
      },
    })
    if (result.status !== 0) return { error: result.stderr ?? String(result.error) }
    return JSON.parse(readFileSync(join(report, 'plan.json'), 'utf8'))
  }
  const push = (before, after) => ({ ref: 'refs/heads/main', before, after })
  const pkg = (name, dependencies = {}) =>
    JSON.stringify({
      name: '@frade/' + name,
      scripts: { lint: 'lint', typecheck: 'check' },
      dependencies,
    })
  try {
    git('init', '-q', '-b', 'main')
    file('package.json', '{}')
    file('pnpm-workspace.yaml', 'packages: [packages/*, apps/*]')
    file('packages/runtime-contracts/package.json', pkg('runtime-contracts'))
    file('packages/runtime-contracts/src/index.ts', 'export const api = 1')
    file('packages/runtime-contracts/tests/contracts.test.ts', '// unit')
    file('packages/runtime-contracts/tests/presentation.test.ts', '// public entry-point coverage')
    file('apps/desktop/package.json', pkg('desktop', { '@frade/runtime-contracts': 'workspace:*' }))
    file('apps/desktop/tests/unit/bridge.test.ts', '// consumer')
    const a = commit()
    file('apps/desktop/tests/unit/bridge.test.ts', '// isolated changed case')
    const b = commit()
    const isolated = run('push', b, push(a, b))
    assert.deepEqual(
      isolated.plan.checks.map(({ owner, kind, argv }) => [owner, kind, argv.at(-1)]),
      [['apps/desktop', 'vitest', 'tests/unit/bridge.test.ts']],
    )
    file('packages/runtime-contracts/src/index.ts', 'export const api = 2')
    const c = commit()
    const consumer = run('push', c, push(b, c))
    assert.equal(consumer.error, undefined, consumer.error)
    assert.equal(consumer.error, undefined, consumer.error)
    assert.ok(
      consumer.plan.checks.some(
        ({ owner, argv }) => owner === 'apps/desktop' && argv.includes('tests/unit/bridge.test.ts'),
      ),
    )
    file('README.md', 'documentation')
    const d = commit()
    assert.deepEqual(
      run('push', d, push(c, d)).plan.checks.map(({ kind }) => kind),
      ['docs'],
    )
    file('.github/workflows/ci.yml', 'wiring')
    const e = commit()
    assert.deepEqual(requiredPlatforms(run('push', e, push(d, e)).plan), ['linux', 'windows'])
    file('unowned.bin', 'unknown')
    const f = commit()
    assert.match(run('push', f, push(e, f)).error, /unowned\.bin/)
    git('checkout', '-q', '-b', 'topic', e)
    file('README.md', 'PR documentation')
    const head = commit()
    git('checkout', '-q', 'main')
    git('merge', '--no-edit', '--no-ff', 'topic')
    const synthetic = git('rev-parse', 'HEAD')
    const pr = run('pull_request', synthetic, {
      pull_request: { merge_commit_sha: synthetic, base: { sha: f }, head: { sha: head } },
    })
    assert.equal(pr.plan.base, f)
    assert.deepEqual(
      pr.plan.checks.map(({ kind }) => kind),
      ['docs'],
    )
    assert.match(
      run('pull_request', head, {
        pull_request: { merge_commit_sha: head, base: { sha: f }, head: { sha: head } },
      }).error,
      /HEAD/,
    )
    assert.equal(
      run('push', synthetic, { ...push(f, synthetic), ref: 'refs/tags/demo' }).plan.disposition,
      'ignored',
    )
  } finally {
    assert.equal(dirname(realpathSync(root)), parent)
    assert.match(relative(parent, root), /^frade-c3-routing-[A-Za-z0-9]+$/)
    rmSync(root, { recursive: true, maxRetries: 3 })
  }
})

test('unit evidence rejects zero, skipped and incomplete results', () => {
  const clean = {
    success: true,
    numPassedTests: 2,
    numTotalTests: 2,
    numFailedTests: 0,
    numPendingTests: 0,
    numTodoTests: 0,
  }
  assert.equal(verifyUnitEvidence(clean, 'fixture'), true)
  for (const bad of [
    { numPassedTests: 0 },
    { numPendingTests: 1 },
    { numTodoTests: 1 },
    { numTotalTests: 3 },
    { success: false },
  ]) {
    assert.throws(() => verifyUnitEvidence({ ...clean, ...bad }, 'fixture'), /unit tests/)
  }
})

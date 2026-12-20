import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { after, test } from 'node:test'
import { gitChanges, makePlan, checkResults } from '../../scripts/ci/select.mjs'

const zero = '0'.repeat(40)
const one = '1'.repeat(40)
const push = (before, after, extra = {}) => ({
  event: 'push',
  sha: after,
  payload: { ref: 'refs/heads/topic', before, after, ...extra },
})

const fixtureRoots = []
after(() => {
  for (const root of fixtureRoots) {
    if (!/^frade-ci-[a-zA-Z0-9]+$/.test(relative(realpathSync(tmpdir()), realpathSync(root))))
      throw new Error('Unexpected fixture root')
    rmSync(root, { recursive: true })
  }
})

function repository() {
  const root = mkdtempSync(join(tmpdir(), 'frade-ci-'))
  fixtureRoots.push(root)
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'core.autocrlf=false',
        '-c',
        'core.longpaths=true',
        '-c',
        'core.fsmonitor=false',
        '-c',
        'user.name=CI',
        '-c',
        'user.email=ci@example.test',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd: root, encoding: 'utf8' },
    ).trim()
  git('init', '-q', '-b', 'main')
  function file(path, data) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), typeof data === 'string' ? data : JSON.stringify(data))
  }
  function commit(message = 'fixture') {
    git('add', '--all')
    git('commit', '-qm', message)
    return git('rev-parse', 'HEAD')
  }
  file('README.md', 'initial')
  return { root, git, file, commit }
}

test('push endpoints cover multiple commits and non-ancestor updates, not the worktree', () => {
  const { root, git, file, commit } = repository()
  const base = commit()
  file('docs/a.md', 'a')
  const middle = commit()
  file('docs/b.md', 'b')
  const head = commit()
  file('docs/dirty.md', 'dirty')
  assert.deepEqual(gitChanges(root, push(base, head)).changes, [
    { status: 'A', path: 'docs/a.md' },
    { status: 'A', path: 'docs/b.md' },
  ])
  git('checkout', '--detach', base)
  file('docs/c.md', 'c')
  const other = commit()
  assert.deepEqual(gitChanges(root, push(middle, other, { forced: true })).changes, [
    { status: 'D', path: 'docs/a.md' },
    { status: 'A', path: 'docs/c.md' },
    { status: 'A', path: 'docs/dirty.md' },
  ])
})

test('first push accepts one fully evidenced consecutive chain and rejects ambiguity', () => {
  const { root, file, commit } = repository()
  const base = commit()
  file('a.md', 'a')
  const a = commit()
  file('b.md', 'b')
  const b = commit()
  const event = push(zero, b, { created: true, commits: [{ id: a }, { id: b }] })
  assert.equal(gitChanges(root, event).base, base)
  assert.throws(
    () => gitChanges(root, push(zero, b, { created: true, commits: [] })),
    /first push/i,
  )
  assert.throws(
    () => gitChanges(root, push(zero, b, { created: true, commits: [{ id: base }, { id: b }] })),
    /first push/i,
  )
  assert.throws(() => gitChanges(root, push(one, b)), /object|commit/i)
  assert.throws(() => gitChanges(root, { ...push(a, b), sha: a }), /candidate/i)
  assert.equal(gitChanges(root, push(a, zero, { deleted: true })).reason, 'deleted-branch')
  assert.equal(gitChanges(root, push(zero, b, { ref: 'refs/tags/demo' })).reason, 'tag')
})

test('PR uses the exact synthetic merge tree and verifies the ordered parent pair', () => {
  const { root, git, file, commit } = repository()
  const start = commit()
  git('checkout', '-b', 'topic')
  file('topic.md', 'topic')
  const head = commit()
  git('checkout', 'main')
  file('main.md', 'main')
  const base = commit()
  git('merge', '--no-edit', '--no-ff', 'topic')
  const sha = git('rev-parse', 'HEAD')
  const pr = {
    event: 'pull_request',
    sha,
    payload: { pull_request: { base: { sha: base }, head: { sha: head }, merge_commit_sha: sha } },
  }
  assert.deepEqual(gitChanges(root, pr).changes, [{ status: 'A', path: 'topic.md' }])
  assert.throws(
    () =>
      gitChanges(root, {
        ...pr,
        payload: { pull_request: { ...pr.payload.pull_request, base: { sha: start } } },
      }),
    /parent/i,
  )
  assert.throws(() => gitChanges(root, { ...pr, sha: head }), /merge|candidate/i)
})

test('Git rename keeps both owners and deletion preserves the base name', () => {
  const { root, git, file, commit } = repository()
  file('old dir/á.js', 'to move')
  file('old dir/delete.js', 'delete')
  const a = commit()
  mkdirSync(join(root, 'new dir'))
  git('mv', 'old dir/á.js', 'new dir/á.js')
  git('rm', 'old dir/delete.js')
  const b = commit()
  assert.deepEqual(gitChanges(root, push(a, b)).changes, [
    { status: 'R', oldPath: 'old dir/á.js', path: 'new dir/á.js' },
    { status: 'D', path: 'old dir/delete.js' },
  ])
})

const dependency = (version) => ({ specifier: '*', version })
const packageFile = (name, dependencies = {}) => ({
  name,
  exports: './src/index.ts',
  dependencies,
  scripts: { lint: 'lint', typecheck: 'check', build: 'build' },
})
const checks = [{ kind: 'vitest', files: ['tests/api.test.ts'] }, { kind: 'typecheck' }]
const scope = {
  packages: {
    'packages/a': {
      dependency: { contract: 'dependencies', checks },
      rules: [{ paths: ['src/'], contract: 'a-api', checks }],
    },
    'packages/b': {
      dependency: { contract: 'dependencies', checks },
      rules: [{ paths: ['src/'], contract: 'b-implementation', checks }],
    },
    'packages/c': {
      dependency: { contract: 'dependencies', checks },
      rules: [{ paths: ['src/'], contract: 'c-implementation', checks }],
    },
  },
  consumers: [
    {
      from: 'packages/a',
      contract: 'a-api',
      to: 'packages/b',
      checks: [{ kind: 'vitest', files: ['tests/api.test.ts'], builds: ['packages/a'] }],
    },
  ],
  shared: [
    { paths: ['eslint.config.js'], contract: 'lint', packages: '*', checks: [{ kind: 'lint' }] },
    {
      paths: ['.github/workflows/'],
      contract: 'CI selection',
      packages: ['repository'],
      checks: [{ kind: 'selector' }],
    },
  ],
}

function workspace() {
  const repo = repository()
  repo.file('package.json', { name: 'frade', packageManager: 'pnpm@12.6.0' })
  repo.file('pnpm-workspace.yaml', { packages: ['packages/*'] })
  for (const name of ['a', 'b', 'c']) {
    repo.file(
      'packages/' + name + '/package.json',
      packageFile(name, name === 'b' ? { a: 'workspace:*' } : {}),
    )
    repo.file('packages/' + name + '/src/index.ts', 'original')
    repo.file('packages/' + name + '/tests/api.test.ts', '// fixture')
  }
  return repo
}

const settings = () => ({
  lockfileVersion: '9.0',
  importers: { '.': { packageManagerDependencies: { pnpm: dependency('12.6.0') } } },
  packages: { 'pnpm@12.6.0': {} },
  snapshots: { 'pnpm@12.6.0': {} },
})

const lock = () => ({
  lockfileVersion: '9.0',
  importers: {
    '.': {},
    'packages/a': { dependencies: { ext: dependency('1.0.0(peer@1.0.0)') } },
    'packages/b': { dependencies: { a: dependency('link:../a') } },
    'packages/c': { devDependencies: { ext: dependency('1.0.0(peer@2.0.0)') } },
  },
  packages: {
    'ext@1.0.0': {},
    'peer@1.0.0': {},
    'peer@2.0.0': {},
    'leaf@1.0.0': {},
    'orphan@1.0.0': {},
  },
  snapshots: {
    'ext@1.0.0(peer@1.0.0)': { dependencies: { peer: '1.0.0', leaf: '1.0.0' } },
    'ext@1.0.0(peer@2.0.0)': { dependencies: { peer: '2.0.0' } },
    'peer@1.0.0': {},
    'peer@2.0.0': {},
    'leaf@1.0.0': {},
    'orphan@1.0.0': {},
  },
})
const lockText = (a, b) => JSON.stringify(a) + '\n---\n' + JSON.stringify(b)
const select = (repo, before, after, config = scope) =>
  makePlan(repo.root, push(before, after), config)
const selected = (plan) => plan.checks.map(({ owner, kind }) => owner + ':' + kind).sort()

test('local source chooses its owner, while a public contract chooses a focused consumer and only supplier builds', () => {
  const repo = workspace()
  const a = repo.commit()
  repo.file('packages/c/src/index.ts', 'changed')
  const b = repo.commit()
  assert.deepEqual(selected(select(repo, a, b)), ['packages/c:typecheck', 'packages/c:vitest'])
  repo.file('packages/a/src/index.ts', 'changed')
  const c = repo.commit()
  const plan = select(repo, b, c)
  assert.deepEqual(selected(plan), [
    'packages/a:typecheck',
    'packages/a:vitest',
    'packages/b:vitest',
  ])
  assert.deepEqual(plan.checks.find((row) => row.owner === 'packages/b').builds, ['packages/a'])
  assert.deepEqual(plan.checks.find((row) => row.owner === 'packages/b').argv, [
    'pnpm',
    '--fail-if-no-match',
    '--filter',
    'b',
    'exec',
    'vitest',
    'run',
    'tests/api.test.ts',
  ])
})

test('shared lint is scoped; documentation has an explicit reason; unknown paths fail', () => {
  const repo = workspace()
  const a = repo.commit()
  repo.file('eslint.config.js', 'config')
  const b = repo.commit()
  assert.deepEqual(selected(select(repo, a, b)), [
    'packages/a:lint',
    'packages/b:lint',
    'packages/c:lint',
  ])
  repo.file('docs/engineering/evidence/' + 'a'.repeat(230) + '/readme.md', '# document')
  const c = repo.commit()
  const docs = select(repo, b, c)
  assert.deepEqual(selected(docs), ['repository:docs'])
  assert.ok(docs.signals.includes('windows-checkout'))
  repo.file('unmapped.bin', 'file')
  const d = repo.commit()
  assert.throws(() => select(repo, c, d), /unmapped.bin/)
})

test('lock-only changes distinguish reachable resolution, peers, transitive edges, setup, and unreachable entries', () => {
  const repo = workspace()
  const setup = settings()
  const resolution = lock()
  repo.file('pnpm-lock.yaml', lockText(setup, resolution))
  let before = repo.commit()
  const next = () => {
    repo.file('pnpm-lock.yaml', lockText(setup, resolution))
    const after = repo.commit()
    const plan = select(repo, before, after)
    before = after
    return plan
  }
  resolution.packages['leaf@1.0.0'].resolution = { integrity: 'changed' }
  assert.deepEqual(selected(next()), [
    'packages/a:typecheck',
    'packages/a:vitest',
    'packages/b:typecheck',
    'packages/b:vitest',
  ])
  resolution.snapshots['ext@1.0.0(peer@2.0.0)'].optional = true
  assert.deepEqual(selected(next()), ['packages/c:typecheck', 'packages/c:vitest'])
  resolution.packages['orphan@1.0.0'].resolution = { integrity: 'does not affect any importer' }
  const orphan = next()
  assert.deepEqual(selected(orphan), ['repository:lockfile'])
  assert.match(orphan.reasons.join(' '), /unreachable/i)
  setup.packages['pnpm@12.6.0'].resolution = { integrity: 'toolchain' }
  const toolchain = next()
  assert.deepEqual(selected(toolchain), ['repository:toolchain', 'repository:toolchain'])
  assert.deepEqual(toolchain.checks.map((check) => check.platform).sort(), ['linux', 'windows'])
  assert.deepEqual(toolchain.checks[0].argv, [
    'node',
    'scripts/ci/select.mjs',
    'check-toolchain',
    toolchain.candidate,
  ])
  setup.packages['pnpm@12.6.0'].resolution.integrity = 'second toolchain change'
  resolution.snapshots['leaf@1.0.0'].optional = true
  assert.deepEqual(selected(next()), [
    'packages/a:typecheck',
    'packages/a:vitest',
    'packages/b:typecheck',
    'packages/b:vitest',
    'repository:toolchain',
    'repository:toolchain',
  ])
  resolution.importers['packages/c'].devDependencies.ext.specifier = '1.0.0'
  assert.deepEqual(selected(next()), ['packages/c:typecheck', 'packages/c:vitest'])
  resolution.importers['packages/c'].devDependencies.ext.version = 'unresolved'
  assert.throws(() => next(), /snapshot|resolution/i)
})

test('plan rejects arbitrary commands, empty meanings and missing, stale or unsuccessful expected results', () => {
  const repo = workspace()
  const a = repo.commit()
  repo.file('packages/c/src/index.ts', 'changed')
  const b = repo.commit()
  const c = select(repo, a, b)
  const results = c.checks.map(({ id }) => ({ id, candidate: b, status: 'success' }))
  assert.equal(checkResults(c, results), true)
  assert.throws(() => checkResults(c, results.slice(1)), /missing/i)
  assert.throws(
    () => checkResults(c, [{ ...results[0], candidate: one }, results[1]]),
    /candidate/i,
  )
  for (const status of ['cancelled', 'failure', 'skipped']) {
    assert.throws(() => checkResults(c, [{ ...results[0], status }, results[1]]), /status/i)
  }
  assert.throws(
    () =>
      checkResults({ version: 1, candidate: b, disposition: 'check', checks: [], reasons: [] }, []),
    /empty/i,
  )
  const invalid = structuredClone(scope)
  invalid.packages['packages/c'].rules[0].checks = [
    { kind: 'command', argv: ['pnpm', 'check:all'] },
  ]
  assert.throws(() => select(repo, a, b, invalid), /command|check/i)
  invalid.packages['packages/c'].rules[0].checks = [{ kind: 'vitest', files: [] }]
  assert.throws(() => select(repo, a, b, invalid), /test file/i)
})

test('shared CI controls select the repository selector without a package or workspace suite', () => {
  const repo = workspace()
  const a = repo.commit()
  repo.file('.github/workflows/ci.yml', 'workflow')
  const b = repo.commit()
  const plan = select(repo, a, b)
  assert.deepEqual(selected(plan), ['repository:selector'])
  assert.deepEqual(plan.checks[0].argv, [
    'node',
    '--test',
    'tests/ci/select.test.mjs',
    'tests/ci/workflows.test.mjs',
  ])
})

test('Git NUL-delimited paths preserve tab and newline records on every host', () => {
  const { root, git, commit } = repository()
  const base = commit()
  const unsafeOnlyForCheckout = 'docs/tab\tand\nnewline.md'
  const invoke = (args, input) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', input }).trim()
  const blob = git('rev-parse', base + ':README.md')
  const docs = invoke(
    ['mktree', '-z'],
    '100644 blob ' + blob + '\t' + unsafeOnlyForCheckout.slice(5) + '\0',
  )
  const tree = invoke(
    ['mktree', '-z'],
    '100644 blob ' + blob + '\tREADME.md\0' + '040000 tree ' + docs + '\tdocs\0',
  )
  const after = invoke([
    '-c',
    'user.name=CI',
    '-c',
    'user.email=ci@example.test',
    'commit-tree',
    tree,
    '-p',
    base,
    '-m',
    'fixture',
  ])
  assert.deepEqual(gitChanges(root, push(base, after)).changes, [
    { status: 'A', path: unsafeOnlyForCheckout },
  ])
})

test('cross-package rename and deletion select both owners, with no incidental consumer', () => {
  const repo = workspace()
  repo.file('packages/a/src/old.ts', 'unique rename contents')
  repo.file('packages/b/src/deleted.ts', 'unique deletion contents')
  const a = repo.commit()
  repo.git('mv', 'packages/a/src/old.ts', 'packages/c/src/renamed.ts')
  repo.git('rm', 'packages/b/src/deleted.ts')
  const b = repo.commit()
  const plan = select(repo, a, b)
  assert.deepEqual(
    [...new Set(plan.checks.map(({ owner }) => owner))],
    ['packages/a', 'packages/b', 'packages/c'],
  )
  assert.ok(
    plan.checks.some(
      ({ owner, reasons }) => owner === 'packages/a' && reasons.includes('packages/a/src/old.ts'),
    ),
  )
  assert.ok(
    plan.checks.some(
      ({ owner, reasons }) =>
        owner === 'packages/c' && reasons.includes('packages/c/src/renamed.ts'),
    ),
  )
  assert.ok(
    plan.checks.some(
      ({ owner, reasons }) =>
        owner === 'packages/b' && reasons.includes('packages/b/src/deleted.ts'),
    ),
  )
})

test('a provider dev dependency stays private and only reachable application resolution propagates', () => {
  const repo = workspace()
  const setup = settings()
  const resolution = lock()
  resolution.importers['packages/a'].devDependencies = { dev: dependency('1.0.0') }
  resolution.packages['dev@1.0.0'] = { resolution: { integrity: 'old' } }
  resolution.snapshots['dev@1.0.0'] = {}
  repo.file('pnpm-lock.yaml', lockText(setup, resolution))
  const before = repo.commit()
  resolution.packages['dev@1.0.0'].resolution.integrity = 'new'
  repo.file('pnpm-lock.yaml', lockText(setup, resolution))
  assert.deepEqual(selected(select(repo, before, repo.commit())), [
    'packages/a:typecheck',
    'packages/a:vitest',
  ])
})

test('known executable documentation selects its consumer and keeps content validation', () => {
  const repo = workspace()
  const map = structuredClone(scope)
  map.shared.push({
    paths: ['docs/scenarios.json'],
    contract: 'BDD',
    packages: ['packages/a'],
    checks: [{ kind: 'vitest', files: ['tests/api.test.ts'] }],
  })
  const before = repo.commit()
  repo.file('docs/scenarios.json', {})
  const after = repo.commit()
  const plan = select(repo, before, after, map)
  assert.deepEqual(selected(plan), ['packages/a:vitest', 'repository:docs'])
  assert.deepEqual(plan.checks.find(({ owner }) => owner === 'repository').argv, [
    'node',
    'scripts/ci/select.mjs',
    'documents',
    before,
    after,
  ])
  assert.deepEqual(plan.reasons, [])
})

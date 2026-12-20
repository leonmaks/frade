import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, delimiter } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkResults, makePlan } from './select.mjs'
import { git } from './git-scope.mjs'

const sha = (value) =>
  typeof value === 'string' && /^[a-f0-9]{40}$/.test(value) && !/^0+$/.test(value)
const digest = (value) => createHash('sha256').update(value).digest('hex')
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const write = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n')
const platforms = ['linux', 'windows']
const command = (id, argv, browser = false) => ({ id, argv, browser })

export const releaseInventory = {
  linux: [
    command('lint', ['pnpm', 'lint']),
    command('typecheck', ['pnpm', 'typecheck']),
    command('workspace-unit', [
      'pnpm',
      'exec',
      'turbo',
      'run',
      'test',
      '--concurrency=2',
      '--force',
      '--',
      '--reporter=json',
      '--outputFile=.frade-release-unit.json',
    ]),
    command('bdd-traceability', ['pnpm', 'test:bdd']),
    command('integration-boundaries', ['pnpm', 'test:boundaries']),
    command('production-build', ['pnpm', 'build']),
    command('architecture-boundaries', ['pnpm', 'check:boundaries']),
    command('ui-compliance', ['pnpm', 'ui:compliance']),
    command('routing-architecture', ['pnpm', 'routing:v2:arch-gate']),
    command('ci-contracts', [
      'node',
      '--test',
      'tests/ci/select.test.mjs',
      'tests/ci/workflows.test.mjs',
      'tests/agent-review/stage-policy.test.mjs',
      'tests/agent-review/workflow.test.mjs',
      'scripts/agent-review/publication.test.mjs',
      'scripts/agent-review/transport/transport.test.mjs',
    ]),
  ],
  windows: [
    command('windows-checkout-contract', ['node', '--test', 'tests/ci/windows-checkout.test.mjs']),
    command('chromium-install', [
      'pnpm',
      '--filter',
      '@frade/draw',
      'exec',
      'playwright',
      'install',
      'chromium',
    ]),
    command('draw-visual-e2e', ['pnpm', 'test:e2e'], true),
    command('desktop-e2e', ['pnpm', 'test:desktop'], true),
    command('drawio-native-transfer', ['node', 'scripts/ci/native-transfer.mjs'], true),
  ],
}
const failure = (message) => {
  throw new Error(message)
}

function validContext(value) {
  if (
    !['push', 'pull_request', 'workflow_dispatch'].includes(value?.event) ||
    !/^\d+$/.test(value.run) ||
    !/^[1-9]\d*$/.test(value.attempt) ||
    !sha(value.candidate)
  ) {
    failure('Invalid CI event/run/candidate binding')
  }
}

function checkEvent(context, payload) {
  if (!payload || typeof payload !== 'object') failure('Invalid GitHub event payload')
  if (context.event === 'push' && typeof payload.ref !== 'string') failure('Missing push ref')
  if (context.event === 'pull_request' && !payload.pull_request)
    failure('Missing pull request binding')
}

export function bindPlan(plan, context, payload) {
  // Deleted branch events can carry the default branch SHA. The ignored disposition
  // is explicit evidence; all work-bearing plans must match the candidate.
  validContext(context)
  if (
    context.event === 'workflow_dispatch' ||
    (plan.disposition !== 'ignored' && plan.candidate !== context.candidate)
  ) {
    failure('Unexpected development event or plan candidate')
  }
  const body = { context, eventDigest: digest(payload), plan }
  return { ...body, digest: digest(JSON.stringify(body)) }
}

function boundPlan(envelope, context) {
  validContext(context)
  if (
    !envelope ||
    ['event', 'run', 'attempt', 'candidate'].some(
      (key) => envelope.context?.[key] !== context[key],
    ) ||
    !/^[a-f0-9]{64}$/.test(envelope.eventDigest) ||
    envelope.digest !==
      digest(
        JSON.stringify({
          context: envelope.context,
          eventDigest: envelope.eventDigest,
          plan: envelope.plan,
        }),
      )
  ) {
    failure('Development plan binding mismatch')
  }
  return envelope.plan
}

export function requiredPlatforms(plan) {
  if (
    !Array.isArray(plan?.checks) ||
    plan.checks.some((check) => !platforms.includes(check.platform))
  ) {
    failure('Invalid plan platform')
  }
  return platforms.filter(
    (platform) =>
      plan.checks.some((check) => check.platform === platform) ||
      (platform === 'windows' && plan.signals?.includes('windows-checkout')),
  )
}

function verifyGroups(required, context, groups, jobs, validate) {
  for (const platform of platforms) {
    const expected = required.includes(platform) ? 'success' : 'skipped'
    if (jobs[platform] !== expected)
      failure(platform + ' job must be ' + expected + ', got ' + jobs[platform])
  }
  if (required.length !== new Set(required).size || !Array.isArray(groups))
    failure('Invalid platform evidence')
  const pending = new Set(required)
  for (const record of groups) {
    if (!pending.delete(record.platform))
      failure('Unexpected or duplicate ' + record.platform + ' evidence')
    if (['run', 'attempt', 'candidate'].some((key) => record[key] !== context[key])) {
      failure('Execution evidence binding mismatch')
    }
    if (record.stages?.checkout !== 'success') failure(record.platform + ' checkout not verified')
    if (!Array.isArray(record.rows)) failure('Missing results for ' + record.platform)
    validate(record)
  }
  if (pending.size) failure('Missing platform evidence: ' + [...pending].join(', '))
}

export function verifyDevelopment(envelope, context, jobs, groups) {
  if (jobs.plan !== 'success') failure('Development planner failed or did not run')
  const plan = boundPlan(envelope, context)
  const rows = []
  verifyGroups(requiredPlatforms(plan), context, groups, jobs, (record) => {
    if (envelope.digest !== record.planDigest) failure('Execution plan binding mismatch')
    const expected = new Set(
      plan.checks.filter(({ platform }) => platform === record.platform).map(({ id }) => id),
    )
    const setup = expected.size ? 'success' : 'not-required'
    if (record.stages.setup !== setup) failure(record.platform + ' setup ' + record.stages.setup)
    for (const row of record.rows)
      if (!expected.has(row.id)) failure('Unexpected result on ' + record.platform)
    rows.push(...record.rows)
  })
  return checkResults(plan, rows)
}

export function releaseCandidate(context, ref, input) {
  validContext(context)
  if (
    context.event !== 'workflow_dispatch' ||
    !/^refs\/heads\/[^/].*$/.test(ref) ||
    !sha(input) ||
    input !== context.candidate
  )
    failure('Release must identify the exact dispatched branch SHA')
  return input
}

export function verifyRelease(context, jobs, groups) {
  validContext(context)
  if (context.event !== 'workflow_dispatch' || jobs.input !== 'success')
    failure('Release input was not accepted')
  verifyGroups(platforms, context, groups, jobs, (record) => {
    if (record.event !== context.event) failure('Release event binding mismatch')
    if (record.stages.setup !== 'success') failure(record.platform + ' release setup absent')
    const pending = new Set(releaseInventory[record.platform].map(({ id }) => id))
    for (const { id, status } of record.rows) {
      if (!pending.delete(id)) failure('Unexpected or duplicate release evidence: ' + id)
      if (status !== 'success') failure('Unsuccessful release result: ' + id)
    }
    if (pending.size) failure('Missing mandatory release evidence: ' + [...pending].join(', '))
  })
  return true
}

export function windowsArgument(arg) {
  if (typeof arg !== 'string' || /["%!\r\n\0&|<>^]/.test(arg) || arg.endsWith('\\')) {
    failure('Unsupported Windows command argument')
  }
  return '"' + arg + '"'
}

export function verifyEvidence(report) {
  const { expected, skipped = 0, flaky = 0, unexpected = 0 } = report?.stats ?? {}
  if (!Number.isInteger(expected) || expected < 1 || skipped || flaky || unexpected) {
    failure('Missing or unsuccessful browser evidence')
  }
  return true
}

function run(argv, { cwd, env, log = [] }) {
  const [tool, ...args] = argv
  if (!['pnpm', 'node'].includes(tool)) failure('Unknown command tool')
  let executable = tool === 'node' ? process.execPath : 'pnpm'
  let parameters = args
  let windowsVerbatimArguments = false
  if (tool === 'pnpm' && process.platform === 'win32') {
    executable = process.env.PATH.split(delimiter)
      .map((part) => join(part, 'pnpm.exe'))
      .find(existsSync)
    if (!executable) {
      executable = process.env.ComSpec ?? 'cmd.exe'
      parameters = [
        '/d',
        '/v:off',
        '/s',
        '/c',
        '"pnpm.cmd ' + args.map(windowsArgument).join(' ') + '"',
      ]
      windowsVerbatimArguments = true
    }
  }
  const result = spawnSync(executable, parameters, {
    cwd,
    env,
    stdio: 'inherit',
    windowsVerbatimArguments,
  })
  log.push({ argv, exit: result.status, signal: result.signal })
  if (result.error || result.status !== 0)
    failure(
      'Command failed: ' +
        JSON.stringify(argv) +
        ' (' +
        (result.error?.code ?? result.status ?? result.signal) +
        ')',
    )
}

function gitHead(root, context) {
  validContext(context)
  if (git(root, ['rev-parse', 'HEAD']).trim() !== context.candidate)
    failure('Checkout HEAD differs from candidate')
}

function exactPnpm(root) {
  const pkg = json(join(root, 'package.json'))
  const range = pkg.engines?.node
  const pin = /^pnpm@(\d+\.\d+\.\d+)(?:\+[A-Za-z0-9.]+)?$/.exec(pkg.packageManager)?.[1]
  if (!pin || range !== '>=24.0.0 <25' || Number(process.versions.node.split('.')[0]) !== 24) {
    failure('Unknown committed pnpm or unsupported Node: ' + range)
  }
  const native =
    process.platform === 'win32' &&
    process.env.PATH.split(delimiter)
      .map((part) => join(part, 'pnpm.exe'))
      .find(existsSync)
  const result =
    native || process.platform !== 'win32'
      ? spawnSync(native || 'pnpm', ['--version'], { cwd: root, encoding: 'utf8' })
      : spawnSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/c', 'pnpm.cmd', '--version'], {
          cwd: root,
          encoding: 'utf8',
        })
  if (result.status !== 0 || result.stdout.trim() !== pin)
    failure('pnpm version does not match committed pin ' + pin)
  return { node: process.versions.node, pnpm: pin }
}

function cleanToolchain(root) {
  git(root, [
    'diff',
    '--exit-code',
    'HEAD',
    '--',
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
  ])
}

function packageName(root, path) {
  if (!/^(apps|packages|tools)\/[a-z][a-z0-9-]*$/.test(path))
    failure('Invalid selected package directory')
  const manifest = JSON.parse(git(root, ['show', 'HEAD:' + path + '/package.json']))
  if (!/^(?:@[a-z0-9-]+\/)?[a-z0-9][a-z0-9.-]*$/.test(manifest.name))
    failure('Invalid selected package name')
  return manifest.name
}

function install(root, filter, log) {
  const versions = exactPnpm(root)
  cleanToolchain(root)
  run(['pnpm', ...filter, 'install', '--frozen-lockfile'], { cwd: root, log })
  cleanToolchain(root)
  return versions
}

function fetchBefore(root, context, payload) {
  if (
    context.event !== 'push' ||
    payload.after !== context.candidate ||
    payload.deleted ||
    !payload.ref?.startsWith('refs/heads/') ||
    !sha(payload.before)
  )
    return
  const args = ['cat-file', '-e', payload.before + '^{commit}']
  try {
    git(root, args)
  } catch {
    // The target is a full SHA from the push event. Repository and ref namespace are fixed.
    git(root, ['fetch', '--no-tags', 'origin', payload.before])
    git(root, args)
  }
}

function developmentPlan(root, context, rawEvent) {
  gitHead(root, context)
  const payload = JSON.parse(rawEvent)
  checkEvent(context, payload)
  fetchBefore(root, context, payload)
  return bindPlan(
    makePlan(root, { event: context.event, sha: context.candidate, payload }),
    context,
    rawEvent,
  )
}

function stage(record, field, writeRecord, action) {
  record.stages[field] = 'failure'
  writeRecord()
  const value = action()
  record.stages[field] = 'success'
  writeRecord()
  return value
}

function selectedChecks(root, context, envelope, platform, rawEvent, reportDir) {
  const plan = boundPlan(envelope, context)
  if (!requiredPlatforms(plan).includes(platform)) failure('Platform is outside the plan')
  const checks = plan.checks.filter((entry) => entry.platform === platform)
  const output = join(reportDir, platform + '.json')
  const record = {
    ...context,
    planDigest: envelope.digest,
    platform,
    stages: { checkout: 'not-run', setup: 'not-run' },
    setupLog: [],
    rows: [],
  }
  const save = () => write(output, record)
  stage(record, 'checkout', save, () => gitHead(root, context))
  if (!checks.length) {
    if (digest(rawEvent) !== envelope.eventDigest) failure('Checkout-only event binding mismatch')
    record.stages.setup = 'not-required'
    save()
    return
  }
  stage(record, 'setup', save, () => {
    const packages = new Set(['@frade/adapter-yaml'])
    for (const check of checks) {
      if (check.owner !== 'repository') packages.add(packageName(root, check.owner))
      if (check.kind === 'native-transfer') packages.add('@frade/draw')
      if (check.kind === 'ui-traceability') {
        packages.add('@frade/draw')
        packages.add('@frade/ui-workspace')
      }
      for (const supplier of check.builds) packages.add(packageName(root, supplier))
    }
    const filters = checks.some(({ kind }) => kind === 'toolchain')
      ? []
      : [...packages].flatMap((pkg) => ['--filter', pkg + '...'])
    record.versions = install(root, filters, record.setupLog)
    if (developmentPlan(root, context, rawEvent).digest !== envelope.digest)
      failure('Executor regenerated a different plan')
  })
  const built = new Set()
  let chromium = false
  for (const { id, owner, argv, kind, builds } of checks) {
    const entry = { id, candidate: context.candidate, status: 'failure', build: [], commands: [] }
    record.rows.push(entry)
    save()
    try {
      if (kind === 'toolchain') {
        // The executable version and frozen lockfile were already verified by setup.
        entry.setupEvidence = record.versions
      } else {
        for (const supplier of builds) {
          if (!built.has(supplier)) {
            const name = packageName(root, supplier)
            run(['pnpm', '--fail-if-no-match', '--filter', name, 'run', 'build'], {
              cwd: root,
              log: entry.build,
            })
            built.add(supplier)
          }
        }
        const chromiumRequired =
          kind === 'native-transfer' || (kind === 'playwright' && owner === 'packages/draw')
        if (chromiumRequired && !chromium) {
          run(['pnpm', '--filter', '@frade/draw', 'exec', 'playwright', 'install', 'chromium'], {
            cwd: root,
            log: entry.commands,
          })
          chromium = true
        }
        if (kind === 'vitest') {
          const report = join(reportDir, id + '-unit.json')
          run([...argv, '--reporter=json', '--outputFile=' + report], {
            cwd: root,
            log: entry.commands,
          })
          verifyUnitEvidence(json(report), owner)
        } else if (kind === 'playwright' || kind === 'native-transfer') {
          const report = join(reportDir, id + '-browser.json')
          const browserArgs =
            kind === 'playwright' ? [...argv, '--reporter=json', '--forbid-only'] : argv
          run(browserArgs, {
            cwd: root,
            log: entry.commands,
            env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: report },
          })
          verifyEvidence(json(report))
        } else run(argv, { cwd: root, log: entry.commands })
        if (kind === 'build') built.add(owner)
      }
      entry.status = 'success'
    } finally {
      save()
    }
  }
  cleanToolchain(root)
}

export function verifyUnitEvidence(report, label) {
  if (
    !Number.isInteger(report?.numPassedTests) ||
    report.numPassedTests < 1 ||
    report.numFailedTests ||
    report.numPendingTests ||
    report.numTodoTests ||
    report.numTotalTests !== report.numPassedTests ||
    report.success !== true
  ) {
    failure('Missing, failed, or skipped unit tests: ' + label)
  }
  return true
}
function verifyWorkspaceUnitReports(root, reportDir) {
  const snapshot = git(root, ['ls-tree', '-r', '-z', '--name-only', 'HEAD'])
  const manifests = snapshot
    .split('\0')
    .filter((name) => /^(apps|packages|tools)\/[^/]+\/package\.json$/.test(name))
  if (!manifests.length) failure('No release workspace manifests')
  const output = join(reportDir, 'workspace-unit')
  mkdirSync(output, { recursive: true })
  for (const file of manifests) {
    const manifest = json(join(root, file))
    if (!manifest.scripts?.test) failure('Release workspace package lacks tests: ' + file)
    const source = join(root, file, '..', '.frade-release-unit.json')
    if (!/^(?:@[a-z0-9-]+\/)?[a-z0-9][a-z0-9.-]*$/.test(manifest.name)) {
      failure('Invalid release workspace package name: ' + file)
    }
    const report = json(source)
    write(join(output, manifest.name.replace('/', '-') + '.json'), report)
    verifyUnitEvidence(report, file)
  }
}
function runRelease(root, context, platform, reportDir, ref, input) {
  releaseCandidate(context, ref, input)
  const record = {
    ...context,
    platform,
    stages: { checkout: 'not-run', setup: 'not-run' },
    setupLog: [],
    rows: [],
  }
  const save = () => write(join(reportDir, platform + '.json'), record)
  stage(record, 'checkout', save, () => gitHead(root, context))
  stage(record, 'setup', save, () => {
    record.versions = install(root, [], record.setupLog)
  })
  let failed = false
  for (const { id, argv, browser } of releaseInventory[platform]) {
    const entry = { id, status: 'failure', commands: [] }
    record.rows.push(entry)
    save()
    try {
      const report = join(reportDir, id + '-browser.json')
      const args =
        browser && argv[0] === 'pnpm' ? [...argv, '--reporter=json', '--forbid-only'] : argv
      run(args, {
        cwd: root,
        log: entry.commands,
        env: { ...process.env, ...(browser && { PLAYWRIGHT_JSON_OUTPUT_FILE: report }) },
      })
      if (browser) verifyEvidence(json(report))
      if (id === 'workspace-unit') verifyWorkspaceUnitReports(root, reportDir)
      entry.status = 'success'
    } catch (error) {
      entry.error = error.message
      failed = true
    } finally {
      save()
    }
  }
  cleanToolchain(root)
  if (failed) failure('Mandatory release checks failed')
}

function contextFromEnv() {
  return {
    candidate: process.env.GITHUB_SHA,
    event: process.env.GITHUB_EVENT_NAME,
    run: process.env.GITHUB_RUN_ID,
    attempt: process.env.GITHUB_RUN_ATTEMPT,
  }
}
function status() {
  return {
    plan: process.env.PLAN_JOB,
    input: process.env.INPUT_JOB,
    linux: process.env.LINUX_JOB,
    windows: process.env.WINDOWS_JOB,
  }
}
function records(dir, prefix, attempt) {
  return platforms.flatMap((platform) => {
    const file = join(dir, prefix + '-' + platform + '-' + attempt, platform + '.json')
    return existsSync(file) ? [json(file)] : []
  })
}

function cli([mode, arg, path, planFile]) {
  const context = contextFromEnv()
  const root = process.cwd()
  validContext(context)
  if (mode === 'release-input') {
    gitHead(root, context)
    return releaseCandidate(context, process.env.GITHUB_REF, process.env.RELEASE_CANDIDATE)
  }
  if (mode === 'coordinate') {
    gitHead(root, context)
    if (arg === 'release')
      return verifyRelease(context, status(), records(path, 'release', context.attempt))
    if (status().plan !== 'success') failure('Development planner failed: ' + status().plan)
    return verifyDevelopment(
      json(join(path, 'development-plan-' + context.attempt, 'plan.json')),
      context,
      status(),
      records(path, 'development', context.attempt),
    )
  }
  if (mode === 'bootstrap-selector') {
    gitHead(root, context)
    return install(root, ['--filter', '@frade/adapter-yaml...'], [])
  }
  if (mode === 'plan') {
    cleanToolchain(root)
    const envelope = developmentPlan(
      root,
      context,
      readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'),
    )
    const required = requiredPlatforms(envelope.plan)
    mkdirSync(arg, { recursive: true })
    write(join(arg, 'plan.json'), envelope)
    const outputs = [
      ...platforms.map((platform) => platform + '=' + required.includes(platform)),
      'windows_tasks=' + envelope.plan.checks.some(({ platform }) => platform === 'windows'),
    ]
    writeFileSync(process.env.GITHUB_OUTPUT, outputs.join('\n') + '\n', { flag: 'a' })
    return envelope.digest
  }
  if (!platforms.includes(arg)) failure('Unsupported job platform')
  const directory = resolve(path)
  mkdirSync(directory, { recursive: true })
  if (mode === 'execute')
    return selectedChecks(
      root,
      context,
      json(planFile),
      arg,
      readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'),
      directory,
    )
  if (mode === 'release')
    return runRelease(
      root,
      context,
      arg,
      directory,
      process.env.GITHUB_REF,
      process.env.RELEASE_CANDIDATE,
    )
  failure('Unknown workflow command')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = cli(process.argv.slice(2))
    if (result !== undefined) console.log(result)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

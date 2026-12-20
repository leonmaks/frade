import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { git, gitChanges, readTree } from './git-scope.mjs'
import { compareLocks, readYaml } from './lock-scope.mjs'
import { policy } from './scope-map.mjs'

export { gitChanges }

const manifest = 'package.json'
const lockfile = 'pnpm-lock.yaml'
const workspaceFile = 'pnpm-workspace.yaml'
const rootOwner = 'repository'
const match = (path, paths) =>
  paths.some((pattern) => (pattern.endsWith('/') ? path.startsWith(pattern) : path === pattern))
const regular = (file) => file && ['100644', '100755'].includes(file.mode)
const dependencyFields = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
]
const packagesFor = (rule, packages) =>
  rule.packages === '*' ? [...packages.keys()] : rule.packages

function workspace(tree) {
  const [config, ...extra] = readYaml(tree.read(workspaceFile))
  if (
    extra.length ||
    !Array.isArray(config?.packages) ||
    !config.packages.length ||
    config.packages.some((entry) => typeof entry !== 'string' || !/^[a-z][a-z-]*\/\*$/.test(entry))
  ) {
    throw new Error('Unsupported pnpm workspace package patterns')
  }
  const packages = new Map()
  const names = new Set()
  const roots = new Set(config.packages.map((entry) => entry.slice(0, -2)))
  for (const [file] of tree.files) {
    const parts = file.split('/')
    if (parts.length !== 3 || parts[2] !== manifest || !roots.has(parts[0])) continue
    const owner = parts.slice(0, 2).join('/')
    const data = JSON.parse(tree.read(file))
    if (
      !/^[a-z][a-z0-9-]*\/[a-z][a-z0-9-]*$/.test(owner) ||
      typeof data.name !== 'string' ||
      !/^(?:@[a-z0-9-]+\/)?[a-z0-9][a-z0-9.-]*$/.test(data.name) ||
      names.has(data.name)
    )
      throw new Error('Invalid or duplicate workspace manifest: ' + owner)
    names.add(data.name)
    packages.set(owner, data)
  }
  return packages
}

export function inspectWorkspace(root, base, candidate) {
  const before = readTree(root, base)
  const after = readTree(root, candidate)
  const left = workspace(before)
  const right = workspace(after)
  return {
    before: [...left.keys()],
    after: [...right.keys()],
    ...compareLocks(before.read(lockfile), after.read(lockfile), left, right),
  }
}

function workspaceDependency(source, target) {
  // A registry dependency sharing a workspace name is still a registry dependency.
  return dependencyFields.some((field) =>
    Object.entries(source[field] ?? {}).some(
      ([name, value]) =>
        typeof value === 'string' &&
        value.startsWith('workspace:') &&
        (name === target.name || value.slice(10).startsWith(target.name + '@')),
    ),
  )
}

function scriptCommand(owner, spec, tree, packages, base, candidate) {
  const { kind } = spec
  if (owner === rootOwner) {
    const commands = {
      selector: ['node', '--test', 'tests/ci/select.test.mjs', 'tests/ci/workflows.test.mjs'],
      'windows-ci': ['node', '--test', 'tests/ci/windows-checkout.test.mjs'],
      'native-transfer': ['node', 'scripts/ci/native-transfer.mjs'],
      'compiler-boundary': ['node', '--test', 'tests/contract/compiler-boundaries.test.mjs'],
      'draw-boundary': ['node', '--test', 'tests/contract/draw-boundaries.test.mjs'],
      'domain-boundary': ['node', '--test', 'tests/contract/metamodel-boundaries.test.mjs'],
      'presentation-boundary': [
        'node',
        '--test',
        'tests/contract/presentation-boundaries.test.mjs',
      ],
      'repository-boundary': ['node', '--test', 'tests/contract/repository-boundaries.test.mjs'],
      'runtime-boundary': ['node', '--test', 'tests/contract/runtime-boundaries.test.mjs'],
      'workbench-boundary': ['node', '--test', 'tests/contract/workbench-boundaries.test.mjs'],
      'ui-traceability': ['node', 'scripts/ui/traceability.mjs'],
      'ka-traceability': ['node', 'scripts/check-ka-traceability.mjs'],
      docs: ['node', 'scripts/ci/select.mjs', 'documents', base, candidate],
      lockfile: ['node', 'scripts/ci/select.mjs', 'inventory', base, candidate],
      toolchain: ['node', 'scripts/ci/select.mjs', 'check-toolchain', candidate],
      'workspace-controls': ['node', 'scripts/ci/select.mjs', 'inventory', base, candidate],
    }
    if (!Object.hasOwn(commands, kind)) throw new Error('Disallowed repository check: ' + kind)
    return commands[kind]
  }
  const pkg = packages.get(owner)
  if (!pkg) throw new Error('Check owner is absent in candidate: ' + owner)
  const pnpm = ['pnpm', '--fail-if-no-match', '--filter', pkg.name]
  if (['lint', 'typecheck', 'build', 'typecheck:consumer'].includes(kind)) {
    if (!Object.hasOwn(pkg.scripts ?? {}, kind))
      throw new Error('Missing package command: ' + owner + ' ' + kind)
    return [...pnpm, 'run', kind]
  }
  const commands = {
    vitest: [...pnpm, 'exec', 'vitest', 'run'],
    playwright: [...pnpm, 'exec', 'playwright', 'test'],
    node: ['node', '--test'],
  }
  if (!Object.hasOwn(commands, kind)) throw new Error('Disallowed check command: ' + kind)
  if (!Array.isArray(spec.files) || !spec.files.length)
    throw new Error('Explicit test files are required')
  const files = [...new Set(spec.files)].sort().map((file) => {
    if (
      typeof file !== 'string' ||
      !/^[a-zA-Z0-9_][a-zA-Z0-9_./-]*\.(?:test|spec)\.[cm]?[jt]sx?$/.test(file) ||
      posix.normalize(file) !== file ||
      !regular(tree.files.get(owner + '/' + file))
    ) {
      throw new Error('Invalid or missing test file: ' + owner + '/' + file)
    }
    // Playwright treats positional arguments as regular expressions.
    if (kind === 'playwright') return file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'
    return kind === 'node' ? owner + '/' + file : file
  })
  return [...commands[kind], ...files]
}

function fileCheck(file) {
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(file) && /^tests\//.test(file)) {
    const kind = /^(tests\/(e2e|spike)\/)/.test(file) ? 'playwright' : 'vitest'
    return { kind, files: [file] }
  }
  if (/\.(test|spec)\.mjs$/.test(file) && !file.startsWith('tests/')) {
    return { kind: 'node', files: [file] }
  }
  return undefined
}

function docsPath(file) {
  return (
    file === 'AGENTS.md' ||
    file.startsWith('docs/') ||
    file.startsWith('openspec/') ||
    /^[^/]+\.md$/i.test(file)
  )
}

export function makePlan(root, input, config = policy) {
  const edge = gitChanges(root, input)
  if (edge.reason) return { version: 1, disposition: 'ignored', reasons: [edge.reason], checks: [] }
  const oldTree = readTree(root, edge.base)
  const tree = readTree(root, edge.candidate)
  const oldPackages = workspace(oldTree)
  const packages = workspace(tree)
  const checks = new Map()
  const reasons = new Set()
  const signals = new Set()
  let lockChanged = false

  const add = (owner, spec, contract, reason) => {
    const { kind } = spec
    const builds = spec.builds ?? (kind === 'playwright' && owner === 'apps/desktop' ? [owner] : [])
    if (spec.argv !== undefined) throw new Error('Arbitrary check commands are disallowed')
    if (
      !Array.isArray(builds) ||
      builds.some(
        (packagePath) =>
          owner === rootOwner ||
          !packages.has(packagePath) ||
          !Object.hasOwn(packages.get(packagePath).scripts ?? {}, 'build') ||
          (packagePath !== owner &&
            !workspaceDependency(packages.get(owner), packages.get(packagePath))),
      )
    ) {
      throw new Error('Unproven supplier build: ' + owner)
    }
    const argv = scriptCommand(owner, spec, tree, packages, edge.base, edge.candidate)
    const platform = spec.platform ?? (kind === 'playwright' ? 'windows' : 'linux')
    if (!['linux', 'windows'].includes(platform)) throw new Error('Invalid check platform')
    const action = JSON.stringify([owner, platform, argv, [...new Set(builds)].sort()])
    const id = createHash('sha256').update(action).digest('hex')
    const entry = checks.get(id) ?? {
      id,
      owner,
      platform,
      kind,
      argv,
      builds: [...new Set(builds)].sort(),
      contracts: new Set(),
      reasons: new Set(),
    }
    entry.contracts.add(contract)
    entry.reasons.add(reason)
    checks.set(id, entry)
  }

  const rootCheck = (kind, reason) => {
    const platforms = kind === 'toolchain' ? ['linux', 'windows'] : ['linux']
    for (const platform of platforms) add(rootOwner, { kind, platform }, kind, reason)
  }

  const forOwner = (owner, specs, contract, reason) => {
    if (!Array.isArray(specs) || !specs.length)
      throw new Error('No approved checks for ' + owner + ' ' + contract)
    if (owner !== rootOwner && !packages.has(owner)) {
      if (!oldPackages.has(owner)) throw new Error('Unknown package owner: ' + owner)
      rootCheck('workspace-controls', 'removed package ' + owner)
      reasons.add('Removed package has no candidate suite: ' + owner)
      return
    }
    for (const spec of specs) add(owner, spec, contract, reason)
  }

  const consumers = (source, contract, reason) => {
    const rules = config.consumers.filter(
      (rule) => rule.from === source && rule.contract === contract,
    )
    const before = oldPackages.get(source)
    const after = packages.get(source)
    for (const owner of [...new Set([...oldPackages.keys(), ...packages.keys()])]) {
      if (owner === source || !packages.has(owner)) continue
      const linkedBefore =
        before && oldPackages.has(owner) && workspaceDependency(oldPackages.get(owner), before)
      const linkedAfter = after && workspaceDependency(packages.get(owner), after)
      if (!linkedBefore && !linkedAfter) continue
      const rule = rules.find((entry) => entry.to === owner)
      if (!rule) throw new Error('Unmapped consumer ' + owner + ' for ' + source + ' ' + contract)
      // A removed supplier cannot be built. Keep the candidate consumer check.
      const applicable = linkedAfter
        ? rule.checks
        : rule.checks.map((spec) => ({
            ...spec,
            builds: (spec.builds ?? []).filter((packagePath) => packagePath !== source),
          }))
      forOwner(owner, applicable, contract, reason)
    }
    if (!after && !before) throw new Error('Missing contract owner: ' + source)
  }

  const rootDependency = (name, reason) => {
    const rules = config.shared.filter((rule) => rule.rootDependency === name)
    if (!rules.length) throw new Error('Unmapped root dependency: ' + name)
    for (const rule of rules)
      for (const owner of packagesFor(rule, packages)) {
        forOwner(owner, rule.checks, rule.contract, reason)
      }
  }

  const lockOwner = (owner) => {
    const rule = config.packages[owner]?.dependency
    if (!rule) throw new Error('Unmapped dependency contract: ' + owner)
    forOwner(owner, rule.checks, rule.contract, 'resolved dependency impact for ' + owner)
    if (rule.public) consumers(owner, rule.contract, 'public dependency contract of ' + owner)
  }

  function consider(file, snapshot, sourceOnly) {
    if (file.length >= 240 && !sourceOnly) signals.add('windows-checkout')
    if (file === lockfile) {
      lockChanged = true
      return
    }
    const shared = config.shared.filter((rule) => match(file, rule.paths ?? []))
    if (docsPath(file)) {
      rootCheck('docs', file)
      if (!shared.length) {
        reasons.add('Documentation, specification or historical evidence: ' + file)
        return
      }
    }
    if (file === manifest) {
      const left = JSON.parse(oldTree.read(manifest))
      const right = JSON.parse(tree.read(manifest))
      const differences = [...new Set([...Object.keys(left), ...Object.keys(right)])].filter(
        (key) => !isDeepStrictEqual(left[key], right[key]),
      )
      for (const key of differences) {
        if (key === 'packageManager' || key === 'engines')
          rootCheck('toolchain', 'root manifest ' + key)
        else if (key === 'devDependencies') {
          const deps = [
            ...new Set([...Object.keys(left[key] ?? {}), ...Object.keys(right[key] ?? {})]),
          ]
          for (const name of deps.filter((name) => left[key]?.[name] !== right[key]?.[name])) {
            rootDependency(name, 'root dependency ' + name)
          }
        } else throw new Error('Unmapped root manifest contract: ' + key)
      }
      if (!differences.length) rootCheck('lockfile', 'format-only root manifest')
      return
    }
    if (file === workspaceFile) {
      const [oldConfig] = readYaml(oldTree.read(workspaceFile))
      const [newConfig] = readYaml(tree.read(workspaceFile))
      const keys = new Set([...Object.keys(oldConfig), ...Object.keys(newConfig)])
      for (const key of keys) {
        if (
          !['packages', 'allowBuilds', 'minimumReleaseAgeExclude', 'packageExtensions'].includes(
            key,
          ) &&
          !isDeepStrictEqual(oldConfig[key], newConfig[key])
        ) {
          throw new Error('Unmapped workspace setting: ' + key)
        }
      }
      if (
        !isDeepStrictEqual(oldConfig.packageExtensions, newConfig.packageExtensions) &&
        oldTree.files.get(lockfile)?.blob === tree.files.get(lockfile)?.blob
      ) {
        throw new Error('Package extension changes require corresponding lockfile evidence')
      }
      rootCheck('toolchain', 'workspace configuration')
      rootCheck('workspace-controls', 'workspace membership and configuration')
      return
    }
    const owner = [...snapshot.keys()].find((key) => file.startsWith(key + '/'))
    if (owner) {
      const relative = file.slice(owner.length + 1)
      if (docsPath(relative)) {
        rootCheck('docs', file)
        reasons.add('Package documentation: ' + file)
        return
      }
      const rule = config.packages[owner]
      if (!rule) throw new Error('Unmapped workspace package: ' + owner)
      const matched = rule.rules.flatMap((entry) =>
        entry.paths
          .filter((path) => match(relative, [path]))
          .map((path) => ({ entry, length: path.length })),
      )
      const specificity = Math.max(...matched.map(({ length }) => length))
      const affected = [
        ...new Set(
          matched.filter(({ length }) => length === specificity).map(({ entry }) => entry),
        ),
      ]
      const localTest = fileCheck(relative)
      if (localTest && regular(tree.files.get(file))) {
        forOwner(owner, [localTest], 'changed test', file)
        return
      }
      if (relative === 'package.json' && oldTree.files.has(file) && tree.files.has(file)) {
        const previous = oldPackages.get(owner)
        const current = packages.get(owner)
        if (
          previous &&
          current &&
          ['name', 'exports', 'main', 'types', 'files'].some(
            (key) => !isDeepStrictEqual(previous[key], current[key]),
          )
        ) {
          consumers(owner, 'public entry point', 'public manifest contract changed by ' + file)
        }
      }
      if (!affected.length) {
        throw new Error('Unmapped package path: ' + file)
      }
      for (const entry of affected) {
        forOwner(owner, entry.checks, entry.contract, file)
        if (
          entry.public ||
          config.consumers.some((item) => item.from === owner && item.contract === entry.contract)
        ) {
          consumers(owner, entry.contract, 'public contract changed by ' + file)
        }
      }
      return
    }
    if (!shared.length) throw new Error('Unmapped path: ' + file)
    for (const rule of shared) {
      for (const owner of packagesFor(rule, packages)) {
        forOwner(owner, rule.checks, rule.contract, file)
      }
    }
  }

  for (const { status, path, oldPath } of edge.changes) {
    if (status !== 'D' && !regular(tree.files.get(path))) {
      throw new Error('Unsupported tracked path in candidate: ' + path)
    }
    if (oldPath || status === 'D') consider(oldPath ?? path, oldPackages, true)
    if (status !== 'D') consider(path, packages, false)
  }
  if (lockChanged) {
    const impact = compareLocks(oldTree.read(lockfile), tree.read(lockfile), oldPackages, packages)
    if (impact.setupChanged) rootCheck('toolchain', 'pnpm setup lockfile dependencies')
    if (impact.appGlobals) {
      if (!impact.owners.length && !impact.rootChanged)
        throw new Error('Unresolved application lockfile setting change')
      rootCheck('toolchain', 'install semantics changed in application lockfile')
    }
    if (impact.rootChanged) {
      rootCheck('workspace-controls', 'root resolution changed')
      for (const name of impact.rootDependencies)
        rootDependency(name, 'resolved root dependency ' + name)
    }
    for (const owner of impact.owners) lockOwner(owner)
    if (
      !impact.setupChanged &&
      !impact.appGlobals &&
      !impact.rootChanged &&
      !impact.owners.length
    ) {
      rootCheck('lockfile', 'no importer reaches changed lockfile records, or formatting only')
      reasons.add('Unreachable or formatting-only lockfile change')
    }
  }
  if (!edge.changes.length) reasons.add('Identical Git trees')
  if (!checks.size && !reasons.size) throw new Error('Unexplained empty development check plan')

  return {
    version: 1,
    ...edge,
    disposition: checks.size ? 'check' : 'no-change',
    reasons: [...reasons].sort(),
    signals: [...signals].sort(),
    checks: [...checks.values()]
      .map(({ contracts, reasons, ...check }) => ({
        ...check,
        contracts: [...contracts].sort(),
        reasons: [...reasons].sort(),
      }))
      .sort((a, b) => a.owner.localeCompare(b.owner, 'en') || a.id.localeCompare(b.id, 'en')),
  }
}

export function checkResults(plan, outcomes) {
  if (plan?.version !== 1 || !Array.isArray(plan.checks) || !Array.isArray(outcomes)) {
    throw new Error('Invalid result evidence envelope')
  }
  if (!plan.checks.length) {
    const noChange =
      plan.disposition === 'no-change' &&
      /^[a-f0-9]{40}$/.test(plan.candidate) &&
      plan.reasons?.length === 1 &&
      plan.reasons[0] === 'Identical Git trees'
    const ignored =
      plan.disposition === 'ignored' &&
      plan.reasons?.length === 1 &&
      ['tag', 'deleted-branch'].includes(plan.reasons[0])
    if ((!noChange && !ignored) || outcomes.length)
      throw new Error('Unexpected empty plan or results')
    return true
  }
  if (plan.disposition !== 'check' || !/^[a-f0-9]{40}$/.test(plan.candidate)) {
    throw new Error('Invalid candidate check plan')
  }
  const expected = new Set(
    plan.checks.map(({ id }) => {
      if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id))
        throw new Error('Invalid expected check ID')
      return id
    }),
  )
  if (expected.size !== plan.checks.length) throw new Error('Duplicate expected check')
  for (const { id, candidate, status } of outcomes) {
    if (candidate !== plan.candidate) throw new Error('Outcome candidate mismatch')
    if (!expected.delete(id)) throw new Error('Unexpected or duplicate check outcome: ' + id)
    if (status !== 'success') throw new Error('Unsuccessful check status: ' + status + ' ' + id)
  }
  if (expected.size) throw new Error('Missing check outcomes: ' + [...expected].join(', '))
  return true
}

function run(argv) {
  const [action, ...args] = argv
  const root = process.cwd()
  if (action === 'plan' && args.length === 3) {
    const [event, sha, file] = args
    return makePlan(root, { event, sha, payload: JSON.parse(readFileSync(file, 'utf8')) })
  }
  if (action === 'verify-results' && args.length === 2) {
    const [plan, outcomes] = args.map((file) => JSON.parse(readFileSync(file, 'utf8')))
    return { success: checkResults(plan, outcomes) }
  }
  if (
    action === 'inventory' &&
    args.length === 2 &&
    args.every((sha) => /^[a-f0-9]{40}$/.test(sha))
  ) {
    return inspectWorkspace(root, ...args)
  }
  if (action === 'check-toolchain' && args.length === 1 && /^[a-f0-9]{40}$/.test(args[0])) {
    const [sha] = args
    if (git(root, ['rev-parse', 'HEAD']).trim() !== sha)
      throw new Error('Toolchain check candidate mismatch')
    const { packageManager, engines } = JSON.parse(readTree(root, sha).read(manifest))
    const pin = /^pnpm@(\d+\.\d+\.\d+)(?:\+sha[^ ]+)?$/.exec(packageManager)?.[1]
    const versionRange = /^>=(\d+)\.(\d+)\.(\d+) <(\d+)$/.exec(engines?.node)
    const actual = process.versions.node.split('.').map(Number)
    const supported =
      versionRange &&
      actual[0] < Number(versionRange[4]) &&
      (actual[0] > Number(versionRange[1]) ||
        (actual[0] === Number(versionRange[1]) &&
          (actual[1] > Number(versionRange[2]) ||
            (actual[1] === Number(versionRange[2]) && actual[2] >= Number(versionRange[3])))))
    if (!pin || !supported) throw new Error('Unsupported or unknown committed Node/pnpm pin')
    const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
    const pnpm = (args, stdio) => {
      // Windows .cmd launch uses a shell only for fixed, locally defined arguments.
      const result = spawnSync(command, args, {
        cwd: root,
        encoding: 'utf8',
        stdio,
        shell: process.platform === 'win32',
      })
      if (result.status !== 0)
        throw new Error('pnpm check failed: ' + args[0], { cause: result.error })
      return result.stdout?.trim()
    }
    const version = pnpm(['--version'], ['ignore', 'pipe', 'inherit'])
    if (version !== pin) throw new Error('pnpm does not match the candidate pin: ' + version)
    git(root, ['diff', '--exit-code', sha, '--', lockfile, manifest, workspaceFile])
    pnpm(['install', '--frozen-lockfile'], ['ignore', 'inherit', 'inherit'])
    git(root, ['diff', '--exit-code', sha, '--', lockfile, manifest, workspaceFile])
    return { candidate: sha, node: process.versions.node, pnpm: version, frozen: true }
  }
  if (
    action === 'documents' &&
    args.length === 2 &&
    args.every((sha) => /^[a-f0-9]{40}$/.test(sha))
  ) {
    const [base, candidate] = args
    const edge = gitChanges(root, {
      event: 'push',
      sha: candidate,
      payload: { ref: 'refs/heads/documents', before: base, after: candidate },
    })
    const snapshot = readTree(root, candidate)
    const validated = []
    for (const { path, status } of edge.changes) {
      if (status === 'D' || !docsPath(path)) continue
      if (!regular(snapshot.files.get(path)))
        throw new Error('Nonregular documentation or evidence: ' + path)
      if (/\.(md|ya?ml|json)$/i.test(path)) {
        const content = snapshot.read(path)
        if (content.includes('\0'))
          throw new Error('Unexpected binary documentation content: ' + path)
        if (/\.json$/i.test(path)) JSON.parse(content)
        if (/\.ya?ml$/i.test(path)) readYaml(content)
      }
      validated.push(path)
    }
    return { candidate, validated }
  }
  throw new Error(
    'Usage: select.mjs plan <event> <sha> <payload> | verify-results <plan> <results> | inventory|documents <base> <candidate> | check-toolchain <candidate>',
  )
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(JSON.stringify(run(process.argv.slice(2)), null, 2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

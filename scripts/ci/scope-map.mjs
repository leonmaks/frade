// Paths and tests are repository-relative within a package. A trailing slash denotes a directory.
const unit = (...files) => ({ kind: 'vitest', files })
const browser = (...files) => ({ kind: 'playwright', files })
const staticChecks = [{ kind: 'lint' }, { kind: 'typecheck' }]
const build = { kind: 'build' }
const typecheck = { kind: 'typecheck' }
const lint = { kind: 'lint' }
const rule = (paths, contract, checks, isPublic = false) => ({
  paths,
  contract,
  checks,
  public: isPublic,
})

function project(testFiles, options = {}) {
  const local = [...staticChecks, unit(...testFiles)]
  return {
    rules: [
      ...(options.rules ?? []),
      rule(options.source ?? ['src/'], 'implementation', local),
      rule(
        [
          'package.json',
          'tsconfig.json',
          'tsconfig.build.json',
          'vitest.config.ts',
          'vitest.benchmark.config.ts',
          '.gitattributes',
          '.gitignore',
        ],
        'package configuration',
        [...local, build],
      ),
    ],
    dependency: { contract: 'resolved dependencies', checks: [...local, build] },
  }
}

const drawDocument = unit(
  'tests/unit/document-loading.test.ts',
  'tests/unit/document-fidelity.test.ts',
)
const drawEditing = unit(
  'tests/unit/drawing-pages.test.ts',
  'tests/unit/diagram-editor-lifecycle.test.tsx',
)
const desktopPages = browser('tests/e2e/drawing-pages-parking.spec.ts')
const desktopBridge = unit('tests/unit/bridge.test.ts')
const desktopPresentation = unit(
  'tests/unit/presentation-bridge.test.ts',
  'tests/unit/presentation-staging-bridge.test.ts',
)
const hostPages = unit('tests/frade-pages-host.test.tsx', 'tests/diagram-content-pages.test.ts')
const runtimeService = unit('tests/service.test.ts')
const runtimePresentation = unit('tests/presentation.test.ts', 'tests/presentation-staging.test.ts')
const sourceRule = (paths, contract, ...tests) => rule(paths, contract, [...staticChecks, ...tests])
const publicRule = (paths, contract, ...tests) =>
  rule(paths, contract, [...staticChecks, ...tests], true)

const desktop = project(['tests/unit/workbench.test.ts', 'tests/unit/bridge.test.ts'], {
  source: ['src/main/', 'src/preload/', 'src/renderer/', 'src/utility/'],
  rules: [
    sourceRule(
      ['src/main/', 'src/utility/'],
      'Desktop repository persistence',
      browser('tests/e2e/workbench-multiroot.spec.ts'),
    ),
    sourceRule(['src/preload/'], 'Desktop IPC', desktopBridge, desktopPresentation),
    sourceRule(['src/renderer/'], 'Desktop Draw host', desktopPages),
    rule(
      ['electron.vite.config.ts', 'vite.utility.config.ts', 'playwright.config.ts'],
      'Desktop packaging and browser setup',
      [build, browser('tests/e2e/workbench-multiroot.spec.ts')],
    ),
    rule(['tests/e2e/', 'tools/'], 'Desktop test and packaging fixtures', [
      browser('tests/e2e/workbench-multiroot.spec.ts'),
    ]),
  ],
})
desktop.dependency.checks.push(browser('tests/e2e/workbench-multiroot.spec.ts'))

const draw = project(
  ['tests/unit/document-loading.test.ts', 'tests/unit/diagram-editor-lifecycle.test.tsx'],
  {
    source: ['src/'],
    rules: [
      publicRule(['src/document/', 'src/index.ts'], 'Draw document exports', drawDocument),
      publicRule(
        ['src/editor/', 'src/style.css', 'src/style.d.css.ts'],
        'Draw editor exports',
        drawEditing,
      ),
      sourceRule(
        [
          'src/connections/',
          'src/routing/',
          'src/geometry/',
          'src/visual/',
          'src/segment-editing/',
        ],
        'Draw graph behavior',
        unit(
          'tests/unit/connection-tool.test.ts',
          'tests/unit/manhattan-route.test.ts',
          'tests/unit/segment-drag-controller.test.ts',
        ),
        browser('tests/spike/production-visual.spec.ts'),
      ),
      rule(['vite.config.ts', 'index.html', 'tests/consumer/'], 'Draw build and consumer setup', [
        build,
        { kind: 'typecheck:consumer' },
      ]),
      rule(
        [
          'playwright.config.ts',
          'tests/spike/',
          'pages-visual.html',
          'editor-visual.html',
          'spike.html',
          'visual.html',
          'reference-capture.mjs',
        ],
        'Draw browser fixtures',
        [browser('tests/spike/production-visual.spec.ts')],
      ),
    ],
  },
)
draw.dependency.checks.push(
  { kind: 'typecheck:consumer' },
  browser('tests/spike/production-visual.spec.ts'),
)

const packages = {
  'apps/desktop': desktop,
  'packages/adapter-sberea-yaml': project(['tests/contracts.test.ts', 'tests/preserve.test.ts']),
  'packages/adapter-yaml': project([
    'tests/adapter.yaml.integration.test.ts',
    'tests/adapter.yaml.safety.test.ts',
  ]),
  'packages/draw': draw,
  'packages/local-index': project(['tests/index.integration.test.ts']),
  'packages/metamodel-compiler': project([
    'tests/unit/compiler.test.ts',
    'tests/properties/compiler.test.ts',
  ]),
  'packages/metamodel-config': project(['tests/import.test.ts']),
  'packages/metamodel-domain': project(
    ['tests/unit/domain.test.ts', 'tests/property/invariants.test.ts'],
    {
      rules: [rule(['tests/consumer/'], 'Metamodel consumer compiler setup', [typecheck])],
    },
  ),
  'packages/repository-api': project(['tests/api.test.ts', 'tests/http.integration.test.ts']),
  'packages/repository-application': project([
    'tests/adapter-boundary.test.ts',
    'tests/advanced-contracts.test.ts',
  ]),
  'packages/repository-bridge': project([
    'tests/bridge.test.ts',
    'tests/diagram.integration.test.ts',
  ]),
  'packages/repository-domain': project([
    'tests/domain.identity.test.ts',
    'tests/integration-flows.test.ts',
  ]),
  'packages/repository-ports': project(['tests/contracts.test.ts', 'tests/extensions.test.ts']),
  'packages/runtime-contracts': project(['tests/contracts.test.ts', 'tests/presentation.test.ts'], {
    source: [],
    rules: [
      publicRule(['src/index.ts'], 'runtime IPC protocol', unit('tests/contracts.test.ts')),
      publicRule(['src/presentation.ts'], 'runtime presentation protocol', runtimePresentation),
    ],
  }),
  'packages/runtime-electron': project(['tests/supervisor.test.ts']),
  'packages/runtime-node': project(['tests/service.test.ts', 'tests/diagram-files.test.ts']),
  'packages/ui-inspector': project(['tests/inspector.test.tsx']),
  'packages/ui-navigator': project(['tests/projection.test.ts']),
  'packages/ui-workspace': project(['tests/state.test.ts', 'tests/frade-pages-host.test.tsx'], {
    rules: [
      sourceRule(
        ['src/FradeDiagramView.tsx', 'src/DiagramView.tsx'],
        'Draw host integration',
        hostPages,
      ),
      sourceRule(
        ['src/FlowManager.tsx', 'src/Workbench.tsx'],
        'Workbench state and repository',
        unit('tests/FlowManager.test.tsx'),
      ),
      sourceRule(
        ['src/design/', 'tokens/'],
        'shared UI tokens and components',
        unit('tests/ui-contract/service.test.ts', 'tests/ui-contract/resolver.test.ts'),
      ),
    ],
  }),
  'packages/versioning-git': project(['tests/git.integration.test.ts']),
}

for (const [owner, config] of Object.entries(packages)) {
  const fallback = config.dependency.checks.filter(({ kind }) => kind === 'vitest')
  config.rules.push(rule(['tests/'], 'test and fixture files', fallback))
  if (owner.startsWith('packages/'))
    config.rules.push(rule(['src/index.ts'], 'public entry point', fallback))
}

const runtimeConsumers = ['apps/desktop', 'packages/runtime-electron', 'packages/runtime-node']
const consumers = runtimeConsumers.flatMap((to) => {
  const available = {
    'apps/desktop': [desktopBridge, desktopPresentation],
    'packages/runtime-electron': [
      unit('tests/supervisor.test.ts'),
      unit('tests/supervisor.test.ts'),
    ],
    'packages/runtime-node': [runtimeService, runtimeService],
  }[to]
  return ['runtime IPC protocol', 'runtime presentation protocol'].map((contract, index) => ({
    from: 'packages/runtime-contracts',
    to,
    contract,
    checks: [available[index]],
  }))
})

const drawConsumers = {
  'apps/desktop': desktopPages,
  'packages/repository-bridge': unit('tests/diagram.integration.test.ts'),
  'packages/runtime-node': unit('tests/diagram-files.test.ts'),
  'packages/ui-workspace': hostPages,
}
for (const [to, check] of Object.entries(drawConsumers)) {
  for (const contract of ['Draw document exports', 'Draw editor exports']) {
    consumers.push({ from: 'packages/draw', to, contract, checks: [check] })
  }
}

// Explicit entry-point mapping. A newly linked consumer fails until it has a concrete case.
for (const [from, entries] of Object.entries({
  'packages/adapter-sberea-yaml': { 'packages/runtime-node': unit('tests/adapters.test.ts') },
  'packages/adapter-yaml': {
    'apps/desktop': browser('tests/e2e/workbench-multiroot.spec.ts'),
    'packages/runtime-node': unit('tests/adapters.test.ts'),
  },
  'packages/local-index': {
    'apps/desktop': unit('tests/unit/workbench.test.ts'),
    'packages/adapter-yaml': unit('tests/adapter.yaml.integration.test.ts'),
    'packages/runtime-node': unit('tests/repositories.test.ts'),
  },
  'packages/metamodel-compiler': {
    'packages/adapter-sberea-yaml': unit('tests/contracts.test.ts'),
    'packages/adapter-yaml': unit('tests/adapter.yaml.integration.test.ts'),
    'packages/metamodel-config': unit('tests/import.test.ts'),
    'packages/repository-application': unit('tests/adapter-boundary.test.ts'),
    'packages/repository-domain': unit('tests/domain.identity.test.ts'),
  },
  'packages/metamodel-config': {
    'packages/adapter-sberea-yaml': unit('tests/contracts.test.ts'),
    'packages/runtime-node': unit('tests/adapters.test.ts'),
  },
  'packages/metamodel-domain': {
    'packages/adapter-sberea-yaml': unit('tests/contracts.test.ts'),
    'packages/adapter-yaml': unit('tests/adapter.yaml.integration.test.ts'),
    'packages/local-index': unit('tests/index.integration.test.ts'),
    'packages/metamodel-compiler': unit('tests/unit/compiler.test.ts'),
    'packages/metamodel-config': unit('tests/import.test.ts'),
    'packages/repository-api': unit('tests/api.test.ts'),
    'packages/repository-application': unit('tests/adapter-boundary.test.ts'),
    'packages/repository-domain': unit('tests/domain.identity.test.ts'),
    'packages/runtime-node': unit('tests/repositories.test.ts'),
    'packages/ui-inspector': unit('tests/inspector.test.tsx'),
  },
  'packages/repository-api': {
    'apps/desktop': unit('tests/unit/workbench.test.ts'),
    'packages/runtime-node': runtimeService,
    'packages/ui-inspector': unit('tests/inspector.test.tsx'),
    'packages/ui-navigator': unit('tests/projection.test.ts'),
    'packages/ui-workspace': unit('tests/state.test.ts'),
  },
  'packages/repository-application': {
    'apps/desktop': unit('tests/unit/workbench.test.ts'),
    'packages/adapter-sberea-yaml': unit('tests/contracts.test.ts'),
    'packages/adapter-yaml': unit('tests/adapter.yaml.integration.test.ts'),
    'packages/repository-api': unit('tests/api.test.ts'),
    'packages/runtime-node': runtimeService,
  },
  'packages/repository-domain': {
    'apps/desktop': unit('tests/unit/workbench.test.ts'),
    'packages/adapter-sberea-yaml': unit('tests/contracts.test.ts'),
    'packages/adapter-yaml': unit('tests/adapter.yaml.integration.test.ts'),
    'packages/local-index': unit('tests/index.integration.test.ts'),
    'packages/repository-api': unit('tests/api.test.ts'),
    'packages/repository-application': unit('tests/adapter-boundary.test.ts'),
    'packages/repository-bridge': unit('tests/diagram.integration.test.ts'),
    'packages/repository-ports': unit('tests/contracts.test.ts'),
    'packages/runtime-node': unit('tests/repositories.test.ts'),
    'packages/ui-inspector': unit('tests/inspector.test.tsx'),
    'packages/ui-navigator': unit('tests/projection.test.ts'),
    'packages/ui-workspace': unit('tests/state.test.ts'),
    'packages/versioning-git': unit('tests/git.integration.test.ts'),
  },
  'packages/repository-ports': {
    'apps/desktop': unit('tests/unit/workbench.test.ts'),
    'packages/adapter-sberea-yaml': unit('tests/contracts.test.ts'),
    'packages/adapter-yaml': unit('tests/adapter.yaml.integration.test.ts'),
    'packages/local-index': unit('tests/index.integration.test.ts'),
    'packages/repository-api': unit('tests/api.test.ts'),
    'packages/repository-application': unit('tests/adapter-boundary.test.ts'),
    'packages/repository-bridge': unit('tests/bridge.test.ts'),
    'packages/runtime-node': unit('tests/repositories.test.ts'),
    'packages/versioning-git': unit('tests/git.integration.test.ts'),
  },
  'packages/runtime-electron': { 'apps/desktop': desktopBridge },
  'packages/runtime-node': { 'apps/desktop': browser('tests/e2e/workbench-multiroot.spec.ts') },
  'packages/ui-inspector': { 'packages/ui-workspace': unit('tests/elementAppearance.test.ts') },
  'packages/ui-navigator': { 'packages/ui-workspace': unit('tests/state.test.ts') },
  'packages/ui-workspace': { 'apps/desktop': desktopPages },
})) {
  for (const [to, check] of Object.entries(entries)) {
    consumers.push({ from, to, contract: 'public entry point', checks: [check] })
  }
}

const shared = [
  {
    paths: ['tools/drawio-transfer/', 'scripts/ci/native-transfer.mjs'],
    contract: 'Draw.io standalone consumer',
    packages: ['repository'],
    checks: [{ kind: 'native-transfer', platform: 'windows' }],
  },
  {
    paths: [
      'scripts/ka-fixtures.mjs',
      'scripts/ka-fixtures.d.mts',
      'scripts/ka-fixture-inputs.mjs',
    ],
    contract: 'KA fixture adapter integration',
    packages: ['packages/adapter-sberea-yaml'],
    checks: [
      unit(
        'tests/real-data.test.ts',
        'tests/write.test.ts',
        'tests/watch.test.ts',
        'tests/recovery.test.ts',
      ),
    ],
  },
  {
    paths: ['docs/ui/bdd/p01-theme-core.feature', 'docs/ui/decisions/p01-theme-traceability.json'],
    contract: 'UI workspace BDD traceability',
    packages: ['packages/ui-workspace'],
    checks: [unit('tests/ui-contract/p01.bdd.test.tsx')],
  },
  {
    paths: ['docs/ui/bdd/ui-contracts.feature', 'docs/ui/decisions/ui-contract-traceability.json'],
    contract: 'UI contract traceability',
    packages: ['repository'],
    checks: [{ kind: 'ui-traceability' }],
  },
  {
    paths: ['docs/ka-workbench/scenarios.json', 'scripts/check-ka-traceability.mjs'],
    contract: 'KA traceability',
    packages: ['repository'],
    checks: [{ kind: 'ka-traceability' }],
  },
  {
    paths: ['eslint.config.js'],
    contract: 'shared lint configuration',
    packages: '*',
    checks: [lint],
  },
  {
    paths: ['tsconfig.base.json'],
    contract: 'shared TypeScript configuration',
    packages: '*',
    checks: [typecheck],
  },
  {
    paths: ['scripts/ci/', 'tests/ci/', '.github/workflows/'],
    contract: 'CI selection',
    packages: ['repository'],
    checks: [{ kind: 'selector' }, { kind: 'windows-ci', platform: 'windows' }],
  },
  {
    paths: [
      '.agents/',
      '.gitignore',
      '.gitattributes',
      '.prettierignore',
      '.prettierrc.json',
      'turbo.json',
    ],
    contract: 'workspace controls',
    packages: ['repository'],
    checks: [{ kind: 'workspace-controls' }],
  },
  {
    paths: ['scripts/check-drawio-assets.mjs'],
    contract: 'Desktop Draw.io assets',
    packages: ['apps/desktop'],
    checks: [build],
  },
  ...[
    ['compiler', 'compiler-boundaries', []],
    ['draw', 'draw-boundaries', ['scripts/check-boundaries.mjs']],
    ['domain', 'metamodel-boundaries', []],
    ['presentation', 'presentation-boundaries', []],
    [
      'repository',
      'repository-boundaries',
      ['scripts/check-repository-boundaries.mjs', 'scripts/check-repository-boundaries.d.mts'],
    ],
    ['runtime', 'runtime-boundaries', ['scripts/check-runtime-boundaries.mjs']],
    ['workbench', 'workbench-boundaries', ['scripts/check-workbench-boundaries.mjs']],
  ].map(([kind, file, sources]) => ({
    paths: ['tests/contract/' + file + '.test.mjs', ...sources],
    contract: kind + ' boundary',
    packages: ['repository'],
    checks: [{ kind: kind + '-boundary' }],
  })),
  ...['eslint', '@eslint/js', 'eslint-plugin-react-hooks', 'globals', 'typescript-eslint'].map(
    (rootDependency) => ({
      rootDependency,
      contract: 'root lint toolchain',
      packages: '*',
      checks: [lint],
    }),
  ),
  ...['prettier', 'turbo'].map((rootDependency) => ({
    rootDependency,
    contract: 'root workspace toolchain',
    packages: ['repository'],
    checks: [{ kind: 'workspace-controls' }],
  })),
]

export const policy = { packages, consumers, shared }

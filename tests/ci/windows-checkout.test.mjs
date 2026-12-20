import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync, existsSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { tmpdir } from 'node:os'
import { test } from 'node:test'

const require = createRequire(new URL('../../packages/adapter-yaml/package.json', import.meta.url))
const { parse } = require('yaml')
const path = '.github/workflows/ci.yml'
const development = parse(readFileSync(path, 'utf8'))
const release = parse(readFileSync('.github/workflows/release-ci.yml', 'utf8'))
const [prepare, checkout, outcome, upload, ...remainder] = development.jobs.windows.steps
const candidate = '307ae004eb1e6293b60505ef82498f268cf2cd63'
const runnerTemp = '$' + '{{ runner.temp }}'

test('development and release preserve the Windows checkout boundary', () => {
  const [, releaseCheckout, releaseOutcome, releaseUpload] = release.jobs.windows.steps
  assert.deepEqual(releaseCheckout, checkout)
  assert.deepEqual(releaseOutcome, outcome)
  assert.equal(releaseUpload.if, 'always()')
  assert.equal(releaseUpload.with.path, upload.with.path)
  assert.equal(prepare.shell, 'pwsh')
  assert.equal(prepare['working-directory'], runnerTemp)
  assert.equal(checkout.uses, 'actions/checkout@v4')
  assert.equal(checkout.id, 'windows-checkout')
  assert.equal(checkout.env.GIT_CONFIG_GLOBAL, runnerTemp + '/frade-checkout.gitconfig')
  assert.equal(checkout['continue-on-error'], undefined)
  assert.equal(outcome.if, 'always()')
  assert.equal(outcome['working-directory'], runnerTemp)
  assert.equal(outcome.env.CHECKOUT_OUTCOME, '$' + '{{ steps.windows-checkout.outcome }}')
  assert.equal(upload.if, 'always()')
  assert.equal(upload.uses, 'actions/upload-artifact@v4')
  assert.equal(upload.with.path, runnerTemp + '/frade-windows-checkout')
  assert.equal(upload.with['if-no-files-found'], 'error')
  // An ordinary setup step still uses the default success() condition.
  assert.doesNotMatch(remainder[0].if ?? '', /always/)
  assert.ok(remainder.some(({ uses }) => /^pnpm\/action-setup@/.test(uses ?? '')))
})

test(
  'PowerShell records checkout failure without files and verifies a successful tree',
  { skip: process.platform !== 'win32' },
  () => {
    const parent = realpathSync(process.env.RUNNER_TEMP || tmpdir())
    const dir = realpathSync(mkdtempSync(join(parent, 'frade-c2-diag-')))
    assert.match(relative(parent, dir), /^frade-c2-diag-[a-zA-Z0-9]+$/)
    const workspace = join(dir, 'absent-workspace')
    const env = {
      ...process.env,
      RUNNER_TEMP: dir,
      GITHUB_WORKSPACE: workspace,
      GITHUB_SHA: candidate,
      RUNNER_OS: 'Windows',
      ImageOS: 'local-probe',
      ImageVersion: 'local-probe',
    }
    const fixtureGit = (args, cwd) =>
      execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args], {
        cwd,
        timeout: 10000,
        encoding: 'utf8',
      })
    const run = (step, extra = {}) => {
      const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', step.run], {
        cwd: dir,
        env: { ...env, ...extra },
        encoding: 'utf8',
        windowsHide: true,
        timeout: 10000,
      })
      assert.equal(result.status, 0, result.error ?? result.stderr)
    }
    try {
      run(prepare)
      assert.equal(existsSync(workspace), false)
      const evidence = join(dir, 'frade-windows-checkout')
      const data = (file) =>
        JSON.parse(readFileSync(join(evidence, file), 'utf8').replace(/^\uFEFF/, ''))
      const before = data('pre-checkout.json')
      assert.equal(before.candidate, candidate)
      assert.equal(before.workspaceLength, workspace.length)
      assert.match(before.gitVersion, /git version/)
      assert.match(readFileSync(join(evidence, 'effective-config.txt'), 'utf8'), /\btrue\s*$/)
      assert.equal(existsSync(join(dir, 'frade-checkout.gitconfig')), true)
      run(outcome, { CHECKOUT_OUTCOME: 'failure' })
      assert.equal(data('checkout-outcome.json').checkoutOutcome, 'failure')
      assert.equal(data('pre-checkout.json').candidate, candidate)
      assert.equal(existsSync(workspace), false)
      assert.equal(existsSync(join(evidence, 'checkout-tree.json')), false)
      fixtureGit(['init', '-q', workspace], dir)
      writeFileSync(join(workspace, 'readme.txt'), 'tracked fixture')
      fixtureGit(['add', '--', 'readme.txt'], workspace)
      fixtureGit(
        [
          '-c',
          'user.name=C2',
          '-c',
          'user.email=c2@example.test',
          '-c',
          'commit.gpgsign=false',
          'commit',
          '-qm',
          'checkout fixture',
        ],
        workspace,
      )
      const sha = fixtureGit(['rev-parse', 'HEAD'], workspace).trim()
      run(outcome, { CHECKOUT_OUTCOME: 'success', GITHUB_SHA: sha })
      assert.equal(data('checkout-tree.json').candidate, sha)
      assert.equal(data('checkout-tree.json').indexMatches, true)
      assert.equal(data('checkout-tree.json').trackedFilesMatch, true)
    } finally {
      assert.equal(dirname(realpathSync(dir)), parent)
      rmSync(dir, { recursive: true, maxRetries: 3 })
    }
  },
)

import { execFileSync } from 'node:child_process'

const zero = '0'.repeat(40)
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

export function git(root, args) {
  try {
    return utf8.decode(
      execFileSync(
        'git',
        [
          '--no-optional-locks',
          '--no-replace-objects',
          '-c',
          'core.fsmonitor=false',
          '-c',
          'core.longpaths=true',
          ...args,
        ],
        { cwd: root, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] },
      ),
    )
  } catch (error) {
    throw new Error('Git object or output unavailable for ' + JSON.stringify(args), {
      cause: error,
    })
  }
}

function commit(root, sha) {
  if (typeof sha !== 'string' || !/^[0-9a-f]{40}$/.test(sha) || sha === zero) {
    throw new Error('Expected an exact commit SHA')
  }
  if (git(root, ['cat-file', '-t', sha]).trim() !== 'commit') {
    throw new Error('Git object is not a commit: ' + sha)
  }
  return sha
}

function parents(root, sha) {
  const header = git(root, ['cat-file', 'commit', commit(root, sha)]).split('\n\n', 1)[0]
  return [...header.matchAll(/^parent ([0-9a-f]{40})$/gm)].map((match) => match[1])
}

function firstPush(root, payload) {
  const ids = Array.isArray(payload.commits) ? payload.commits.map((entry) => entry?.id) : []
  // Fail at the webhook limit, where the commit list could have been truncated.
  if (
    !payload.created ||
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length >= 2048 ||
    (Number.isInteger(payload.size) && payload.size !== ids.length) ||
    new Set(ids).size !== ids.length ||
    !ids.includes(payload.after)
  ) {
    throw new Error('Cannot establish a complete comparison base for first push')
  }
  const remaining = new Set(ids)
  let ancestor = payload.after
  while (remaining.delete(ancestor)) {
    const chain = parents(root, ancestor)
    if (chain.length !== 1) throw new Error('First push history has no unambiguous single parent')
    ancestor = chain[0]
  }
  if (remaining.size) throw new Error('First push payload does not describe one complete chain')
  return commit(root, ancestor)
}

function changedPaths(root, base, candidate) {
  const fields = git(root, [
    'diff-tree',
    '--no-commit-id',
    '-r',
    '-z',
    '--name-status',
    '--find-renames',
    '--no-ext-diff',
    base,
    candidate,
    '--',
  ]).split('\0')
  fields.pop()
  const changes = []
  for (let index = 0; index < fields.length;) {
    const code = fields[index++]
    if (/^R[0-9]+$/.test(code)) {
      changes.push({ status: 'R', oldPath: fields[index++], path: fields[index++] })
    } else {
      if (!/^[ADMT]$/.test(code)) throw new Error('Unrecognized Git change status: ' + code)
      changes.push({ status: code, path: fields[index++] })
    }
    const change = changes.at(-1)
    if (!change.path || (change.status === 'R' && !change.oldPath)) {
      throw new Error('Malformed Git path record')
    }
  }
  return changes
}

export function gitChanges(root, { event, sha, payload }) {
  let base
  let candidate
  if (event === 'push') {
    if (typeof payload?.ref !== 'string') throw new Error('Missing push ref')
    if (payload.ref.startsWith('refs/tags/')) return { reason: 'tag' }
    if (!payload.ref.startsWith('refs/heads/') || payload.ref === 'refs/heads/') {
      throw new Error('Unrecognized branch push ref')
    }
    if (payload.deleted === true && payload.after === zero) return { reason: 'deleted-branch' }
    if (payload.deleted || sha !== payload.after) throw new Error('Push candidate mismatch')
    candidate = commit(root, sha)
    base = payload.before === zero ? firstPush(root, payload) : commit(root, payload.before)
  } else if (event === 'pull_request') {
    const pr = payload?.pull_request
    if (!pr || sha !== pr.merge_commit_sha) throw new Error('PR merge candidate mismatch')
    base = commit(root, pr.base?.sha)
    const head = commit(root, pr.head?.sha)
    candidate = commit(root, sha)
    const pair = parents(root, candidate)
    if (pair.length !== 2 || pair[0] !== base || pair[1] !== head) {
      throw new Error('PR synthetic merge parent mismatch')
    }
  } else {
    throw new Error('Unsupported development event: ' + event)
  }
  return { base, candidate, changes: changedPaths(root, base, candidate) }
}

export function readTree(root, sha) {
  const files = new Map()
  for (const entry of git(root, ['ls-tree', '-r', '-z', sha]).split('\0').filter(Boolean)) {
    const match = /^(100644|100755|120000|160000) (?:blob|commit) ([a-f0-9]{40})\t([\s\S]+)$/.exec(
      entry,
    )
    if (!match) throw new Error('Malformed Git tree entry at ' + sha)
    files.set(match[3], { mode: match[1], blob: match[2] })
  }
  const read = (file) => {
    const entry = files.get(file)
    if (!entry || !['100644', '100755'].includes(entry.mode)) {
      throw new Error('Expected a regular tracked file: ' + file)
    }
    return git(root, ['cat-file', 'blob', entry.blob])
  }
  return { files, read }
}

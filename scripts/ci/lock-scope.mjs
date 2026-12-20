import { createRequire } from 'node:module'
import { isDeepStrictEqual } from 'node:util'
import { posix } from 'node:path'

const require = createRequire(new URL('../../packages/adapter-yaml/package.json', import.meta.url))

function mapping(value, context) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Expected mapping for ' + context)
  }
  return value
}

export function readYaml(text) {
  const { parseAllDocuments } = require('yaml')
  return parseAllDocuments(text, { uniqueKeys: true, stringKeys: true }).map((document) => {
    if (document.errors.length || document.warnings.length) {
      throw new Error('Unsupported YAML: ' + [...document.errors, ...document.warnings].join('; '))
    }
    return mapping(document.toJS({ maxAliasCount: 0 }), 'YAML document')
  })
}

const appKeys = new Set([
  'lockfileVersion',
  'settings',
  'importers',
  'packages',
  'snapshots',
  'overrides',
  'patchedDependencies',
  'packageExtensionsChecksum',
  'catalogs',
  'pnpmfileChecksum',
])
const dependencyKeys = new Set([
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'configDependencies',
  'packageManagerDependencies',
  'dependenciesMeta',
  'publishDirectory',
])
const snapshotFields = ['dependencies', 'optionalDependencies']

function lockDocuments(text, workspace) {
  const docs = readYaml(text)
  if (docs.length !== 2 || docs.some((doc) => doc.lockfileVersion !== '9.0')) {
    throw new Error('Unsupported pnpm v9 lockfile documents')
  }
  const [setup, app] = docs
  if (
    Object.keys(setup.importers ?? {}).join('') !== '.' ||
    !Object.hasOwn(setup.importers['.'], 'packageManagerDependencies') ||
    Object.values(app.importers ?? {}).some((entry) =>
      Object.hasOwn(entry, 'packageManagerDependencies'),
    )
  ) {
    throw new Error('Unsupported pnpm lockfile document roles')
  }
  for (const doc of docs) {
    for (const key of Object.keys(doc)) {
      if (!appKeys.has(key)) throw new Error('Unsupported lockfile field: ' + key)
    }
    for (const key of ['importers', 'packages', 'snapshots']) mapping(doc[key], key)
  }
  if (
    Object.keys(app.importers).length !== workspace.size + 1 ||
    ['.', ...workspace.keys()].some((owner) => !Object.hasOwn(app.importers, owner))
  ) {
    throw new Error('Lockfile importers do not match workspace package ownership')
  }
  return { setup, app }
}

function snapshotResolver(doc, importer, ref, name, visit, links) {
  if (typeof ref !== 'string' || !ref) throw new Error('Missing dependency resolution: ' + name)
  if (ref.startsWith('link:') && importer !== undefined) {
    const relative = ref.slice(5)
    const target = posix.normalize(posix.join(importer, relative))
    if (
      !relative ||
      posix.isAbsolute(relative) ||
      !Object.hasOwn(doc.importers, target) ||
      target === '.'
    ) {
      throw new Error('Unsupported workspace link resolution: ' + importer + ' ' + ref)
    }
    links.add(target)
    return
  }
  const keys = [...new Set([name + '@' + ref, ref.replace(/^npm:/, '')])].filter((key) =>
    Object.hasOwn(doc.snapshots, key),
  )
  if (keys.length !== 1)
    throw new Error('Missing or ambiguous snapshot resolution: ' + name + ' ' + ref)
  visit(keys[0])
}

function reach(doc, owner, rootDependency) {
  const importers = new Map(),
    snapshots = new Map(),
    packages = new Map()
  const visitSnapshot = (key) => {
    if (snapshots.has(key)) return
    const snapshot = mapping(doc.snapshots[key], key)
    snapshots.set(key, snapshot)
    // Keep the full snapshot key. Its package record uses the unqualified peer base.
    const pkg = key.split('(', 1)[0]
    if (!Object.hasOwn(doc.packages, pkg)) throw new Error('Missing packages resolution: ' + key)
    packages.set(pkg, mapping(doc.packages[pkg], pkg))
    for (const field of snapshotFields) {
      for (const [name, ref] of Object.entries(mapping(snapshot[field] ?? {}, field))) {
        snapshotResolver(doc, undefined, ref, name, visitSnapshot)
      }
    }
  }
  const visitImporter = (key, isOwner) => {
    if (importers.has(key)) return
    const importer = mapping(doc.importers[key], key)
    const projection = Object.fromEntries(
      Object.entries(importer)
        .filter(([field]) => field !== 'devDependencies' || isOwner)
        .map(([field, entries]) => [
          field,
          isOwner && rootDependency !== undefined
            ? Object.fromEntries(
                Object.entries(mapping(entries, field)).filter(([name]) => name === rootDependency),
              )
            : entries,
        ]),
    )
    importers.set(key, projection)
    const links = new Set()
    for (const field of Object.keys(importer)) {
      if (!dependencyKeys.has(field)) throw new Error('Unsupported importer field: ' + field)
    }
    for (const [field, entries] of Object.entries(projection)) {
      if (field === 'dependenciesMeta' || field === 'publishDirectory') continue
      for (const [name, entry] of Object.entries(mapping(entries, field))) {
        snapshotResolver(doc, key, mapping(entry, name).version, name, visitSnapshot, links)
      }
    }
    for (const link of links) visitImporter(link, false)
  }
  visitImporter(owner, true)
  return { importers, snapshots, packages }
}

const globals = (doc) =>
  Object.fromEntries(
    Object.entries(doc).filter(
      ([field]) => !['importers', 'snapshots', 'packages'].includes(field),
    ),
  )

export function compareLocks(base, head, before, after) {
  const left = lockDocuments(base, before)
  const right = lockDocuments(head, after)
  const workspace = new Set([...before.keys(), ...after.keys()])
  const signatures = (app, packages) =>
    new Map(['.', ...packages.keys()].map((owner) => [owner, reach(app, owner)]))
  const a = signatures(left.app, before)
  const b = signatures(right.app, after)
  const setupChanged =
    !isDeepStrictEqual(globals(left.setup), globals(right.setup)) ||
    !isDeepStrictEqual(reach(left.setup, '.'), reach(right.setup, '.'))
  const appGlobals = !isDeepStrictEqual(globals(left.app), globals(right.app))
  const rootChanged = !isDeepStrictEqual(a.get('.'), b.get('.'))
  const rootNames = (doc) =>
    Object.entries(doc.importers['.'])
      .filter(([field]) =>
        ['dependencies', 'devDependencies', 'optionalDependencies'].includes(field),
      )
      .flatMap(([, entries]) => Object.keys(entries))
  const rootDependencies = rootChanged
    ? [...new Set([...rootNames(left.app), ...rootNames(right.app)])]
        .sort()
        .filter(
          (name) => !isDeepStrictEqual(reach(left.app, '.', name), reach(right.app, '.', name)),
        )
    : []
  return {
    setupChanged,
    appGlobals,
    rootChanged,
    rootDependencies,
    owners: [...workspace].filter((owner) => !isDeepStrictEqual(a.get(owner), b.get(owner))).sort(),
  }
}

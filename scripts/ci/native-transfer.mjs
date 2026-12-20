import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { extname, isAbsolute, relative, resolve } from 'node:path'

const root = process.cwd()
const draw = await realpath(resolve(root, 'packages/draw'))
const target = await mkdtemp(resolve(draw, 'node_modules', 'frade-native-transfer-'))
const transfer = resolve(root, 'tools/drawio-transfer')
const vendor = resolve(root, 'apps/desktop/vendor/drawio')
const media = {
  '.html': 'text/html',
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'text/xml',
  '.json': 'application/json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}
const host = '<!doctype html><meta charset="utf-8"><div id="host"></div>'
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
    if (path === '/tests/host.html') {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(host)
      return
    }
    const [prefix, directory] = path.startsWith('/drawio/')
      ? ['/drawio/', vendor]
      : ['/examples/', resolve(transfer, 'examples')]
    if (!path.startsWith(prefix)) {
      res.writeHead(404).end()
      return
    }
    const file = resolve(directory, path.slice(prefix.length))
    const localPath = relative(directory, file)
    if (!localPath || localPath.startsWith('..') || isAbsolute(localPath)) {
      res.writeHead(404).end()
      return
    }
    const bytes = await readFile(file)
    res
      .writeHead(200, { 'Content-Type': media[extname(file)] ?? 'application/octet-stream' })
      .end(bytes)
  } catch {
    res.writeHead(404).end()
  }
})
try {
  if (!process.env.PLAYWRIGHT_JSON_OUTPUT_FILE)
    throw new Error('Missing native transfer report path')
  await new Promise((ok, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', ok)
  })
  await mkdir(resolve(target, 'tests'))
  await copyFile(
    resolve(transfer, 'tests/consumer.spec.mjs'),
    resolve(target, 'tests/consumer.spec.mjs'),
  )
  await writeFile(
    resolve(target, 'playwright.config.mjs'),
    'export default ' +
      JSON.stringify({
        testDir: './tests',
        workers: 1,
        retries: 0,
        outputDir: resolve(root, 'packages/draw/test-results/native-transfer'),
        use: {
          browserName: 'chromium',
          baseURL: 'http://127.0.0.1:' + server.address().port,
          trace: 'retain-on-failure',
        },
      }) +
      '\n',
  )
  const result = await new Promise((ok, reject) => {
    const child = spawn(
      process.execPath,
      [
        resolve(draw, 'node_modules/@playwright/test/cli.js'),
        'test',
        '--config',
        resolve(target, 'playwright.config.mjs'),
        '--forbid-only',
        '--reporter=json',
      ],
      { cwd: target, stdio: 'inherit' },
    )
    child.once('error', reject)
    child.once('exit', ok)
  })
  if (result !== 0) throw new Error('Native transfer consumer did not pass')
} finally {
  server.close()
  await cleanFixture(target, resolve(draw, 'node_modules'))
}

async function cleanFixture(target, base) {
  const directory = await realpath(target)
  const parent = await realpath(base)
  if (!/^frade-native-transfer-[a-zA-Z0-9]+$/.test(relative(parent, directory))) {
    throw new Error('Invalid temporary fixture directory')
  }
  await rm(directory, { recursive: true, maxRetries: 3 })
}

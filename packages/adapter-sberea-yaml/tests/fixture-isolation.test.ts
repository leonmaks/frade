import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { createKaFixture } from '../../../scripts/ka-fixtures.mjs'

it('creates independent KA fixtures even when legacy source paths are unavailable', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'frade-ka-isolation-'))
  vi.stubEnv('FRADE_KA_DATA_ROOT', join(directory, 'missing-data'))
  vi.stubEnv('FRADE_KA_META_ROOT', join(directory, 'missing-metadata'))
  try {
    const first = await createKaFixture({ destination: join(directory, 'first') })
    const second = await createKaFixture({ destination: join(directory, 'second') })
    expect(first.manifest.objects).toBe(138)
    expect(Object.keys(first.manifest.counts)).toHaveLength(19)
    expect(second.manifest).toEqual(first.manifest)
    for (const { path } of first.manifest.files) {
      expect(await readFile(join(first.destination, path))).toEqual(
        await readFile(join(second.destination, path)),
      )
    }
  } finally {
    vi.unstubAllEnvs()
    await rm(directory, { recursive: true, force: true })
  }
})

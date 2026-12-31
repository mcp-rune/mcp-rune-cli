/**
 * Contract: the integration specs install the framework through one helper,
 * which installs a tarball when `MCP_RUNE_TARBALL` names one.
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { installArgs } from './helpers/install-framework.js'

describe('installArgs', () => {
  let dir: string

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'rune-tarball-'))
    writeFileSync(join(dir, 'framework.tgz'), '')
  })

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('the integration specs install the framework from MCP_RUNE_TARBALL when it is set', () => {
    const tarball = join(dir, 'framework.tgz')

    expect(installArgs({ MCP_RUNE_TARBALL: tarball }, '/elsewhere')).toEqual([
      'install',
      '--no-audit',
      '--no-fund',
      '--ignore-scripts',
      tarball
    ])
    // a relative path is read against the directory the command runs in
    expect(installArgs({ MCP_RUNE_TARBALL: 'framework.tgz' }, dir).at(-1)).toBe(tarball)
    expect(installArgs({}, dir)).toEqual(['install', '--no-audit', '--no-fund', '--ignore-scripts'])
  })

  it('a MCP_RUNE_TARBALL that does not exist fails with its path', () => {
    const missing = join(dir, 'missing.tgz')

    expect(() => installArgs({ MCP_RUNE_TARBALL: missing }, dir)).toThrow(missing)
  })
})

/**
 * The smoke test an advanced project carries.
 *
 * Contract: `rune new --preset advanced` scaffolds a project whose own
 * `npm test` passes, whether or not it declares a model. With a model, its
 * smoke test asserts `find_model_app` and that app's view; with none, it asserts
 * an app tool the framework lists for a project without models.
 * Each project is scaffolded through the CLI and installed against the
 * published `@mcp-rune/mcp-rune`. Set `MCP_RUNE_TARBALL` to the path of a
 * packed framework (`npm pack`) to install that instead, which checks a
 * framework change here before it is released.
 */

import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { buildProgram } from '#src/index.js'

async function scaffold(parentDir: string, name: string, flags: string[]): Promise<string> {
  const originalCwd = process.cwd()
  process.chdir(parentDir)
  try {
    await buildProgram().parseAsync(
      [
        'new',
        name,
        '--preset',
        'advanced',
        '--yes',
        '--transport',
        'stdio',
        '--no-install',
        '--no-git',
        '--skip-mascot',
        ...flags
      ],
      { from: 'user' }
    )
  } finally {
    process.chdir(originalCwd)
  }
  return join(parentDir, name)
}

function install(projectDir: string): void {
  const args = ['install', '--no-audit', '--no-fund', '--ignore-scripts']
  const tarball = process.env.MCP_RUNE_TARBALL
  if (tarball) args.push(tarball)
  execFileSync('npm', args, { cwd: projectDir, stdio: 'pipe' })
}

let parentDir: string

beforeAll(() => {
  parentDir = mkdtempSync(join(tmpdir(), 'rune-smoke-'))
})

afterAll(() => {
  if (parentDir) rmSync(parentDir, { recursive: true, force: true })
}, 120_000)

describe('the smoke test of an advanced project', () => {
  it('the advanced scaffold with no models passes its smoke test', async () => {
    const projectDir = await scaffold(parentDir, 'no-models', [])
    install(projectDir)

    const result = spawnSync('npm', ['test', '--', '--testTimeout=60000'], { cwd: projectDir, encoding: 'utf8' })
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0)
  }, 600_000)

  it('the advanced scaffold with a model asserts the find app and its resource', async () => {
    const projectDir = await scaffold(parentDir, 'with-model', ['--models', 'Book'])

    const smoke = readFileSync(join(projectDir, 'test/smoke.test.ts'), 'utf8')
    expect(smoke).toContain("tool.name === 'find_model_app'")
    expect(smoke).toContain("toBe('ui://with-model/find-model-app')")
    expect(smoke).toContain('client.readResource')
  })
})

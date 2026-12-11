/**
 * The OAuth server a scaffolded advanced project starts. In OAuth mode
 * `HttpServer` refuses to construct without a way to obtain a token for the
 * backend, since the MCP authorization specification forbids passing on the
 * client's token: a generated project that names no backend fails at start.
 *
 * Contract: the generated server names its backend from `BACKEND_RESOURCE` or
 * `BACKEND_AUDIENCE` and starts; with neither set it refuses to start, naming
 * both variables. Each test renders, installs and starts the generated
 * project against the published `@mcp-rune/mcp-rune`.
 */

import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { resolveAnswers } from '#src/commands/new/presets.js'
import { renderTemplate } from '#src/render/copy-tree.js'

const TEMPLATE_URL = new URL('../../templates/advanced/', import.meta.url)
const BACKEND_VARIABLES = ['BACKEND_RESOURCE', 'BACKEND_AUDIENCE', 'BACKEND_SCOPE']

type StartOutcome = { started: true } | { started: false; code: number | null; output: string }

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      const port = typeof address === 'object' && address ? address.port : 0
      probe.close(() => resolve(port))
    })
  })
}

async function answersHealth(port: number): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`)
    return response.ok
  } catch {
    return false
  }
}

async function startServer(projectDir: string, env: Record<string, string>): Promise<StartOutcome> {
  const port = await freePort()
  const inherited = { ...process.env }
  for (const name of BACKEND_VARIABLES) delete inherited[name]

  const child = spawn(join(projectDir, 'node_modules/.bin/tsx'), ['src/servers/remote.ts'], {
    cwd: projectDir,
    env: {
      ...inherited,
      PORT: String(port),
      BASE_URL: `http://localhost:${port}`,
      OAUTH_SERVER_URL: 'http://127.0.0.1:9',
      OAUTH_CLIENT_ID: 'smoke-mcp',
      OAUTH_CLIENT_SECRET: 'smoke-secret',
      ...env
    },
    stdio: ['ignore', 'pipe', 'pipe']
  })
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  const exited = new Promise<number | null>((resolve) => child.once('exit', resolve))

  try {
    const deadline = Date.now() + 60_000
    while (Date.now() < deadline) {
      const code = await Promise.race([
        exited,
        new Promise<'running'>((resolve) => setTimeout(() => resolve('running'), 250))
      ])
      if (code !== 'running') return { started: false, code, output }
      if (await answersHealth(port)) return { started: true }
    }
    return { started: false, code: null, output: `no answer on /health within 60s\n${output}` }
  } finally {
    child.kill()
  }
}

describe('scaffolded OAuth server', () => {
  let projectDir: string

  beforeAll(async () => {
    projectDir = mkdtempSync(join(tmpdir(), 'rune-oauth-'))
    await renderTemplate(
      TEMPLATE_URL,
      projectDir,
      resolveAnswers({
        projectName: 'smoke-oauth',
        preset: 'advanced',
        models: 'Book',
        transport: 'http',
        serverAuth: 'oauth'
      })
    )
    execFileSync('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts'], {
      cwd: projectDir,
      stdio: 'pipe'
    })
  }, 600_000)

  afterAll(() => {
    if (projectDir) rmSync(projectDir, { recursive: true, force: true })
  })

  it.each([
    { variable: 'BACKEND_AUDIENCE', value: 'smoke-api' },
    { variable: 'BACKEND_RESOURCE', value: 'https://api.example.test' }
  ])(
    'an OAuth project naming its backend by $variable starts with the backend token source its server requires',
    async ({ variable, value }) => {
      const outcome = await startServer(projectDir, { [variable]: value })

      expect(outcome).toEqual({ started: true })
    },
    120_000
  )

  it('an OAuth configuration naming no backend resource or audience is refused with the variables to set', async () => {
    const outcome = await startServer(projectDir, {})

    expect(outcome.started).toBe(false)
    if (outcome.started) return
    expect(outcome.code).not.toBe(0)
    expect(outcome.output).toContain('BACKEND_RESOURCE')
    expect(outcome.output).toContain('BACKEND_AUDIENCE')
  }, 120_000)
})

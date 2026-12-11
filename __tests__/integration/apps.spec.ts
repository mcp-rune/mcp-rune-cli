/**
 * The MCP Apps an advanced project serves. The advanced preset builds the
 * framework's default app registry and hands it to `createServer`, unless the
 * project is scaffolded with `--no-apps`.
 *
 * Contract: `rune new --preset advanced` scaffolds a server that lists every
 * default app tool to a host that renders views and serves each app's `ui://`
 * view as an MCP App resource, unless its profile disables apps; with
 * `--no-apps` the server lists no app tool.
 * Each project is scaffolded through the CLI, installed against the published
 * `@mcp-rune/mcp-rune`, and its stdio server is started and asked over MCP.
 */

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

import { buildProgram } from '#src/index.js'

const APP_MIME_TYPE = 'text/html;profile=mcp-app'
const DEFAULT_APP_TOOLS = [
  'find_model_app',
  'show_model_app',
  'view_selection_app',
  'new_model_app',
  'edit_model_app'
]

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
        '--models',
        'Book',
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
  const projectDir = join(parentDir, name)
  execFileSync('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts'], {
    cwd: projectDir,
    stdio: 'pipe'
  })
  return projectDir
}

async function connect(projectDir: string, env: Record<string, string> = {}): Promise<Client> {
  const transport = new StdioClientTransport({
    command: join(projectDir, 'node_modules/.bin/tsx'),
    args: ['src/servers/local.ts'],
    cwd: projectDir,
    env: { ...process.env, ACCESS_TOKEN: 'smoke-token', ...env } as Record<string, string>,
    stderr: 'pipe'
  })
  const client = new Client(
    { name: 'apps-smoke', version: '0.0.0' },
    { capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: [APP_MIME_TYPE] } } } }
  )
  await client.connect(transport)
  return client
}

function viewOf(tool: { _meta?: Record<string, unknown> }): string | undefined {
  return (tool._meta?.ui as { resourceUri?: string } | undefined)?.resourceUri
}

let parentDir: string

beforeAll(() => {
  parentDir = mkdtempSync(join(tmpdir(), 'rune-apps-'))
})

afterAll(() => {
  if (parentDir) rmSync(parentDir, { recursive: true, force: true })
}, 120_000)

describe('an advanced project', () => {
  let projectDir: string
  let client: Client

  beforeAll(async () => {
    projectDir = await scaffold(parentDir, 'with-apps', [])
    client = await connect(projectDir)
  }, 600_000)

  afterAll(async () => {
    await client?.close()
  })

  it('the advanced preset scaffolds a server that lists the default app tools', async () => {
    const { tools } = await client.listTools()

    expect(tools.map((tool) => tool.name)).toEqual(expect.arrayContaining(DEFAULT_APP_TOOLS))
  })

  it("the advanced preset scaffolds a server that serves each app's view", async () => {
    const { tools } = await client.listTools()
    const views = [...new Set(tools.map(viewOf).filter((uri): uri is string => Boolean(uri)))]
    expect(views).toContain('ui://with-apps/find-model-app')

    for (const uri of views) {
      const { contents } = await client.readResource({ uri })
      expect(contents[0]).toMatchObject({ uri, mimeType: APP_MIME_TYPE })
      expect((contents[0] as { text?: string }).text).toMatch(/^<!doctype html>/i)
    }
  })

  it('a profile that disables apps serves no app tool', async () => {
    const agent = await connect(projectDir, { MCP_PROFILE: 'agent' })
    try {
      const { tools } = await agent.listTools()

      expect(tools.map((tool) => tool.name)).toContain('find_records')
      expect(tools.filter((tool) => DEFAULT_APP_TOOLS.includes(tool.name) || viewOf(tool))).toEqual([])
    } finally {
      await agent.close()
    }
  })
})

describe('an advanced project scaffolded with --no-apps', () => {
  let client: Client
  let projectDir: string

  beforeAll(async () => {
    projectDir = await scaffold(parentDir, 'without-apps', ['--no-apps'])
    client = await connect(projectDir)
  }, 600_000)

  afterAll(async () => {
    await client?.close()
  })

  it('--no-apps scaffolds a server with no app tool', async () => {
    const { tools } = await client.listTools()

    expect(tools.map((tool) => tool.name)).toContain('find_records')
    expect(tools.filter((tool) => DEFAULT_APP_TOOLS.includes(tool.name) || viewOf(tool))).toEqual([])
  })

  it('--no-apps scaffolds a README and profiles that do not say any profile serves apps', () => {
    const readme = readFileSync(join(projectDir, 'README.md'), 'utf8')
    const profiles = readFileSync(join(projectDir, 'src/profiles.ts'), 'utf8')

    expect(readme).not.toMatch(/\|\s*enabled\s*\|/)
    expect(readme).toContain('scaffolded without MCP Apps')
    expect(profiles).not.toMatch(/apps enabled/)
    expect(profiles).toContain('scaffolded without MCP Apps')
  })
})

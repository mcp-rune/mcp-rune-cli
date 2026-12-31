/**
 * Scaffold smoke. For each preset variant, renders the template into a temp
 * dir, npm-installs `@mcp-rune/mcp-rune` from public npm, and runs the
 * generated project's own `typecheck`, `build` and `test` scripts.
 *
 * This catches "templates are out of sync with the published library" the
 * moment the renderer emits files whose types no longer line up — the same
 * class of bug that landed in mcp-rune-examples CI.
 */

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { resolveAnswers } from '#src/commands/new/presets.js'
import { renderTemplate } from '#src/render/copy-tree.js'

import { installArgs } from './helpers/install-framework.js'

const REPO_ROOT = new URL('../..', import.meta.url)

function exec(cmd: string, args: string[], cwd: string): { stdout: string; status: number } {
  try {
    const stdout = execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: 'pipe' })
    return { stdout, status: 0 }
  } catch (err) {
    const e = err as { stdout?: Buffer | string; stderr?: Buffer | string; status?: number }
    const stdout = `${e.stdout?.toString() ?? ''}\n${e.stderr?.toString() ?? ''}`
    return { stdout, status: e.status ?? 1 }
  }
}

describe('scaffold typecheck smoke', () => {
  // Cover every transport variant: stdio-only emits no remote.ts, http-only
  // emits no local.ts, both emits both. A regression in the conditional
  // `__only_if_hasHttp__` / `__only_if_hasStdio__` directories would slip
  // past a single-variant smoke.
  const variants: Array<{
    name: string
    title?: string
    answers: Parameters<typeof resolveAnswers>[0]
  }> = [
    {
      name: 'simple',
      answers: { projectName: 'smoke-simple', preset: 'simple', models: 'Book' }
    },
    {
      name: 'advanced-stdio',
      answers: {
        projectName: 'smoke-advanced-stdio',
        preset: 'advanced',
        models: 'Book',
        transport: 'stdio'
      }
    },
    {
      name: 'advanced-http',
      answers: {
        projectName: 'smoke-advanced-http',
        preset: 'advanced',
        models: 'Book',
        transport: 'http'
      }
    },
    {
      name: 'advanced-both',
      answers: {
        projectName: 'smoke-advanced-both',
        preset: 'advanced',
        models: 'Book',
        transport: 'both'
      }
    },
    {
      name: 'advanced-custom-convention',
      answers: {
        projectName: 'smoke-advanced-custom-convention',
        preset: 'advanced',
        models: 'Book',
        transport: 'both',
        apiConvention: 'custom'
      }
    },
    {
      name: 'advanced-axios-vector',
      answers: {
        projectName: 'smoke-advanced-axios-vector',
        preset: 'advanced',
        models: 'Book',
        transport: 'both',
        apiClient: 'axios',
        vectorStorage: true
      }
    },
    {
      name: 'advanced-custom-everything',
      answers: {
        projectName: 'smoke-advanced-custom-everything',
        preset: 'advanced',
        models: 'Book',
        transport: 'both',
        apiConvention: 'custom',
        apiClient: 'custom',
        searchAdapter: 'custom',
        sharedModelAttrs: true
      }
    },
    {
      name: 'advanced-http-static-token',
      answers: {
        projectName: 'smoke-advanced-http-static-token',
        preset: 'advanced',
        models: 'Book',
        transport: 'http',
        serverAuth: 'static-token'
      }
    },
    {
      name: 'advanced-sentry-langfuse',
      answers: {
        projectName: 'smoke-advanced-sentry-langfuse',
        preset: 'advanced',
        models: 'Book',
        transport: 'both',
        errorTracking: 'sentry',
        tracing: 'langfuse'
      }
    },
    {
      name: 'advanced-no-apps',
      answers: {
        projectName: 'smoke-advanced-no-apps',
        preset: 'advanced',
        models: 'Book',
        transport: 'both',
        apps: false
      }
    },
    {
      name: 'advanced-no-models',
      title: 'the advanced scaffold with no models passes its smoke test',
      answers: {
        projectName: 'smoke-advanced-no-models',
        preset: 'advanced'
      }
    },
    {
      name: 'advanced-with-domain',
      answers: {
        projectName: 'smoke-advanced-with-domain',
        preset: 'advanced',
        models: 'Book',
        withDomain: true
      }
    }
  ]

  for (const { name, title, answers } of variants) {
    const presetDir = answers.preset ?? 'simple'
    it(title ?? `a ${name} project installs, type-checks, builds and passes its own tests`, async () => {
      const outDir = mkdtempSync(join(tmpdir(), `rune-tc-${name}-`))
      try {
        const templateUrl = new URL(`templates/${presetDir}/`, REPO_ROOT)
        await renderTemplate(templateUrl, outDir, resolveAnswers(answers))

        // `--ignore-scripts` skips native build steps in transitive deps
        // (notably @huggingface/transformers' sharp), which need a working
        // node-gyp toolchain. Those scripts aren't required to verify our
        // template typechecks against the published @mcp-rune/mcp-rune
        // typings — we only care that `tsc --noEmit` passes.
        const install = exec('npm', installArgs(), outDir)
        if (install.status !== 0) {
          throw new Error(`npm install failed:\n${install.stdout}`)
        }

        for (const script of ['typecheck', 'build', 'test']) {
          const run = exec('npm', ['run', script], outDir)
          if (run.status !== 0) {
            throw new Error(`npm run ${script} failed:\n${run.stdout}`)
          }
        }
      } finally {
        rmSync(outDir, { recursive: true, force: true })
      }
    }, 600_000)
  }
  it('the advanced scaffold with a model asserts the find app and its resource', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'rune-tc-smoke-model-'))
    try {
      const templateUrl = new URL('templates/advanced/', REPO_ROOT)
      await renderTemplate(
        templateUrl,
        outDir,
        resolveAnswers({ projectName: 'with-model', preset: 'advanced', models: 'Book' })
      )

      const smoke = readFileSync(join(outDir, 'test/smoke.test.ts'), 'utf8')
      expect(smoke).toContain("tool.name === 'find_model_app'")
      expect(smoke).toContain("toBe('ui://with-model/find-model-app')")
      expect(smoke).toContain('client.readResource')
    } finally {
      rmSync(outDir, { recursive: true, force: true })
    }
  })
})

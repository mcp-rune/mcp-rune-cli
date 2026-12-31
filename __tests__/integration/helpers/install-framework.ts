/**
 * The one way an integration spec installs a scaffolded project's dependencies.
 *
 * With `MCP_RUNE_TARBALL` unset the project installs the framework its
 * `package.json` names, from the registry the machine is configured with. With it
 * set to a tarball packed from the framework (`npm pack`), that tarball is
 * installed instead, so a framework change is checked here before it is released.
 * A relative path is read against the directory the command runs in.
 */

import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

export function installArgs(env: NodeJS.ProcessEnv = process.env, cwd: string = process.cwd()): string[] {
  const args = ['install', '--no-audit', '--no-fund', '--ignore-scripts']
  const tarball = env.MCP_RUNE_TARBALL
  if (!tarball) return args

  const path = resolve(cwd, tarball)
  if (!existsSync(path)) throw new Error(`MCP_RUNE_TARBALL names a file that does not exist: ${path}`)
  return [...args, path]
}

export function installFramework(projectDir: string): void {
  execFileSync('npm', installArgs(), { cwd: projectDir, stdio: 'pipe' })
}

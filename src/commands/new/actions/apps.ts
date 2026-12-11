import { bailIfCancel } from '../../../core/cancel.js';
import { confirm } from '../../../core/prompts.js';
import type { NewContext } from '../context.js';

type Ctx = Pick<NewContext, 'scaffoldMode' | 'preset' | 'apps' | 'yes'>;

export async function apps(ctx: Ctx): Promise<void> {
  if (ctx.scaffoldMode !== 'preset') return;
  if (ctx.preset !== 'advanced') return;
  if (ctx.yes) return;
  if (ctx.apps !== undefined) return;

  const value = await confirm({
    message: 'Serve the default MCP Apps (find, show, view selection, new and edit views)?',
    initialValue: true,
  });
  bailIfCancel(value);
  ctx.apps = value;
}

import { beforeEach, describe, expect, it, vi } from 'vitest';

const confirm = vi.hoisted(() => vi.fn());
vi.mock('#src/core/prompts.js', () => ({ confirm }));

const { apps } = await import('#src/commands/new/actions/apps.js');

function advanced(overrides: { apps?: boolean; yes?: boolean } = {}) {
  return {
    scaffoldMode: 'preset' as const,
    preset: 'advanced' as const,
    apps: undefined as boolean | undefined,
    yes: false,
    ...overrides,
  };
}

describe('apps action', () => {
  beforeEach(() => {
    confirm.mockReset();
  });

  it('asks whether to serve the default MCP Apps, proposing yes', async () => {
    confirm.mockResolvedValue(false);
    const ctx = advanced();

    await apps(ctx);

    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ initialValue: true }));
    expect(ctx.apps).toBe(false);
  });

  it('--apps or --no-apps answers the question without asking', async () => {
    const ctx = advanced({ apps: false });

    await apps(ctx);

    expect(confirm).not.toHaveBeenCalled();
    expect(ctx.apps).toBe(false);
  });

  it('leaves the preset default to --yes', async () => {
    const ctx = advanced({ yes: true });

    await apps(ctx);

    expect(confirm).not.toHaveBeenCalled();
    expect(ctx.apps).toBeUndefined();
  });

  it('asks nothing for the simple preset', async () => {
    const ctx = { ...advanced(), preset: 'simple' as const };

    await apps(ctx);

    expect(confirm).not.toHaveBeenCalled();
  });
});

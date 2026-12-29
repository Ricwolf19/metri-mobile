import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();
vi.mock('@/lib/storage', () => ({
  storage: {
    getString: (key: string) => stored.get(key),
    set: (key: string, value: string) => void stored.set(key, value),
  },
}));

/** The log caches its first read, so each test loads the module afresh. */
const load = () => import('./log');

beforeEach(() => {
  stored.clear();
  vi.resetModules();
});

describe('the sync log', () => {
  it('reads back what it wrote, newest first', async () => {
    const { logSync } = await load();
    logSync('ok', 'first');
    logSync('error', 'second');
    vi.resetModules();
    const { getSyncLog } = await load();
    expect(getSyncLog().map((entry) => entry.message)).toEqual(['second', 'first']);
  });

  // The regression: a half-written value threw while the account sheet rendered.
  it.each(['[{"ts":1,', '{"ts":1}', 'null'])('starts empty over an unreadable %s', async (raw) => {
    stored.set('sync.log', raw);
    const { getSyncLog, logSync } = await load();
    expect(getSyncLog()).toEqual([]);
    logSync('info', 'again');
    expect(getSyncLog()).toHaveLength(1);
  });
});

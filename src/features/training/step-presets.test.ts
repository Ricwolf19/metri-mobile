import { describe, expect, it } from 'vitest';

import { readStepAction, stepActions, stepSign } from './step-presets';

describe('stepSign', () => {
  it('writes the typographic minus', () => {
    expect(stepSign(1)).toBe('+');
    expect(stepSign(-1)).toBe('−');
  });
});

describe('stepActions', () => {
  const label = { once: (n: number) => `+${n} once`, keep: (n: number) => `keep ${n}` };

  it('offers every other value once, then every other value as the preset', () => {
    expect(stepActions([1, 2.5, 5], 2.5, label)).toEqual([
      { name: 'once:1', label: '+1 once' },
      { name: 'once:5', label: '+5 once' },
      { name: 'keep:1', label: 'keep 1' },
      { name: 'keep:5', label: 'keep 5' },
    ]);
  });

  it('round-trips through readStepAction, decimals included', () => {
    for (const { name } of stepActions([0.5, 1.25, 10], 5, label)) {
      const read = readStepAction(name);
      expect(read).not.toBeNull();
      expect(`${read!.kind}:${read!.step}`).toBe(name);
    }
  });
});

describe('readStepAction', () => {
  it('ignores any other action', () => {
    expect(readStepAction('activate')).toBeNull();
    expect(readStepAction('longpress')).toBeNull();
    expect(readStepAction('once:')).toBeNull();
  });
});

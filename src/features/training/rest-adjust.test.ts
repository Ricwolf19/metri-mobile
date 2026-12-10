import { describe, expect, it, vi } from 'vitest';

import type { TFunction } from '@/i18n';

import {
  CUSTOM_REST_MIN,
  REST_PRESETS,
  REST_SHIFTS,
  customRestFields,
  customRestSeconds,
  customRestSeed,
  readRestAction,
  restActions,
  restAmount,
  restShown,
  shiftText,
  shiftToReach,
  shownAfterShift,
  stepCustomRest,
} from './rest-adjust';
import { MAX_REST_SECONDS } from './rest-state';

// `rest-state` also exports the MMKV hook, which pulls in react-native.
vi.mock('react-native-mmkv', () => ({ useMMKVString: () => [undefined] }));
vi.mock('@/lib/storage', () => ({ SettingKeys: {}, storage: {} }));

const t = ((key: string, vars?: Record<string, string | number>) => {
  if (key === 'training.restMinutes') return `${vars?.n} min`;
  if (key === 'training.restSeconds') return `${vars?.n} s`;
  if (key === 'training.restShiftBy') return `Rest ${vars?.delta}`;
  if (key === 'training.restSetToTime') return `Set rest to ${vars?.time}`;
  return key;
}) as TFunction;

const NOW = 1_000_000;

describe('restAmount and shiftText', () => {
  it('writes whole minutes as minutes and the rest as seconds', () => {
    expect(restAmount(15, t)).toBe('15 s');
    expect(restAmount(60, t)).toBe('1 min');
    expect(restAmount(90, t)).toBe('90 s');
    expect(restAmount(120, t)).toBe('2 min');
  });

  it('signs a shift with the typographic minus', () => {
    expect(shiftText(-30, t)).toBe('−30 s');
    expect(shiftText(15, t)).toBe('+15 s');
    expect(shiftText(60, t)).toBe('+1 min');
  });
});

describe('the choices', () => {
  it('shifts back and on, a minute at most', () => {
    expect(REST_SHIFTS).toEqual([-30, -15, 15, 30, 60]);
  });

  it('presets the common rests, never past the cap', () => {
    expect(REST_PRESETS).toEqual([60, 90, 120, 180, 300]);
    expect(Math.max(...REST_PRESETS)).toBeLessThanOrEqual(MAX_REST_SECONDS);
  });
});

describe('restShown', () => {
  it('reads what the countdown shows, 0 once over', () => {
    expect(restShown(NOW + 90_000, NOW)).toBe(90);
    expect(restShown(NOW + 89_400, NOW)).toBe(90);
    expect(restShown(NOW - 5_000, NOW)).toBe(0);
  });
});

describe('shiftToReach', () => {
  it('moves the end so the countdown reads the target', () => {
    // 1:30 left → 2:00: thirty more; → 1:00: thirty less.
    expect(shiftToReach(120, NOW + 90_000, NOW)).toBe(30);
    expect(shiftToReach(60, NOW + 90_000, NOW)).toBe(-30);
    expect(shiftToReach(90, NOW + 90_000, NOW)).toBe(0);
  });

  it('lands the countdown exactly on the target mid-second', () => {
    const endsAt = NOW + 89_400;
    const delta = shiftToReach(120, endsAt, NOW);
    expect(restShown(endsAt + delta * 1000, NOW)).toBe(120);
  });

  it('restarts a rest that is over from now', () => {
    expect(shiftToReach(90, NOW - 12_000, NOW)).toBe(90);
    expect(shownAfterShift(NOW - 12_000, NOW, 90)).toBe(90);
  });
});

describe('shownAfterShift', () => {
  it('reads the countdown after a shift', () => {
    expect(shownAfterShift(NOW + 90_000, NOW, 30)).toBe(120);
    expect(shownAfterShift(NOW + 90_000, NOW, -15)).toBe(75);
  });

  it('never reads past the cap', () => {
    expect(shownAfterShift(NOW + 280_000, NOW, 60)).toBe(MAX_REST_SECONDS);
  });

  it('is null when the shift ends the rest', () => {
    expect(shownAfterShift(NOW + 20_000, NOW, -30)).toBeNull();
  });
});

describe('the custom duration', () => {
  it('opens on the countdown, up to the next 5 s, or a minute once over', () => {
    expect(customRestSeed(83)).toBe(85);
    expect(customRestSeed(90)).toBe(90);
    expect(customRestSeed(2)).toBe(CUSTOM_REST_MIN);
    expect(customRestSeed(0)).toBe(60);
  });

  it('writes a duration as minutes and two-digit seconds', () => {
    expect(customRestFields(135)).toEqual({ minutes: '2', seconds: '15' });
    expect(customRestFields(65)).toEqual({ minutes: '1', seconds: '05' });
    expect(customRestFields(300)).toEqual({ minutes: '5', seconds: '00' });
  });

  it('reads the two fields, an empty one as 0', () => {
    expect(customRestSeconds('2', '15')).toBe(135);
    expect(customRestSeconds('', '90')).toBe(90);
    expect(customRestSeconds('3', '')).toBe(180);
  });

  it('refuses what is not a rest it can set, never clamping it', () => {
    expect(customRestSeconds('', '')).toBeNull();
    expect(customRestSeconds('0', '03')).toBeNull();
    expect(customRestSeconds('5', '01')).toBeNull();
    expect(customRestSeconds('7', '00')).toBeNull();
    expect(customRestSeconds('1.5', '')).toBeNull();
    expect(customRestSeconds('5', '00')).toBe(MAX_REST_SECONDS);
  });

  it('steps along the quarter minutes, within the bounds', () => {
    expect(stepCustomRest(127, 1)).toBe(135);
    expect(stepCustomRest(127, -1)).toBe(120);
    expect(stepCustomRest(120, 1)).toBe(135);
    expect(stepCustomRest(120, -1)).toBe(105);
    expect(stepCustomRest(15, -1)).toBe(CUSTOM_REST_MIN);
    expect(stepCustomRest(CUSTOM_REST_MIN, 1)).toBe(15);
    expect(stepCustomRest(MAX_REST_SECONDS, 1)).toBe(MAX_REST_SECONDS);
  });
});

describe('restActions', () => {
  it('offers the shifts, then the presets, for a screen reader', () => {
    const actions = restActions(false, t);
    expect(actions.map((a) => a.label)).toEqual([
      'Rest −30 s',
      'Rest −15 s',
      'Rest +15 s',
      'Rest +30 s',
      'Rest +1 min',
      'Set rest to 1:00',
      'Set rest to 1:30',
      'Set rest to 2:00',
      'Set rest to 3:00',
      'Set rest to 5:00',
    ]);
  });

  it('drops the shortening shifts once the rest is over', () => {
    const names = restActions(true, t).map((a) => a.name);
    expect(names).not.toContain('shift:-30');
    expect(names).not.toContain('shift:-15');
    expect(names).toContain('shift:15');
  });

  it('round-trips through readRestAction', () => {
    for (const { name } of restActions(false, t)) {
      const read = readRestAction(name);
      expect(read).not.toBeNull();
      expect(`${read!.kind}:${read!.seconds}`).toBe(name);
    }
    expect(readRestAction('activate')).toBeNull();
    expect(readRestAction('set:')).toBeNull();
    expect(readRestAction('once:30')).toBeNull();
  });
});

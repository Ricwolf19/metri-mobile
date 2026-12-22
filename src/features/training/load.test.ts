import { describe, expect, it } from 'vitest';

import type { Equipment } from '@/db/schema';

import { EXERCISE_SEEDS } from './exercises.seed';

import {
  DEFAULT_BAR_KG,
  defaultBarKg,
  seedFromPlates,
  LOAD_KIND_FOR,
  PLATE_MACHINE_SEED,
  POST_MACHINE_SEED,
  STACK_MACHINE_SEED,
  clampInput,
  exerciseHands,
  deriveLoad,
  describeLoad,
  kgToUnit,
  loadFromSide,
  loadModesFor,
  loadTotalKg,
  machineLoadForTotal,
  machineLoadKind,
  stackPins,
  stackRuns,
  rackWeights,
  reconcileLoad,
  rowInputMode,
  setVolumeKg,
  sidePlatesText,
  snapPlate,
  stackPlates,
  unitToKg,
  unstackPlates,
  weightOptional,
  type LoadDetail,
} from './load';
import { totalFromSide } from './plate-math';

const barbell: LoadDetail = { kind: 'barbell', barKg: 20, platesKg: [20, 10, 2.5] };
const machine: LoadDetail = { kind: 'machine', baseKg: 10, incrementKg: 5, steps: 6 };
const dumbbells: LoadDetail = { kind: 'dumbbell', perHandKg: 30, hands: 2 };

describe('loadTotalKg', () => {
  it.each<[string, LoadDetail, number]>([
    ['bar + both sides', barbell, 85],
    ['plate-loaded machine (no bar)', { kind: 'barbell', barKg: 0, platesKg: [25] }, 50],
    [
      'single post: the plates count once',
      { kind: 'barbell', barKg: 0, platesKg: [25, 10], sides: 1 },
      35,
    ],
    ['stack', machine, 40],
    ['two dumbbells', dumbbells, 60],
    ['one dumbbell (unilateral)', { kind: 'dumbbell', perHandKg: 30, hands: 1 }, 30],
  ])('%s', (_, load, total) => {
    expect(loadTotalKg(load)).toBe(total);
  });
});

describe('setVolumeKg', () => {
  it('uses the derived total when a detail exists', () => {
    expect(setVolumeKg({ weightKg: 30, reps: 10, load: dumbbells })).toBe(600);
  });

  it('falls back to the typed number for a plain or pre-upgrade row', () => {
    expect(setVolumeKg({ weightKg: 30, reps: 10, load: null })).toBe(300);
  });
});

describe('plate stacks', () => {
  it('counts duplicates and keeps the loading order (largest first)', () => {
    expect(stackPlates([10, 20, 20, 2.5])).toEqual([
      { plate: 20, count: 2 },
      { plate: 10, count: 1 },
      { plate: 2.5, count: 1 },
    ]);
  });

  it('round-trips through unstack', () => {
    const plates = [25, 20, 20, 5, 1.25];
    expect(unstackPlates(stackPlates(plates))).toEqual(plates);
  });
});

describe('a stack whose plates change weight', () => {
  // 5 kg plates down to the 50, 10 kg plates past it.
  const jumped: LoadDetail = {
    kind: 'machine',
    baseKg: 0,
    incrementKg: 5,
    steps: 12,
    jumps: [{ fromKg: 50, incrementKg: 10 }],
  };

  it('totals the pin along the changed plates', () => {
    expect(loadTotalKg(jumped)).toBe(70);
    expect(stackRuns(jumped)).toEqual([
      { count: 10, stepKg: 5 },
      { count: 2, stepKg: 10 },
    ]);
    expect(describeLoad(jumped, 'kg', 'comma-point')).toEqual({ total: 70, parts: '10×5 + 2×10' });
  });

  it('lands a total on its pin past the change, and none between pins', () => {
    expect(machineLoadForTotal(60, jumped)).toEqual({ ...jumped, steps: 11 });
    expect(machineLoadForTotal(65, jumped)).toBeNull();
    expect(machineLoadForTotal(45, jumped)).toEqual({ ...jumped, steps: 9 });
  });

  // A kg stack in a lb gym: walking 11.02 lb steps read 99.18 for the 45 kg pin
  // and stepped past the plate change, so ± lost the pin from the 8th on.
  it('offers the real totals of a kg stack in lb, past the change too', () => {
    const stack = {
      kind: 'machine' as const,
      baseKg: 0,
      incrementKg: 5,
      steps: 0,
      jumps: [{ fromKg: 50, incrementKg: 10 }],
    };
    const pins = stackPins(stack, 'lb');
    expect(pins.slice(9, 13)).toEqual([99.21, 110.23, 132.28, 154.32]);
    pins.forEach((lb, steps) => expect(kgToUnit(loadTotalKg({ ...stack, steps }), 'lb')).toBe(lb));
    expect(stackPins(stack, 'kg').slice(9, 13)).toEqual([45, 50, 60, 70]);
  });
});

describe('units', () => {
  it('maps every equipment to a sheet mode', () => {
    const all: Equipment[] = [
      'barbell',
      'dumbbell',
      'machine',
      'cable',
      'bodyweight',
      'kettlebell',
      'band',
      'other',
    ];
    for (const e of all) expect(e in LOAD_KIND_FOR).toBe(true);
    expect(LOAD_KIND_FOR.cable).toBe('machine');
    expect(LOAD_KIND_FOR.bodyweight).toBeNull();
    expect(LOAD_KIND_FOR.band).toBeNull();
  });

  it('locks the sheet mode to the equipment and frees it only when unknown', () => {
    expect(loadModesFor('cable')).toEqual(['machine']);
    expect(loadModesFor('barbell')).toEqual(['barbell']);
    expect(loadModesFor('kettlebell')).toEqual(['dumbbell']);
    expect(loadModesFor('bodyweight')).toEqual(['none']);
    // A band is a plain number: never the bar, pin and dumbbell choice `other` offers.
    expect(loadModesFor('band')).toEqual(['none']);
    expect(loadModesFor('other')).toHaveLength(4);
    expect(loadModesFor(null)).toHaveLength(4);
  });

  // Kit a later build adds reaches this one only on a synced custom exercise, as
  // `band` reaches an older build: it logs as a plain number, never a picture.
  it('reads equipment it does not know as a plain number', () => {
    const later = 'sled' as Equipment;
    expect(loadModesFor(later)).toEqual(['none']);
    expect(rowInputMode({ equipment: later }, null, 'kg')).toEqual({ mode: 'total' });
    expect(weightOptional(later)).toBe(false);
  });

  // The check refused a pull-up with no added weight: the body is the load.
  it('lets bodyweight and band sets go without a weight, nothing else', () => {
    expect(weightOptional('bodyweight')).toBe(true);
    expect(weightOptional('band')).toBe(true);
    for (const e of ['barbell', 'dumbbell', 'machine', 'cable', 'kettlebell', 'other'] as const)
      expect(weightOptional(e)).toBe(false);
    expect(weightOptional(null)).toBe(false);
  });

  it('survives an lb round-trip through kg storage', () => {
    for (const lb of [45, 35, 25, 10, 5, 2.5]) {
      expect(snapPlate(unitToKg(lb, 'lb'), 'lb')).toBe(lb);
    }
    expect(kgToUnit(unitToKg(132.28, 'lb'), 'lb')).toBe(132.28);
  });

  it('keeps a plate no rack offers rather than forcing a denomination', () => {
    // 7 kg is not within 2 % of 5 or 10.
    expect(snapPlate(7, 'kg')).toBe(7);
  });

  it('describes a load in the display unit', () => {
    expect(describeLoad(barbell, 'kg', 'comma-point')).toEqual({
      total: 85,
      parts: '20 + 2×(20 + 10 + 2.5)',
    });
    expect(
      describeLoad({ kind: 'barbell', barKg: 20, platesKg: [20, 20] }, 'kg', 'comma-point').parts,
    ).toBe('20 + 2×(20×2)');
    expect(describeLoad(machine, 'kg', 'comma-point')).toEqual({ total: 40, parts: '10 + 6×5' });
    expect(describeLoad(dumbbells, 'kg', 'comma-point')).toEqual({ total: 60, parts: '2 × 30' });
    expect(describeLoad(dumbbells, 'lb', 'comma-point').total).toBe(132.28);
  });

  it('sums a side with "+", so a decimal comma never reads as another plate', () => {
    // Listed with commas, "2×(20, 10, 2,5)" read as four plates in a comma style.
    expect(describeLoad(barbell, 'kg', 'point-comma').parts).toBe('20 + 2×(20 + 10 + 2,5)');
    expect(describeLoad(barbell, 'kg', 'space-comma').parts).toBe('20 + 2×(20 + 10 + 2,5)');
    const stack = { kind: 'machine' as const, baseKg: 2.5, incrementKg: 2.5, steps: 4 };
    expect(describeLoad(stack, 'kg', 'point-comma').parts).toBe('2,5 + 4×2,5');
    expect(
      describeLoad({ kind: 'dumbbell', perHandKg: 12.5, hands: 2 }, 'kg', 'point-comma').parts,
    ).toBe('2 × 12,5');
  });
});

describe('reconcileLoad', () => {
  it('keeps a sheet-built detail that still adds up to the row', () => {
    expect(reconcileLoad({ draft: barbell, setting: null, weightKg: 85, hands: 2 })).toBe(barbell);
  });

  it('tolerates the 2-decimal rounding of the row text', () => {
    const load: LoadDetail = { kind: 'barbell', barKg: 20, platesKg: [20.412] };
    expect(reconcileLoad({ draft: load, setting: null, weightKg: 60.82, hands: 2 })).toBe(load);
  });

  it('drops a detail the lifter typed over', () => {
    expect(reconcileLoad({ draft: barbell, setting: null, weightKg: 90, hands: 2 })).toBeNull();
  });

  it('follows the typed per-hand number for a dumbbell draft', () => {
    expect(reconcileLoad({ draft: dumbbells, setting: null, weightKg: 32.5, hands: 2 })).toEqual({
      kind: 'dumbbell',
      perHandKg: 32.5,
      hands: 2,
    });
  });

  // The sheet used to ask "one hand / both hands" and the draft kept the answer:
  // the count is the exercise's now, whatever a draft or an older build carried.
  it("logs a dumbbell with the exercise's count, not the draft's", () => {
    const oneHand: LoadDetail = { kind: 'dumbbell', perHandKg: 30, hands: 1 };
    expect(reconcileLoad({ draft: oneHand, setting: null, weightKg: 30, hands: 2 })).toEqual({
      kind: 'dumbbell',
      perHandKg: 30,
      hands: 2,
    });
    expect(reconcileLoad({ draft: dumbbells, setting: oneHand, weightKg: 30, hands: 1 })).toEqual({
      kind: 'dumbbell',
      perHandKg: 30,
      hands: 1,
    });
    // The number is one dumbbell: the detail never drifts off it.
    expect(reconcileLoad({ draft: dumbbells, setting: null, weightKg: 30.01, hands: 2 })).toEqual({
      kind: 'dumbbell',
      perHandKg: 30.01,
      hands: 2,
    });
  });

  it('synthesises ×2 for a dumbbell exercise logged without the sheet', () => {
    expect(reconcileLoad({ draft: null, setting: dumbbells, weightKg: 20, hands: 2 })).toEqual({
      kind: 'dumbbell',
      perHandKg: 20,
      hands: 2,
    });
    expect(reconcileLoad({ draft: null, setting: dumbbells, weightKg: 20, hands: 1 })).toEqual({
      kind: 'dumbbell',
      perHandKg: 20,
      hands: 1,
    });
  });

  it('is a plain number otherwise', () => {
    expect(reconcileLoad({ draft: null, setting: barbell, weightKg: 85, hands: 2 })).toBeNull();
    expect(reconcileLoad({ draft: null, setting: null, weightKg: 85, hands: 2 })).toBeNull();
  });

  it('counts the dumbbells a set moves from the exercise', () => {
    const hands = (
      id: string,
      unilateral: boolean,
      equipment: 'dumbbell' | 'kettlebell' = 'dumbbell',
    ) => exerciseHands({ id, unilateral, equipment });
    // A pair, unless the lift holds one in both hands or works a side with one.
    expect(hands('dumbbell-curl', false)).toBe(2);
    expect(hands('goblet-squat', false)).toBe(1);
    expect(hands('dumbbell-row', true)).toBe(1);
    // A split squat or a lunge works one leg with a dumbbell in each hand.
    expect(hands('bulgarian-split-squat', true)).toBe(2);
    expect(hands('walking-lunge', true)).toBe(2);
    // A kettlebell is one bell: a custom swing never counts twice.
    expect(hands('u1-swing', false, 'kettlebell')).toBe(1);
    // The home lifts that work one leg hold a dumbbell in each hand; a bell is one.
    for (const id of [
      'split-squat',
      'front-foot-elevated-split-squat',
      'step-up',
      'single-leg-romanian-deadlift',
    ])
      expect(hands(id, true)).toBe(2);
    expect(hands('kettlebell-swing', false, 'kettlebell')).toBe(1);
    expect(hands('kettlebell-goblet-squat', false, 'kettlebell')).toBe(1);
    // v22's one-arm dumbbell lifts, as the catalog ships them: the row's
    // number is the one dumbbell the working arm holds, never a pair.
    for (const id of [
      'single-arm-dumbbell-overhead-extension',
      'single-arm-dumbbell-shoulder-press',
      'concentration-curl',
      'dumbbell-preacher-curl',
    ]) {
      const seed = EXERCISE_SEEDS.find((e) => e.id === id)!;
      expect({
        id,
        hands: exerciseHands({ ...seed, unilateral: seed.unilateral ?? false }),
      }).toEqual({ id, hands: 1 });
    }
  });
});

describe('machine kind', () => {
  it('reads plates or stack off the saved config and nothing until chosen', () => {
    expect(machineLoadKind(null)).toBeNull();
    expect(machineLoadKind(PLATE_MACHINE_SEED)).toBe('plates');
    expect(machineLoadKind(STACK_MACHINE_SEED)).toBe('stack');
    expect(machineLoadKind(dumbbells)).toBeNull();
  });

  it('offers a machine both modes until its kind is chosen, then locks it', () => {
    expect(loadModesFor('machine')).toEqual(['barbell', 'machine']);
    expect(loadModesFor('machine', PLATE_MACHINE_SEED)).toEqual(['barbell']);
    expect(loadModesFor('machine', machine)).toEqual(['machine']);
  });
});

describe('machineLoadForTotal', () => {
  it('lands a total on its pin and refuses one between pins', () => {
    expect(machineLoadForTotal(40, machine)).toEqual({ ...machine, steps: 6 });
    expect(machineLoadForTotal(42, machine)).toBeNull();
    expect(machineLoadForTotal(5, machine)).toBeNull();
  });

  it('is nothing for an unconfigured stack or another kind', () => {
    expect(machineLoadForTotal(40, STACK_MACHINE_SEED)).toBeNull();
    expect(machineLoadForTotal(40, barbell)).toBeNull();
    expect(machineLoadForTotal(40, null)).toBeNull();
  });
});

describe('rowInputMode', () => {
  it('takes the per-side number on a bar (its saved bar, else the default)', () => {
    expect(rowInputMode({ equipment: 'barbell' }, null, 'kg')).toEqual({
      mode: 'perSide',
      baseKg: DEFAULT_BAR_KG,
      sides: 2,
    });
    expect(rowInputMode({ equipment: 'barbell' }, { ...barbell, barKg: 15 }, 'kg')).toEqual({
      mode: 'perSide',
      baseKg: 15,
      sides: 2,
    });
  });

  it('takes the per-side number on a plate-loaded machine and the total on a stack', () => {
    expect(
      rowInputMode({ equipment: 'machine' }, { kind: 'barbell', barKg: 30, platesKg: [] }, 'kg'),
    ).toEqual({
      mode: 'perSide',
      baseKg: 30,
      sides: 2,
    });
    expect(rowInputMode({ equipment: 'machine' }, machine, 'kg')).toEqual({ mode: 'total' });
    expect(rowInputMode({ equipment: 'machine' }, null, 'kg')).toEqual({ mode: 'total' });
  });

  it('takes one dumbbell for dumbbells and kettlebells, the total otherwise', () => {
    expect(rowInputMode({ equipment: 'dumbbell' }, null, 'kg')).toEqual({ mode: 'perHand' });
    expect(rowInputMode({ equipment: 'kettlebell' }, null, 'kg')).toEqual({ mode: 'perHand' });
    expect(rowInputMode({ equipment: 'cable' }, null, 'kg')).toEqual({ mode: 'total' });
    expect(rowInputMode({ equipment: 'band' }, null, 'kg')).toEqual({ mode: 'total' });
    expect(rowInputMode(null, null, 'kg')).toEqual({ mode: 'total' });
  });
});

describe('loadFromSide / deriveLoad', () => {
  it('splits a per-side weight onto the rack, largest first', () => {
    expect(loadFromSide(22.5, 20, 'kg')).toEqual({
      kind: 'barbell',
      barKg: 20,
      platesKg: [20, 2.5],
    });
    expect(loadFromSide(1.25, 0, 'kg')).toEqual({ kind: 'barbell', barKg: 0, platesKg: [1.25] });
    expect(loadFromSide(1, 20, 'lb')).toBeNull();
  });

  it('re-derives the plates after a bump instead of dropping them', () => {
    const side = { mode: 'perSide', baseKg: 20, sides: 2 } as const;
    const before = deriveLoad({
      mode: side,
      value: 20,
      unit: 'kg',
      setting: null,
      hands: 2,
    });
    const after = deriveLoad({
      mode: side,
      value: 22.5,
      unit: 'kg',
      setting: null,
      hands: 2,
    });
    expect(before?.kind === 'barbell' && before.platesKg).toEqual([20]);
    expect(after?.kind === 'barbell' && after.platesKg).toEqual([20, 2.5]);
  });

  it('adds back up in lb: the derived detail matches the row total within the tolerance', () => {
    const baseLb = kgToUnit(20, 'lb'); // 44.09, as the prefix shows it
    const load = deriveLoad({
      mode: { mode: 'perSide', baseKg: 20, sides: 2 },
      value: 45,
      unit: 'lb',
      setting: null,
      hands: 2,
    });
    const rowKg = unitToKg(totalFromSide(45, baseLb), 'lb');
    expect(load).not.toBeNull();
    expect(Math.abs(loadTotalKg(load!) - rowKg)).toBeLessThan(0.02);
    expect(reconcileLoad({ draft: load, setting: null, weightKg: rowKg, hands: 2 })).toBe(load);
  });

  it('counts the dumbbells by the exercise alone, never by a saved or chosen count', () => {
    const perHand = { mode: 'perHand' } as const;
    const pair = (setting: LoadDetail | null, hands: 1 | 2) =>
      deriveLoad({ mode: perHand, value: 30, unit: 'kg', setting, hands });
    expect(pair(null, 2)).toEqual({ kind: 'dumbbell', perHandKg: 30, hands: 2 });
    expect(pair(null, 1)).toEqual({ kind: 'dumbbell', perHandKg: 30, hands: 1 });
    // A detail saved by a build that asked for the hands no longer decides them.
    expect(pair({ kind: 'dumbbell', perHandKg: 30, hands: 1 }, 2)).toEqual({
      kind: 'dumbbell',
      perHandKg: 30,
      hands: 2,
    });
    expect(pair(dumbbells, 1)).toEqual({ kind: 'dumbbell', perHandKg: 30, hands: 1 });
  });

  it('lands a typed stack total on its pin and is nothing for an empty field', () => {
    const total = { mode: 'total' } as const;
    expect(
      deriveLoad({
        mode: total,
        value: 40,
        unit: 'kg',
        setting: machine,
        hands: 2,
      }),
    ).toEqual({ ...machine, steps: 6 });
    expect(
      deriveLoad({
        mode: total,
        value: null,
        unit: 'kg',
        setting: machine,
        hands: 2,
      }),
    ).toBeNull();
  });

  it('describes a plate-loaded machine without a bar, and a single post as 1×', () => {
    expect(
      describeLoad({ kind: 'barbell', barKg: 0, platesKg: [20, 20] }, 'kg', 'comma-point').parts,
    ).toBe('2×(20×2)');
    expect(
      describeLoad({ kind: 'barbell', barKg: 0, platesKg: [20, 20], sides: 1 }, 'kg', 'comma-point')
        .parts,
    ).toBe('1×(20×2)');
  });

  it('reads a single-post machine as its own kind and caps a typed number', () => {
    expect(machineLoadKind(POST_MACHINE_SEED)).toBe('post');
    expect(rowInputMode({ equipment: 'machine' }, POST_MACHINE_SEED, 'kg')).toEqual({
      mode: 'perSide',
      baseKg: 0,
      sides: 1,
    });
    expect(
      deriveLoad({
        mode: { mode: 'perSide', baseKg: 0, sides: 1 },
        value: 35,
        unit: 'kg',
        setting: null,
        hands: 2,
      }),
    ).toEqual({ kind: 'barbell', barKg: 0, platesKg: [25, 10], sides: 1 });
    expect(clampInput('perSide', 9999, 'kg')).toBe(250);
    expect(clampInput('total', 400, 'lb')).toBe(400);
  });
});

describe('defaultBarKg', () => {
  it('is a 20 kg bar in kg and a 45 lb bar in lb', () => {
    expect(defaultBarKg('kg')).toBe(20);
    expect(kgToUnit(defaultBarKg('lb'), 'lb')).toBe(45);
    expect(rowInputMode({ equipment: 'barbell' }, null, 'lb')).toEqual({
      mode: 'perSide',
      baseKg: defaultBarKg('lb'),
      sides: 2,
    });
  });
});

describe('seedFromPlates', () => {
  const lb = (n: number) => n / 2.2046226218;

  it('writes the logged plates as the side and the total on the row base (lb)', () => {
    const logged = { kind: 'barbell' as const, barKg: 20, platesKg: [lb(45)] };
    expect(seedFromPlates(logged, defaultBarKg('lb'), 2, 'lb')).toEqual({
      side: '45',
      weight: '135',
      load: { kind: 'barbell', barKg: defaultBarKg('lb'), platesKg: [lb(45)] },
    });
  });

  it('keeps a quarter on one post and marks the single side', () => {
    const logged = { kind: 'barbell' as const, barKg: 0, platesKg: [1.25], sides: 1 as const };
    expect(seedFromPlates(logged, 0, 1, 'kg')).toEqual({
      side: '1.25',
      weight: '1.25',
      load: { kind: 'barbell', barKg: 0, platesKg: [1.25], sides: 1 },
    });
  });

  it('seeds an empty bar and refuses any other detail', () => {
    expect(seedFromPlates({ kind: 'barbell', barKg: 20, platesKg: [] }, 20, 2, 'kg')).toEqual({
      side: '0',
      weight: '20',
      load: { kind: 'barbell', barKg: 20, platesKg: [] },
    });
    expect(
      seedFromPlates({ kind: 'machine', baseKg: 5, incrementKg: 5, steps: 4 }, 0, 2, 'kg'),
    ).toBeNull();
    expect(seedFromPlates(null, 20, 2, 'kg')).toBeNull();
  });
});

describe('rackWeights', () => {
  const lbRack = { start: 5, step: 5 };

  it('merges the odd dumbbells into the ladder, lightest first', () => {
    const weights = rackWeights({ ...lbRack, extras: [12, 17.5] }, 'lb');
    expect(weights.slice(0, 6)).toEqual([5, 10, 12, 15, 17.5, 20]);
  });

  it('lists an extra the ladder already reaches once, and none past the heaviest a rack holds', () => {
    const weights = rackWeights({ ...lbRack, extras: [10, 225, 0] }, 'lb');
    expect(weights.filter((w) => w === 10)).toHaveLength(1);
    expect(weights).not.toContain(225);
    expect(weights).toEqual(rackWeights(lbRack, 'lb'));
  });
});

describe('sidePlatesText', () => {
  it('reads one side off the bar: heaviest first, a count after a repeated plate', () => {
    expect(sidePlatesText([2.5, 20, 20], 'kg', 'comma-point')).toBe('20 × 2 + 2.5');
    expect(sidePlatesText([25], 'kg', 'comma-point')).toBe('25');
    expect(sidePlatesText([], 'kg', 'comma-point')).toBe('');
  });

  // "20, 2,5" read as three plates: sizes are summed, in the lifter's decimal.
  it('writes the lifter’s decimal and never lists with commas', () => {
    expect(sidePlatesText([20, 2.5, 1.25], 'kg', 'point-comma')).toBe('20 + 2,5 + 1,25');
  });

  it('names each plate on this unit’s rack', () => {
    // 20.41 kg is the 45 lb plate, 1.13 kg the 2.5.
    expect(sidePlatesText([20.41, 20.41, 1.13], 'lb', 'comma-point')).toBe('45 × 2 + 2.5');
  });
});

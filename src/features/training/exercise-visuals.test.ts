import { describe, expect, it } from 'vitest';

import { visualIdFor } from './exercise-visuals';

describe('visualIdFor', () => {
  it('maps catalog ids directly, ignoring the display name', () => {
    expect(visualIdFor({ id: 'deadlift', name: 'whatever' })).toBe('deadlift');
  });

  it('returns null for catalog ids that ship without frames', () => {
    expect(visualIdFor({ id: 'pullover', name: 'Pullover' })).toBeNull();
    expect(visualIdFor({ id: 'french-press', name: 'French Press' })).toBeNull();
    expect(visualIdFor({ id: 'barbell-skullcrusher', name: 'x' })).toBe('barbell-skullcrusher');
  });

  // The library draws these too: its "Two Dumbbell Skullcrusher" holds a dumbbell
  // in each hand, the lying press exactly (its plain skull crusher is the bar).
  it.each(['pull-up', 'goblet-squat', 'dumbbell-romanian-deadlift', 'skullcrusher'])(
    '%s shows its own frames',
    (id) => {
      expect(visualIdFor({ id, name: 'whatever' })).toBe(id);
    },
  );

  it.each([
    'push-up',
    'decline-push-up',
    'chin-up',
    'negative-pull-up',
    'band-lat-pulldown',
    'band-row',
    'band-face-pull',
    'band-pull-apart',
    'split-squat',
    'front-foot-elevated-split-squat',
    'step-up',
    'single-leg-romanian-deadlift',
    'nordic-hamstring-curl',
    'sissy-squat',
    'kettlebell-swing',
    'hanging-knee-raise',
  ])('the home exercise %s shows its own frames', (id) => {
    expect(visualIdFor({ id, name: 'whatever' })).toBe(id);
  });

  // No drawing of the movement in the library: none, never a sibling's.
  it.each([
    ['deficit-push-up', 'Deficit Push-Up'],
    ['close-grip-push-up', 'Close-Grip Push-Up'],
    ['dumbbell-floor-press', 'Dumbbell Floor Press'],
    ['band-assisted-pull-up', 'Band-Assisted Pull-Up'],
    ['sliding-leg-curl', 'Sliding Leg Curl'],
    ['kettlebell-goblet-squat', 'Kettlebell Goblet Squat'],
  ])('the home exercise %s shows none', (id, name) => {
    expect(visualIdFor({ id, name })).toBeNull();
  });

  // A catalog variant must never borrow a sibling's art by name: the standing
  // leg curl showed the lying curl, the dumbbell bench showed the barbell one.
  it.each([
    ['standing-leg-curl', 'Standing Single-Leg Curl'],
    ['dumbbell-bench-press', 'Dumbbell Bench Press'],
    ['smith-machine-bench-press', 'Smith Machine Bench Press'],
    ['machine-lateral-raise', 'Machine Lateral Raise'],
    ['chest-supported-row', 'Chest-Supported Dumbbell Row'],
    ['seated-calf-raise', 'Seated Calf Raise'],
    ['single-leg-calf-raise', 'Single-Leg Calf Raise'],
    ['machine-preacher-curl', 'Machine Preacher Curl'],
  ])("%s shows no art rather than a sibling's", (id, name) => {
    expect(visualIdFor({ id, name })).toBeNull();
  });

  // v22: the bridge shares the warm-up's frames (the same movement); every
  // other new variant is drawn nowhere in the library, so it shows none.
  it('shows the glute bridge its own frames', () => {
    expect(visualIdFor({ id: 'glute-bridge', name: 'whatever' })).toBe('glute-bridge');
  });

  it.each([
    ['single-arm-dumbbell-overhead-extension', 'Single-Arm Dumbbell Overhead Extension'],
    ['single-arm-cable-overhead-extension', 'Single-Arm Cable Overhead Extension'],
    ['rope-pushdown', 'Rope Pushdown'],
    ['smith-machine-incline-press', 'Smith Machine Incline Press'],
    ['seated-leg-curl', 'Seated Leg Curl'],
    ['single-leg-press', 'Single-Leg Press'],
    ['concentration-curl', 'Concentration Curl'],
  ])("the v22 variant %s shows no art rather than a sibling's", (id, name) => {
    expect(visualIdFor({ id, name })).toBeNull();
  });

  // Custom exercises match by name against the EN+ES catalog names.
  it.each([
    ['exact ES name', 'Peso muerto convencional', 'deadlift'],
    ['case and accents ignored', 'PESO MUERTO CONVENCIONAL', 'deadlift'],
    ['catalog name inside a longer custom name', 'Peso muerto sumo con pausa', 'sumo-deadlift'],
    ['custom name inside a catalog name', 'Sumo Deadlif', 'sumo-deadlift'],
  ] as const)('%s → %s', (_label, name, expected) => {
    expect(visualIdFor({ id: 'u1-custom', name })).toBe(expected);
  });

  it('falls back to null instead of guessing on short or unknown names', () => {
    expect(visualIdFor({ id: 'u1-custom', name: 'Curl' })).toBeNull();
    expect(visualIdFor({ id: 'u1-custom', name: 'Turkish Get-Up' })).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';

import { badgeDetail, badgeLabel, cueLine } from './badge-copy';

describe('badgeLabel', () => {
  it('resolves a preset cue into the app language whichever language it was stored in', () => {
    expect(badgeLabel('Pausa 1s', 'en')).toBe('1 s pause');
    expect(badgeLabel('1 s pause', 'es')).toBe('Pausa 1s');
    expect(badgeLabel('AGARRE SUPINO', 'en')).toBe('Supinated grip');
  });

  it('leaves a cue the lifter typed as typed', () => {
    expect(badgeLabel('CON PAUSA LARGA', 'en')).toBe('CON PAUSA LARGA');
  });
});

describe('cueLine', () => {
  // The split editor printed a slot's stored strings: "Mismo peso" in an EN app.
  it("puts a slot's cues on one line in the app language", () => {
    expect(cueLine(['Mismo peso', 'Pausa', 'TEMPO 3-1-1'], 'en')).toBe(
      'Same weight · Pause · TEMPO 3-1-1',
    );
    expect(cueLine(['2 s pause'], 'es')).toBe('Pausa 2s');
  });
});

describe('badgeDetail', () => {
  it('spells out a pause whichever language it was stored in', () => {
    expect(badgeDetail('Pausa 2s', 'en')).toBe('Hold the bottom 2 s before pushing');
    expect(badgeDetail('pause', 'es')).toBe('Detente abajo, luego empuja');
  });

  // Metri Home's goblet squat stores the Spanish cue, like every preset cue.
  it('names and spells out the raised heels in both languages', () => {
    expect(badgeLabel('Talones elevados', 'en')).toBe('Heels raised');
    expect(badgeLabel('heels raised', 'es')).toBe('Talones elevados');
    expect(badgeDetail('Talones elevados', 'en')).toBe(
      'Heels on a plate or a wedge: more knee bend, more quads',
    );
    expect(badgeDetail('Heels raised', 'es')).toBe(
      'Talones sobre un disco o una cuña: más flexión de rodilla, más cuádriceps',
    );
  });

  it('has nothing to add to a grip or a typed cue', () => {
    expect(badgeDetail('Agarre supino', 'en')).toBeNull();
    expect(badgeDetail('Tempo 3-1-1', 'en')).toBeNull();
  });
});

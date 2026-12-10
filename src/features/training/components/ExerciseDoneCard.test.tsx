import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { cleanup, fireEvent, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import type { SetLog } from '@/db/schema';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { exerciseDone } from '../exercise-done';
import { ExerciseDoneCard } from './ExerciseDoneCard';

const set = (weightKg: number, reps: number, rir: number | null = 2): SetLog => ({
  id: `s-${weightKg}-${reps}`,
  workoutLogId: 'today',
  exerciseId: 'bench',
  setNumber: 1,
  weightKg,
  reps,
  rpe: null,
  rir,
  isWarmup: false,
  isFailure: false,
  notes: null,
  restBeforeSeconds: null,
  load: null,
  createdAt: new Date(2026, 11, 3),
  updatedAt: null,
});

type Stats = Parameters<typeof exerciseDone>[0];

const stats = (over: Partial<Stats> = {}) =>
  exerciseDone({
    sets: [set(60, 8), set(62.5, 8), set(62.5, 7)],
    planned: 3,
    skipped: new Set(),
    previous: null,
    history: [],
    loadless: false,
    session: { logId: 'today', startedAt: 0 },
    ...over,
  });

const BENCH: ComponentProps<typeof ExerciseDoneCard>['exercise'] = {
  name: 'Bench press',
  visualId: 'barbell-bench-press',
  muscles: null,
  sex: null,
};

const mount = async (props: Partial<ComponentProps<typeof ExerciseDoneCard>> = {}) => {
  const onNext = jest.fn();
  const onAddSet = jest.fn();
  const onShown = jest.fn();
  const view = await renderWithProviders(
    <ExerciseDoneCard
      stats={stats()}
      exercise={BENCH}
      unit="kg"
      next={{ name: 'Back squat' }}
      onNext={onNext}
      onAddSet={onAddSet}
      celebrate={false}
      onShown={onShown}
      {...props}
    />,
  );
  return { onNext, onAddSet, onShown, view };
};

/** The front: one button, its name the whole card in words. */
const front = () => screen.getByRole('button', { name: /^Exercise complete: / });
const turnOver = () => fireEvent.press(front());

describe('ExerciseDoneCard', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setNumberFormat('system');
  });
  afterEach(async () => {
    await cleanup();
  });

  // Owner's call, 2026-12-10: a card moment. The front says it is done, names
  // the exercise and pictures it; the numbers wait on the back.
  it('fronts the card with the exercise done, its name and its still', async () => {
    await mount();
    expect(screen.getByText('Bench press')).toBeTruthy();
    expect(screen.getByTestId('done-art-still')).toBeTruthy();
    expect(screen.queryByTestId('done-art-muscles')).toBeNull();
    expect(screen.queryByLabelText('Sets: 3/3')).toBeNull();
    expect(screen.queryByRole('header', { name: 'Exercise complete' })).toBeNull();
  });

  it('draws the muscles it trains where the exercise has no still', async () => {
    await mount({
      exercise: {
        ...BENCH,
        visualId: null,
        muscles: { primary: ['chest'], secondary: ['triceps'], category: 'chest' },
      },
    });
    expect(screen.getByTestId('done-art-muscles')).toBeTruthy();
    expect(screen.queryByTestId('done-art-still')).toBeNull();
  });

  // A screen reader never has to turn the card: the front's name carries it all.
  it('speaks every number from the front', async () => {
    await mount();
    expect(front().props.accessibilityLabel).toBe(
      'Exercise complete: Bench press. Sets: 3/3. Best set: 62.5 kg × 8. ' +
        'Volume: 1,417.5 kg. Up next: Back squat',
    );
    expect(front().props.accessibilityHint).toBe('Turns the card over to show the stats');
  });

  it('turns over to its sets, top set and volume, and back', async () => {
    await mount();
    await turnOver();
    expect(screen.getByRole('header', { name: 'Exercise complete' })).toBeTruthy();
    expect(screen.getByLabelText('Sets: 3/3')).toBeTruthy();
    expect(screen.getByLabelText('Best set: 62.5 kg × 8')).toBeTruthy();
    expect(screen.getByLabelText('Volume: 1,417.5 kg')).toBeTruthy();
    expect(screen.getByText('Up next: Back squat')).toBeTruthy();
    // The face down is out of reach: no touch, nothing a screen reader lands on.
    expect(screen.queryByRole('button', { name: /^Exercise complete: / })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Turn the card back over' }));
    expect(front()).toBeTruthy();
    expect(screen.queryByLabelText('Sets: 3/3')).toBeNull();
  });

  // No layout jump: both faces share one box, as tall as the taller one.
  it('lays both faces in one box, the back pulled over the front', async () => {
    await mount();
    const back = screen.getByTestId('done-back', { includeHiddenElements: true });
    const frontFace = screen.getByTestId('done-front');
    expect(back.parent).toBe(frontFace.parent);
    expect(StyleSheet.flatten(back.props.style)).toMatchObject({
      width: '100%',
      marginLeft: '-100%',
    });
    expect(StyleSheet.flatten(frontFace.props.style)).toMatchObject({ width: '100%' });
    expect(back.props.pointerEvents).toBe('none');
    expect(back.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('draws the sets as a meter: done, skipped, and extra after the plan', async () => {
    await mount({
      stats: stats({ sets: [set(60, 8), set(60, 8), set(60, 8)], skipped: new Set([1]) }),
    });
    await turnOver();
    expect(screen.getByLabelText('Sets: 3/3')).toBeTruthy();
    // Decoration a screen reader skips: the Sets number says it in words.
    const marks = (kind: string) =>
      screen.getAllByTestId(`done-mark-${kind}`, { includeHiddenElements: true });
    expect(marks('logged')).toHaveLength(2);
    expect(marks('skipped')).toHaveLength(1);
    expect(marks('extra')).toHaveLength(1);
  });

  it('compares with last time in neutral numbers', async () => {
    await mount({
      stats: stats({
        sets: [set(62.5, 8), set(62.5, 8)],
        planned: 2,
        previous: [set(60, 8), set(60, 8)],
      }),
    });
    expect(front().props.accessibilityLabel).toContain('Vs last time: +40 kg · e1RM +4.2 %');
    await turnOver();
    expect(screen.getByText('Vs last time: +40 kg · e1RM +4.2 %')).toBeTruthy();
  });

  it('says nothing of last time when there was none', async () => {
    await mount();
    expect(screen.queryByText(/^Vs last time/, { includeHiddenElements: true })).toBeNull();
    expect(front().props.accessibilityLabel).not.toContain('Vs last time');
  });

  it('counts body weight in reps', async () => {
    await mount({
      stats: stats({
        sets: [set(0, 12, null), set(0, 10, null)],
        planned: 2,
        previous: [set(0, 10, null), set(0, 9, null)],
        loadless: true,
      }),
    });
    await turnOver();
    expect(screen.getByLabelText('Best set: 12 reps')).toBeTruthy();
    expect(screen.getByLabelText('Reps: 22')).toBeTruthy();
    expect(screen.getByText('Vs last time: +3 reps')).toBeTruthy();
  });

  it('names the record the summary will name', async () => {
    const at = (day: number) => new Date(2026, 10, day);
    const past = (logId: string, day: number) => ({
      logId,
      startedAt: at(day).getTime(),
      finishedAt: at(day).getTime(),
      prior: 0,
      sets: [
        {
          weightKg: 60,
          reps: 8,
          rir: 2,
          logged: true,
          open: false,
          n: 10,
          load: null,
          ordinal: 0,
          restBeforeSeconds: null,
          at: at(day).getTime(),
        },
      ],
    });
    await mount({ stats: stats({ history: [past('a', 1), past('b', 8)] }) });
    expect(front().props.accessibilityLabel).toMatch(/New record: Best estimated max · /);
    await turnOver();
    expect(screen.getByText('New record')).toBeTruthy();
    expect(screen.getByText(/Best estimated max · /)).toBeTruthy();
  });

  // Owner's call, 2026-12-10: the ways on never wait for the turn.
  it('goes on from its arrow, or opens one more set, with the front up', async () => {
    const { onNext, onAddSet } = await mount();
    expect(front()).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Next exercise: Back squat' }));
    expect(onNext).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Add a set' }));
    expect(onAddSet).toHaveBeenCalledTimes(1);
  });

  it('keeps the ways on with the back up', async () => {
    const { onNext } = await mount();
    await turnOver();
    await fireEvent.press(screen.getByRole('button', { name: 'Next exercise: Back squat' }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('has no arrow with nothing else open', async () => {
    await mount({ next: null });
    expect(screen.queryByRole('button', { name: /^Next exercise/ })).toBeNull();
    expect(screen.queryByText(/^Up next/, { includeHiddenElements: true })).toBeNull();
  });

  it('waits, its actions disabled, while a set is corrected', async () => {
    const { onNext, onAddSet } = await mount({ locked: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Next exercise: Back squat' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add a set' }));
    expect(onNext).not.toHaveBeenCalled();
    expect(onAddSet).not.toHaveBeenCalled();
  });

  // It scrolls into view only as it lands: a page opened on a done exercise stays put.
  it('asks to be scrolled into view once, and only when it celebrates', async () => {
    const quiet = await mount();
    await fireEvent(screen.getByTestId('exercise-done'), 'layout', {});
    expect(quiet.onShown).not.toHaveBeenCalled();
    await cleanup();
    const landing = await mount({ celebrate: true });
    await fireEvent(screen.getByTestId('exercise-done'), 'layout', {});
    await fireEvent(screen.getByTestId('exercise-done'), 'layout', {});
    expect(landing.onShown).toHaveBeenCalledTimes(1);
  });

  it('speaks Spanish', async () => {
    settings.setLocale('es');
    await mount();
    expect(
      screen.getByRole('button', { name: /^Ejercicio completado: Bench press\. / }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Siguiente ejercicio: Back squat' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Agregar una serie' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Ejercicio completado: / }));
    expect(screen.getByRole('header', { name: 'Ejercicio completado' })).toBeTruthy();
    expect(screen.getByLabelText('Mejor serie: 62.5 kg × 8')).toBeTruthy();
  });
});

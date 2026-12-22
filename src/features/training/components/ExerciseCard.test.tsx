import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, cleanup, fireEvent, renderHook, screen } from '@testing-library/react-native';
import { useRef, useState, type ComponentProps } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { LoadDetail, PlannedSlot, SetLog } from '@/db/schema';
import { SettingKeys, settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { NO_EFFORT } from '../effort-mode';
import type { SuggestionHistory } from '../set-suggestion';
import { useSuggestionSetting } from '../useSuggestionSetting';
import { clearSessionDrafts, type Effort } from '../workout-drafts';
import { ExerciseCard } from './ExerciseCard';
import { SessionControlBar, type FocusedRow, type RowControls } from './SessionControlBar';

jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));
// The sheet's form reports failures through telemetry, whose Sentry import
// starts a timer at load that keeps the Jest worker alive after the run.
jest.mock('@/lib/telemetry', () => ({ captureError: jest.fn() }));
// The sheets' surface (a Modal driven by gestures and the keyboard) is not
// under test, only what they hold: each renders its header (the title, the X
// and the ✓) and its children while visible.
jest.mock('@/components/ui/Sheet', () => jest.requireActual('@/test/sheet-stub'));
jest.mock('@/components/ui/SheetForm', () => jest.requireActual('@/test/sheet-stub'));
jest.mock('@/components/ui/Dialog', () => ({
  DialogProvider: ({ children }: { children: React.ReactNode }) => children,
  useDialog: () => mockDialog,
}));
jest.mock('@/components/ui/Toast', () => ({
  ToastProvider: ({ children }: { children: React.ReactNode }) => children,
  useToast: () => mockToast,
}));
// The card writes through the repos; here they only record what was written.
jest.mock('../session.repo', () => ({
  logSet: (input: unknown) => mockLogSet(input),
  updateSet: (id: string, patch: unknown) => mockUpdateSet(id, patch),
  deleteSet: (id: string) => mockDeleteSet(id),
  skipSnapshotSet: jest.fn(),
  skipSnapshotExercise: jest.fn(),
  applySwap: (input: unknown) => mockApplySwap(input),
  overrideSnapshotLock: (...args: unknown[]) => mockOverrideLock(...args),
}));
jest.mock('../exercises.repo', () => ({
  getExercise: (id: string) => mockLibrary.get(id) ?? null,
  exercisesQuery: () => ({ all: () => [] }),
}));
jest.mock('../exercise-settings.repo', () => ({ upsertExerciseSetting: jest.fn() }));
// The suggestion's history read; each test hands the card the history it needs.
// The finish card's record reads the exercise's rated sessions: none here.
jest.mock('../strength.repo', () => ({
  suggestionHistory: () => mockHistory.current,
  ratedSessionsOf: () => [],
}));
jest.mock('./SessionNotes', () => ({ SessionNotes: () => null }));
jest.mock('./LastTraining', () => ({ LastTraining: () => null }));

const mockHistory: { current: SuggestionHistory } = {
  current: { sessions: [], lastEver: null },
};

// The exercises the card can read (its own and what a swap offers); empty unless a test fills it.
const mockLibrary = new Map<string, object>();
const mockApplySwap = jest.fn();
const mockDialog = { confirm: jest.fn(), show: jest.fn() };
const mockOverrideLock = jest.fn();
const mockToast = { error: jest.fn(), success: jest.fn(), show: jest.fn() };
const mockLogSet = jest.fn((input: unknown) => ({ ...(input as object), id: 'new-set' }));
const mockUpdateSet = jest.fn();
const mockDeleteSet = jest.fn();

const LOG = 'log-card';

const set = (
  id: string,
  n: number,
  weightKg: number,
  load: LoadDetail | null = { kind: 'dumbbell', perHandKg: weightKg, hands: 2 },
): SetLog => ({
  id,
  workoutLogId: LOG,
  exerciseId: 'test-press',
  setNumber: n,
  weightKg,
  reps: 8,
  rpe: null,
  rir: null,
  isWarmup: false,
  isFailure: false,
  notes: null,
  restBeforeSeconds: null,
  load,
  createdAt: new Date(0),
  updatedAt: null,
});

const PLANNED: PlannedSlot = {
  slotId: 'slot-1',
  exerciseId: 'test-press',
  name: 'Test press',
  setGroups: [{ sets: 3, reps: 8 }],
  restSeconds: 90,
  badges: [],
  alternativeExerciseIds: [],
};

type Props = Omit<ComponentProps<typeof ExerciseCard>, 'controlsRef' | 'onFocusRow'>;

/** The card and the screen's docked bar, wired as the workout screen wires them. */
const Session = (props: Props) => {
  const controls = useRef<RowControls>(null);
  const [row, setRow] = useState<FocusedRow | null>(null);
  return (
    <>
      <ExerciseCard {...props} controlsRef={controls} onFocusRow={setRow} />
      {row ? (
        <SessionControlBar
          row={row}
          controlsRef={controls}
          unit={props.unit}
          effortMode={props.effortMode}
        />
      ) : null}
    </>
  );
};

const element = (props: Partial<Props> = {}) => (
  <Session
    workoutLogId={LOG}
    planned={PLANNED}
    sets={[set('s1', 1, 20), set('s2', 2, 22.5)]}
    unit="kg"
    previous={null}
    sessionStartedAt={new Date(0)}
    muscles={new Map()}
    priorShared={0}
    previousWeek={null}
    prefill
    suggest
    effortMode="rir"
    facts={{ equipment: 'dumbbell', unilateral: false }}
    loadSetting={null}
    userId="u1"
    hasNote={false}
    sessionExerciseIds={new Set(['test-press'])}
    guardOrder={(proceed) => proceed()}
    requestEffort={async () => null}
    onSkipped={jest.fn()}
    onLogged={jest.fn()}
    next={null}
    onNext={jest.fn()}
    {...props}
  />
);

const card = async (props: Partial<Props> = {}) => renderWithProviders(element(props));

describe('ExerciseCard', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setNumberFormat('system');
    settings.setDumbbellRack('kg', null);
    mockLogSet.mockClear();
    mockUpdateSet.mockClear();
    mockDeleteSet.mockClear();
    mockDialog.confirm.mockClear();
  });
  afterEach(async () => {
    await cleanup();
    clearSessionDrafts(LOG);
  });

  describe('an optional weight', () => {
    /** Set 1 of an exercise with nothing logged yet: reps typed, the weight left empty. */
    const checkWithoutWeight = async (facts: Props['facts']) => {
      mockToast.error.mockClear();
      await card({ facts, sets: [] });
      await fireEvent.changeText(screen.getByLabelText('Reps'), '10');
      await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
    };

    // A pull-up with nothing added was refused: "Enter the weight before checking the set".
    it.each(['bodyweight', 'band'] as const)('logs an empty %s weight as 0', async (equipment) => {
      await checkWithoutWeight({ equipment, unilateral: false });
      expect(mockLogSet).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 0, reps: 10 }));
      expect(mockToast.error).not.toHaveBeenCalled();
    });

    it('still asks for the weight of a loaded exercise', async () => {
      await checkWithoutWeight({ equipment: 'dumbbell', unilateral: false });
      expect(mockLogSet).not.toHaveBeenCalled();
      expect(mockToast.error).toHaveBeenCalledWith('Enter the weight before checking the set');
    });

    // A screen reader heard "Weight" and nothing said it could stay empty.
    it.each<['bodyweight' | 'band', string]>([
      ['bodyweight', 'Optional. Leave it empty for body weight.'],
      ['band', "Optional. The band's rated weight, if you know it."],
    ])('tells a screen reader a %s weight is optional', async (equipment, hint) => {
      await card({ facts: { equipment, unilateral: false }, sets: [] });
      expect(screen.getByLabelText('Weight (kg)').props.accessibilityHint).toBe(hint);
    });

    it('has no such hint where the weight is needed', async () => {
      await card({ facts: { equipment: 'other', unilateral: false }, sets: [] });
      expect(screen.getByLabelText('Weight (kg)').props.accessibilityHint).toBe(
        'Opens the keyboard to type it',
      );
    });

    // The field says what the sheet will open on: a kit nobody named but the
    // lifter loaded as a bar opens on the plates, not on the keyboard.
    it('says where the sheet opens, from what the exercise was loaded with', async () => {
      const bar: LoadDetail = { kind: 'barbell', barKg: 20, platesKg: [] };
      await card({
        facts: { equipment: 'other', unilateral: false },
        loadSetting: { load: bar } as Props['loadSetting'],
        sets: [],
      });
      expect(screen.getByLabelText('Weight (kg)').props.accessibilityHint).toBe(
        'Opens the plates and pins',
      );
    });
  });

  // Owner's request, 2026-12-21: a gentle line when a set does not add up with last time.
  describe('the effort check', () => {
    const rated = (id: string, n: number, kg: number, rir: number): SetLog => ({
      ...set(id, n, kg),
      rir,
    });
    const previous = {
      logId: 'before',
      finishedAt: new Date(-7 * 86_400_000),
      sets: [rated('p1', 1, 20, 2), rated('p2', 2, 20, 2), rated('p3', 3, 20, 2)],
      otherProgram: false,
      otherPhase: null,
    };

    it('says so under the sets when more was done at no less reserve', async () => {
      await card({ previous, sets: [rated('s1', 1, 22.5, 2)] });
      expect(screen.getByTestId('effort-note')).toBeTruthy();
      expect(
        screen.getByText(/^Set 1 was 22\.5 kg × 8 @ RIR 2, against 20 kg × 8 @ RIR 2 last time\./),
      ).toBeTruthy();
    });

    it('stays quiet on a set that reads true', async () => {
      await card({ previous, sets: [rated('s1', 1, 22.5, 1)] });
      expect(screen.queryByTestId('effort-note')).toBeNull();
    });
  });

  describe('the ± buttons', () => {
    // The field wrote "22,5" while a screen reader heard the draft's "22.5".
    it('speak the stepped weight as the field writes it, in the lifter’s style', async () => {
      settings.setNumberFormat('point-comma');
      settings.setWeightStep(2.5);
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      await card({ facts: { equipment: 'other', unilateral: false }, sets: [] });
      await fireEvent.press(screen.getByRole('button', { name: 'Weight (kg)' }));
      await fireEvent.changeText(screen.getByLabelText('Exact weight'), '20');
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Weight (kg) +2,5' }));
      expect(screen.getByRole('button', { name: 'Weight: 22,5 kg' })).toBeTruthy();
      expect(announce).toHaveBeenLastCalledWith('Weight: 22,5 kg');
      announce.mockRestore();
    });
  });

  describe('the docked bar', () => {
    const bar = () => screen.queryByRole('button', { name: 'Weight (kg) +5' });

    // The row in the card names its set; the bar repeating it cost the dock a line.
    it('drives the live set under no caption of its own', async () => {
      settings.setWeightStep(5);
      await card();
      expect(bar()).toBeTruthy();
      expect(screen.queryByText('Set 3')).toBeNull();
    });

    it('drives a correction, and returns to the live set after', async () => {
      settings.setWeightStep(5);
      await card({ sets: [{ ...set('s1', 1, 20), rir: 2 }, set('s2', 2, 22.5)] });
      expect(screen.getByRole('button', { name: 'Effort: not set' })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Edit set 1' }));
      // The effort the chip shows is the correction's.
      expect(screen.getByRole('button', { name: /^Effort: 2 / })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Stop editing this set' }));
      expect(screen.getByRole('button', { name: 'Effort: not set' })).toBeTruthy();
    });

    // A strip opened on the live set must not go on to drive the correction.
    it('folds an open step strip away when a correction takes focus', async () => {
      settings.setWeightStep(5);
      await card();
      await fireEvent(bar()!, 'longPress');
      expect(screen.getByRole('button', { name: 'Close the steps' })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Edit set 1' }));
      expect(screen.queryByRole('button', { name: 'Close the steps' })).toBeNull();
      expect(bar()).toBeTruthy();
    });

    it('hides on a skipped exercise', async () => {
      await card({ planned: { ...PLANNED, skipped: { at: 0 } } });
      expect(bar()).toBeNull();
    });

    it('hides once every set is settled, and comes back for an extra one', async () => {
      settings.setWeightStep(5);
      await card({ sets: [set('s1', 1, 20), set('s2', 2, 22.5), set('s3', 3, 22.5)] });
      expect(bar()).toBeNull();
      // The finish card's "Add a set" opens the extra row.
      await fireEvent.press(screen.getByRole('button', { name: 'Add a set' }));
      expect(bar()).toBeTruthy();
    });
  });

  describe('a correction', () => {
    /** Set 1 reopened: its row reads "Set 1 · editing" above the live set 3. */
    const correctSet1 = async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Edit set 1' }));
      expect(screen.getByText(/^Set 1 · editing \|/)).toBeTruthy();
    };
    const disabled = (el: { props: { accessibilityState?: { disabled?: boolean } } }) =>
      !!el.props.accessibilityState?.disabled;

    it('is the only row that takes input until it is saved or cancelled', async () => {
      settings.setWeightStep(2.5);
      await card();
      await correctSet1();
      // Rows draw in order: the correction (set 1) first, the live row (set 3) after.
      const [editReps, liveReps] = screen.getAllByLabelText('Reps');
      const [editCheck, liveCheck] = screen.getAllByRole('button', { name: 'Add set' });

      // The correction keeps every control it had.
      expect(disabled(screen.getByRole('button', { name: 'Weight: 20 kg' }))).toBe(false);
      expect(editReps.props.editable).not.toBe(false);
      expect(disabled(editCheck)).toBe(false);
      expect(disabled(screen.getByRole('button', { name: 'Stop editing this set' }))).toBe(false);

      // The live row, the other set's pencil and the exercise's skip and swap do not.
      expect(disabled(screen.getByRole('button', { name: 'Weight: 22.5 kg' }))).toBe(true);
      expect(liveReps.props.editable).toBe(false);
      expect(disabled(liveReps)).toBe(true);
      expect(disabled(liveCheck)).toBe(true);
      expect(disabled(screen.getByRole('button', { name: 'Skip set 3' }))).toBe(true);
      expect(disabled(screen.getByRole('button', { name: 'Edit set 2' }))).toBe(true);
      expect(disabled(screen.getByRole('button', { name: 'Skip exercise' }))).toBe(true);
      expect(disabled(screen.getByRole('button', { name: 'Alternatives' }))).toBe(true);

      // Cancelled, everything takes input again.
      await fireEvent.press(screen.getByRole('button', { name: 'Stop editing this set' }));
      expect(screen.queryByText(/Set 1 · editing/)).toBeNull();
      expect(disabled(screen.getByRole('button', { name: 'Weight: 22.5 kg' }))).toBe(false);
      expect(disabled(screen.getByRole('button', { name: 'Edit set 2' }))).toBe(false);
      expect(screen.getByLabelText('Reps').props.editable).not.toBe(false);
    });

    // The live row's load picker opened the ONE sheet, seeded with and applied
    // to the correction: picking a dumbbell on set 3 rewrote set 1.
    it("never lets the live row's load picker edit it", async () => {
      await card();
      await correctSet1();
      await fireEvent.press(screen.getByRole('button', { name: 'Weight: 22.5 kg' }));
      expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Weight: 20 kg' })).toBeTruthy();
    });

    // Another row's pencil silently dropped the open correction and its draft.
    it('keeps its draft when another logged set is tapped', async () => {
      await card();
      await correctSet1();
      const [editReps] = screen.getAllByLabelText('Reps');
      await fireEvent.changeText(editReps, '12');
      await fireEvent.press(screen.getByRole('button', { name: 'Edit set 2' }));
      expect(screen.getByText(/^Set 1 · editing \|/)).toBeTruthy();
      expect(screen.getAllByLabelText('Reps')[0].props.value).toBe('12');
    });

    it('is what the card controls and the load sheet drive', async () => {
      settings.setWeightStep(2.5);
      await card();
      await correctSet1();
      // ± walks the rack from the correction's 20, not the live row's 22.5.
      await fireEvent.press(screen.getByRole('button', { name: 'Weight (kg) +2.5' }));
      expect(screen.getByRole('button', { name: 'Weight: 22.5 kg', disabled: false })).toBeTruthy();
      // Its own picker opens the sheet on its number, and Apply writes there.
      await fireEvent.press(
        screen.getByRole('button', { name: 'Weight: 22.5 kg', disabled: false }),
      );
      await fireEvent.press(screen.getByRole('button', { name: '25 kg' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      expect(screen.getByRole('button', { name: 'Weight: 25 kg', disabled: false })).toBeTruthy();
      // The live row kept its own number.
      expect(screen.getByRole('button', { name: 'Weight: 22.5 kg', disabled: true })).toBeTruthy();
      await fireEvent.press(screen.getAllByRole('button', { name: 'Add set' })[0]);
      expect(mockUpdateSet).toHaveBeenCalledWith(
        's1',
        expect.objectContaining({ weightKg: 25, reps: 8 }),
      );
      expect(mockLogSet).not.toHaveBeenCalled();
    });

    // A hold on the small trash among the row's inputs was too fine a target.
    it('asks in a dialog naming the set before it deletes', async () => {
      await card();
      await fireEvent.press(screen.getByRole('button', { name: 'Edit set 2' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Delete set 2' }));
      expect(mockDeleteSet).not.toHaveBeenCalled();
      expect(mockDialog.confirm).toHaveBeenCalledTimes(1);
      const asked = mockDialog.confirm.mock.calls[0][0] as {
        title: string;
        message: string;
        confirmLabel: string;
        destructive: boolean;
        onConfirm: () => void;
      };
      expect(asked).toMatchObject({
        title: 'Delete set 2?',
        message:
          'It leaves this session for good and stops counting in your volume, records and progress.',
        confirmLabel: 'Delete set 2',
        destructive: true,
      });
      // The dialog's hold completes: the set goes and the correction closes.
      await act(() => asked.onConfirm());
      expect(mockDeleteSet).toHaveBeenCalledWith('s2');
      expect(screen.queryByText(/Set 2 · editing/)).toBeNull();
    });

    it('locks the extra set and a skipped set’s restore too', async () => {
      await card({
        planned: { ...PLANNED, setGroups: [{ sets: 4, reps: 8 }], skippedSets: [3] },
        sets: [set('s1', 1, 20), set('s2', 2, 22.5), set('s3', 3, 22.5)],
        next: { name: 'Next press' },
      });
      // The plan is settled: the finish card holds the extra set's way in.
      expect(disabled(screen.getByRole('button', { name: 'Add a set' }))).toBe(false);
      await correctSet1();
      expect(disabled(screen.getByRole('button', { name: 'Add a set' }))).toBe(true);
      expect(disabled(screen.getByRole('button', { name: 'Next exercise: Next press' }))).toBe(
        true,
      );
      expect(disabled(screen.getByRole('button', { name: 'Restore set 4' }))).toBe(true);
    });
  });

  // Owner's call, 2026-12-03: the chip strip names the exercise; the page
  // repeats it for a screen reader only.
  describe('a swap', () => {
    const LIB = (id: string, name: string) => ({
      id,
      name,
      category: 'chest',
      primaryMuscles: ['chest'],
      secondaryMuscles: [],
      isCustom: true,
    });
    beforeEach(() => {
      mockApplySwap.mockClear();
      mockLibrary.set('test-press', LIB('test-press', 'Test press'));
      mockLibrary.set('alt-press', LIB('alt-press', 'Alt press'));
    });
    afterEach(() => mockLibrary.clear());
    const pickAlt = async (props: Partial<Props>) => {
      await card({ planned: { ...PLANNED, alternativeExerciseIds: ['alt-press'] }, ...props });
      await fireEvent.press(screen.getByRole('button', { name: 'Alternatives' }));
      await fireEvent.press(screen.getByRole('button', { name: /^Alt press/ }));
    };

    it('asks for how long in a program session', async () => {
      await pickAlt({});
      expect(screen.getByText('Swap to Alt press')).toBeTruthy();
      expect(mockApplySwap).not.toHaveBeenCalled();
    });

    // A free session has no plan beyond today: the scope sheet asked a question with one answer.
    it('swaps for today at once in a free session', async () => {
      await pickAlt({ logOnly: true });
      expect(screen.queryByText('Swap to Alt press')).toBeNull();
      expect(mockApplySwap).toHaveBeenCalledWith(
        expect.objectContaining({
          logId: LOG,
          slotId: 'slot-1',
          exerciseId: 'alt-press',
          scope: { kind: 'session' },
        }),
      );
    });
  });

  describe('its name', () => {
    it('is no title on the page, only a header a screen reader lands on', async () => {
      await card();
      const named = screen.getAllByText('Test press');
      expect(named).toHaveLength(1);
      expect(screen.getByRole('header', { name: 'Test press' })).toBe(named[0]);
      expect(String(named[0].props.className)).toContain('text-transparent');
    });
  });

  // Owner's call, 2026-12-03: the session no longer pages on after an
  // exercise's last set; its finish card closes the page.
  describe('the finish card', () => {
    const ALL_THREE = [set('s1', 1, 20), set('s2', 2, 22.5), set('s3', 3, 22.5)];

    it('closes the page once the plan is settled, in place of the extra set', async () => {
      const onDoneShown = jest.fn();
      await card({ sets: ALL_THREE, next: { name: 'Next press' }, onDoneShown });
      // Opened on an exercise already done: drawn still, the scroll left alone.
      await fireEvent(screen.getByTestId('exercise-done'), 'layout', {});
      expect(onDoneShown).not.toHaveBeenCalled();
      // A card: its front names the exercise and says every number to a
      // screen reader; a tap turns it over to them (owner's call, 2026-12-10).
      const front = screen.getByRole('button', { name: /^Exercise complete: Test press\. / });
      expect(front.props.accessibilityLabel).toContain('Sets: 3/3');
      expect(front.props.accessibilityLabel).toContain('Best set: 2 × 22.5 kg × 8');
      await fireEvent.press(front);
      expect(screen.getByRole('header', { name: 'Exercise complete' })).toBeTruthy();
      expect(screen.getByLabelText('Sets: 3/3')).toBeTruthy();
      expect(screen.getByLabelText('Best set: 2 × 22.5 kg × 8')).toBeTruthy();
      expect(screen.getByText('Up next: Next press')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Extra set' })).toBeNull();
    });

    it('is not there while sets are open', async () => {
      await card({ next: { name: 'Next press' } });
      expect(screen.queryByText('Exercise complete')).toBeNull();
      expect(screen.queryByRole('button', { name: /^Next exercise/ })).toBeNull();
    });

    it('goes on to the next exercise from its arrow', async () => {
      const onNext = jest.fn();
      await card({ sets: ALL_THREE, next: { name: 'Next press' }, onNext });
      await fireEvent.press(screen.getByRole('button', { name: 'Next exercise: Next press' }));
      expect(onNext).toHaveBeenCalledTimes(1);
    });

    it('offers no arrow when nothing else is open', async () => {
      await card({ sets: ALL_THREE, next: null });
      expect(screen.queryByRole('button', { name: /^Next exercise/ })).toBeNull();
      expect(screen.getByRole('button', { name: 'Add a set' })).toBeTruthy();
    });

    it('gives way to an extra row, and comes back once it is dropped', async () => {
      await card({ sets: ALL_THREE });
      await fireEvent.press(screen.getByRole('button', { name: 'Add a set' }));
      expect(screen.queryByText('Exercise complete')).toBeNull();
      expect(screen.getByRole('button', { name: 'Extra set' })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Remove this set' }));
      expect(screen.getByText('Exercise complete')).toBeTruthy();
    });

    it('lands as the last planned set is logged, said with the set', async () => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      const onLogged = jest.fn();
      const view = await card({ onLogged, next: { name: 'Next press' } });
      await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
      expect(onLogged).toHaveBeenCalledWith(expect.objectContaining({ doneCount: 3, stay: false }));
      expect(announce).toHaveBeenLastCalledWith(
        expect.stringMatching(/ Exercise complete: Test press, 3 of 3 sets\.$/),
      );
      // The live query catches up: the page stays and its finish card lands,
      // asking once to be scrolled into view.
      const onDoneShown = jest.fn();
      await view.rerender(
        element({ onLogged, next: { name: 'Next press' }, sets: [...ALL_THREE], onDoneShown }),
      );
      expect(screen.getByText('Exercise complete')).toBeTruthy();
      await fireEvent(screen.getByTestId('exercise-done'), 'layout', {});
      expect(onDoneShown).toHaveBeenCalledTimes(1);
      announce.mockRestore();
    });
  });

  describe('effort', () => {
    // Free mode's "No effort" was dropped to null on the pick: the chip read
    // "not picked" right after the lifter chose none.
    it('keeps a deliberate "No effort" on the chip and logs the set with none', async () => {
      const requestEffort = jest.fn(async (): Promise<Effort | null> => NO_EFFORT);
      await card({ effortMode: 'free', requestEffort });
      await fireEvent.press(screen.getByRole('button', { name: 'Effort: not set' }));
      expect(screen.getByRole('button', { name: 'Effort: none for this set' })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
      expect(mockLogSet).toHaveBeenCalledWith(
        expect.objectContaining({ rir: null, isFailure: false }),
      );
      expect(requestEffort).toHaveBeenCalledTimes(1);
    });

    // The program screen changes the mode live: a "No effort" picked in free
    // mode is no reading once the session asks for one.
    it('never takes "No effort" for the reading a prescription asks for', async () => {
      const planned = { ...PLANNED, setGroups: [{ sets: 3, reps: 8, rirMin: 1, rirMax: 2 }] };
      const requestEffort = jest.fn(async (): Promise<Effort | null> => NO_EFFORT);
      const view = await card({ effortMode: 'free', planned, requestEffort });
      await fireEvent.press(screen.getByRole('button', { name: 'Effort: not set' }));
      expect(screen.getByRole('button', { name: 'Effort: none for this set' })).toBeTruthy();

      requestEffort.mockImplementation(async () => null);
      await view.rerender(element({ effortMode: 'rir', planned, requestEffort }));
      expect(screen.getByRole('button', { name: 'Effort: not set' })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
      // The check asks for the effort; closing the sheet logs nothing.
      expect(requestEffort).toHaveBeenCalledTimes(2);
      expect(mockLogSet).not.toHaveBeenCalled();
    });
  });

  describe('the set suggestion', () => {
    const RIR_2 = { ...PLANNED, setGroups: [{ sets: 3, reps: 8, rirMin: 2, rirMax: 2 }] };

    // A hint, never a fill: with prefill off the row opens empty and Use is the lifter's act.
    it('fills the live row on Use and keeps an effort already picked', async () => {
      const requestEffort = jest.fn(async (): Promise<Effort | null> => ({
        rir: 2,
        failure: false,
      }));
      await card({ planned: RIR_2, prefill: false, requestEffort });
      expect(screen.getByText('≈ 22.5 kg × 8 @ RIR 2 · from set 2 today')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Effort: not set' }));
      await fireEvent.press(screen.getByRole('button', { name: /Fills the set/ }));
      expect(screen.getByRole('button', { name: 'Weight: 22.5 kg' })).toBeTruthy();
      expect(screen.getByLabelText('Reps').props.value).toBe('8');
      await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
      expect(mockLogSet).toHaveBeenCalledWith(
        expect.objectContaining({ weightKg: 22.5, reps: 8, rir: 2, isFailure: false }),
      );
      expect(requestEffort).toHaveBeenCalledTimes(1);
    });

    it('says how to start an exercise never trained', async () => {
      await card({ planned: RIR_2, sets: [] });
      expect(
        screen.getByText('No history yet: start with a weight you could lift about 11 times'),
      ).toBeTruthy();
    });

    it('rides on the live row only, never on a correction', async () => {
      await card({ planned: RIR_2 });
      await fireEvent.press(screen.getByRole('button', { name: 'Edit set 1' }));
      expect(screen.getAllByText(/^≈ /)).toHaveLength(1);
    });

    it('draws the week objective under "Last training" when the plan changed', async () => {
      await card({
        planned: RIR_2,
        previousWeek: { groups: [{ sets: 3, reps: 8, rirMin: 3, rirMax: 3 }], otherPhase: null },
      });
      expect(
        screen.getByText('This week RIR 2 (last week RIR 3): add a little weight'),
      ).toBeTruthy();
    });
  });

  // Owner's call, 2026-12-01: never on a built-in program, a switch (off until turned on)
  // on a custom one. The card is fed the way the workout screen feeds it.
  describe('the suggestion switch', () => {
    const RIR_2 = { ...PLANNED, setGroups: [{ sets: 3, reps: 8, rirMin: 2, rirMax: 2 }] };
    const LAST_WEEK = {
      groups: [{ sets: 3, reps: 8, rirMin: 3, rirMax: 3 }],
      otherPhase: null,
    };

    const Session = ({ templateId }: { templateId: string | null }) =>
      element({
        planned: RIR_2,
        previousWeek: LAST_WEEK,
        suggest: useSuggestionSetting(templateId).enabled,
      });

    const switchOn = async (templateId: string) => {
      const { result } = await renderHook(() => useSuggestionSetting(templateId));
      await act(() => result.current.setEnabled(true));
    };

    /** No hint on any row, and the objective compares the plans without a direction. */
    const expectOff = () => {
      expect(screen.queryAllByText(/^≈ /)).toHaveLength(0);
      expect(screen.getByText('This week RIR 2 (last week RIR 3)')).toBeTruthy();
    };

    beforeEach(() => {
      storage.remove(SettingKeys.setSuggestion);
    });

    it('is off on a custom program until its switch is turned on', async () => {
      await renderWithProviders(<Session templateId="my-program" />);
      expectOff();
    });

    it('hints on a custom program with its switch on', async () => {
      await switchOn('my-program');
      await renderWithProviders(<Session templateId="my-program" />);
      expect(screen.getByText('≈ 22.5 kg × 8 @ RIR 2 · from set 2 today')).toBeTruthy();
      expect(
        screen.getByText('This week RIR 2 (last week RIR 3): add a little weight'),
      ).toBeTruthy();
    });

    it.each(['metri-foundations', 'metri-progression', 'metri-home-3'])(
      'never hints on the built-in %s, whatever is stored',
      async (preset) => {
        storage.set(SettingKeys.setSuggestion, JSON.stringify([preset]));
        await renderWithProviders(<Session templateId={preset} />);
        expectOff();
      },
    );

    it('never hints in a session with no program', async () => {
      await renderWithProviders(<Session templateId={null} />);
      expectOff();
    });
  });

  // Owner's call (2026-12-01): no keyboard in the row for the weight.
  describe('the weight field', () => {
    const BAR = { equipment: 'barbell' as const, unilateral: false };
    const onTwenties: LoadDetail = { kind: 'barbell', barKg: 20, platesKg: [20] };

    it('types a plain weight in the sheet, focused there, and logs it as typed', async () => {
      await card({ facts: { equipment: 'bodyweight', unilateral: false }, sets: [] });
      await fireEvent.press(screen.getByRole('button', { name: 'Weight (kg)' }));
      // The sheet opens on its typed field, the plates under it: typed with a
      // decimal comma, 12.5 is a 10 and a 2.5, and a 5 on top makes 17.5.
      await fireEvent.changeText(screen.getByLabelText('Exact weight'), '12,5');
      await fireEvent.press(screen.getByRole('button', { name: 'Add one 5 kg plate' }));
      expect(screen.getByLabelText('Exact weight').props.value).toBe('17.5');
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      expect(screen.getByRole('button', { name: 'Weight: 17.5 kg' })).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText('Reps'), '10');
      await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
      expect(mockLogSet).toHaveBeenCalledWith(
        expect.objectContaining({ weightKg: 17.5, reps: 10, load: null }),
      );
    });

    // The sheet names it "Exact weight": the check used to snap a typed
    // kettlebell to the half.
    it('logs a kettlebell as typed in the sheet, never snapped', async () => {
      await card({ facts: { equipment: 'kettlebell', unilateral: false }, sets: [] });
      await fireEvent.press(screen.getByRole('button', { name: 'Weight (kg)' }));
      await fireEvent.changeText(screen.getByLabelText('Exact weight'), '13.37');
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
      await fireEvent.changeText(screen.getByLabelText('Reps'), '10');
      await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
      expect(mockLogSet).toHaveBeenCalledWith(
        expect.objectContaining({
          weightKg: 13.37,
          load: { kind: 'dumbbell', perHandKg: 13.37, hands: 1 },
        }),
      );
    });

    it('reads a bar as its kit and the plates on each side, in words', async () => {
      await card({ facts: BAR, sets: [set('b1', 1, 60, onTwenties)] });
      expect(screen.getByRole('button', { name: 'Weight: 60 kg' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Bar · 20 kg' })).toBeTruthy();
      expect(screen.getByText(/^Each side: 20 kg$/)).toBeTruthy();
      // The kit opens the sheet, where the bar is chosen.
      await fireEvent.press(screen.getByRole('button', { name: 'Bar · 20 kg' }));
      expect(screen.getByRole('button', { name: '20 kg', selected: true })).toBeTruthy();
    });

    // The bar's ± change the number in place: no sheet, and the plates follow.
    it('steps from the docked bar without opening anything', async () => {
      settings.setWeightStep(2.5);
      await card({ facts: BAR, sets: [set('b1', 1, 60, onTwenties)] });
      await fireEvent.press(screen.getByRole('button', { name: 'Weight (kg) +2.5' }));
      expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Weight: 65 kg' })).toBeTruthy();
      expect(screen.getByText(/^Each side: 20 \+ 2\.5 kg$/)).toBeTruthy();
    });

    it('re-asks a machine how it is loaded from its kit', async () => {
      const sled: LoadDetail = { kind: 'barbell', barKg: 40, platesKg: [] };
      await card({
        facts: { equipment: 'machine', unilateral: false },
        loadSetting: { load: sled } as Props['loadSetting'],
        sets: [],
      });
      await fireEvent.press(screen.getByRole('button', { name: 'Sled · 40 kg' }));
      expect(screen.getByText('How is this machine loaded?')).toBeTruthy();
    });

    it('names a pair of dumbbells, never doubling the number', async () => {
      await card();
      expect(screen.getByRole('button', { name: 'Weight: 22.5 kg' })).toBeTruthy();
      expect(screen.getByText('Each dumbbell')).toBeTruthy();
      expect(screen.queryByText(/45 kg/)).toBeNull();
    });
  });

  describe('an exact weight', () => {
    /** The live row's picker, the sheet's "Exact weight", Apply. */
    const typeExact = async (from: string, label: string, text: string) => {
      await fireEvent.press(screen.getByRole('button', { name: `Weight: ${from} kg` }));
      await fireEvent.changeText(screen.getByLabelText(label), text);
      await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
    };

    // A rack dumbbell never snaps to the half on the check: the number is real.
    it('logs a dumbbell exactly as typed, to the cent', async () => {
      await card();
      await typeExact('22.5', 'Exact weight per dumbbell', '13.37');
      expect(screen.getByRole('button', { name: 'Weight: 13.37 kg' })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
      expect(mockLogSet).toHaveBeenCalledWith(
        expect.objectContaining({
          weightKg: 13.37,
          load: { kind: 'dumbbell', perHandKg: 13.37, hands: 2 },
        }),
      );
    });

    it('steps from an off-rack dumbbell to the next one on the rack, either way', async () => {
      settings.setWeightStep(2.5);
      await card();
      await typeExact('22.5', 'Exact weight per dumbbell', '13.37');
      await fireEvent.press(screen.getByRole('button', { name: 'Weight (kg) −2.5' }));
      expect(screen.getByRole('button', { name: 'Weight: 12.5 kg' })).toBeTruthy();
      await typeExact('12.5', 'Exact weight per dumbbell', '13.37');
      await fireEvent.press(screen.getByRole('button', { name: 'Weight (kg) +2.5' }));
      expect(screen.getByRole('button', { name: 'Weight: 15 kg' })).toBeTruthy();
    });

    // The per-side snap moved an exact 101.3 (40.65 a side) to 101.5 on the check.
    it('logs a total no plates make as typed, not snapped onto a plate', async () => {
      const plates: LoadDetail = { kind: 'barbell', barKg: 20, platesKg: [20] };
      await card({
        facts: { equipment: 'barbell', unilateral: false },
        sets: [set('b1', 1, 60, plates)],
      });
      await typeExact('60', 'Exact weight', '101.3');
      expect(screen.getByRole('button', { name: 'Weight: 101.3 kg' })).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
      expect(mockLogSet).toHaveBeenCalledWith(
        expect.objectContaining({ weightKg: 101.3, load: null }),
      );
    });

    // A correction opened on the display's quarter (13.25) and re-saved it.
    it('survives a correction that only fixes the reps', async () => {
      await card({ sets: [set('s1', 1, 13.37), set('s2', 2, 22.5)] });
      await fireEvent.press(screen.getByRole('button', { name: 'Edit set 1' }));
      expect(screen.getByRole('button', { name: 'Weight: 13.37 kg' })).toBeTruthy();
      await fireEvent.changeText(screen.getAllByLabelText('Reps')[0], '10');
      await fireEvent.press(screen.getAllByRole('button', { name: 'Add set' })[0]);
      expect(mockUpdateSet).toHaveBeenCalledWith(
        's1',
        expect.objectContaining({ weightKg: 13.37, reps: 10 }),
      );
    });
  });
});

describe('a locked exercise (owner’s call, 2026-12-10)', () => {
  const LUMBAR = { id: 'p1', region: 'lumbar' as const, side: null, startedOn: '2026-12-01' };
  const locks = {
    active: [LUMBAR],
    lockOf: (id: string) => (id === 'test-press' ? { problems: [LUMBAR] } : null),
  };
  type Shown = {
    title: string;
    actions: { label: string; style?: string; onPress?: () => void }[];
  };
  const BODYWEIGHT = { equipment: 'bodyweight' as const, unilateral: false };

  beforeEach(() => {
    settings.setLocale('en');
    mockLogSet.mockClear();
    mockDialog.show.mockClear();
    mockOverrideLock.mockClear();
  });
  afterEach(async () => {
    await cleanup();
    clearSessionDrafts(LOG);
  });

  const logTen = async () => {
    await fireEvent.changeText(screen.getByLabelText('Reps'), '10');
    await fireEvent.press(screen.getByRole('button', { name: 'Add set' }));
  };

  it('says so on its page and asks before the set is logged; held, it logs and keeps the choice', async () => {
    await card({ facts: BODYWEIGHT, sets: [], locks });
    expect(screen.getByText('Loads a problem you reported: Lower back')).toBeTruthy();
    await logTen();
    expect(mockLogSet).not.toHaveBeenCalled();
    const shown = mockDialog.show.mock.calls.at(-1)?.[0] as Shown;
    expect(shown.title).toBe('Test press loads a problem area');
    expect(shown.actions.map((a) => [a.label, a.style])).toEqual([
      ['Swap it', 'confirm'],
      ['Do it anyway', 'destructive'],
      ['Cancel', 'cancel'],
    ]);
    // The destructive action is the dialog's hold (`InjuryWarning.test.tsx` holds it).
    await act(async () => shown.actions[1].onPress?.());
    expect(mockOverrideLock).toHaveBeenCalledWith(LOG, 'slot-1', 'test-press');
    expect(mockLogSet).toHaveBeenCalledWith(expect.objectContaining({ reps: 10 }));
  });

  it('logs at once once "Do it anyway" was held for it today', async () => {
    await card({
      facts: BODYWEIGHT,
      sets: [],
      locks,
      planned: { ...PLANNED, lockOverride: { at: 1, exerciseId: 'test-press' } },
    });
    expect(screen.getByText('You chose to do it anyway today.')).toBeTruthy();
    await logTen();
    expect(mockDialog.show).not.toHaveBeenCalled();
    expect(mockLogSet).toHaveBeenCalledTimes(1);
  });

  it('asks again for a variant swapped in: the choice was for the other exercise', async () => {
    await card({
      facts: BODYWEIGHT,
      sets: [],
      locks,
      planned: { ...PLANNED, lockOverride: { at: 1, exerciseId: 'another-press' } },
    });
    await logTen();
    expect(mockDialog.show).toHaveBeenCalledTimes(1);
    expect(mockLogSet).not.toHaveBeenCalled();
  });

  it('asks nothing of an exercise no problem locks', async () => {
    await card({ facts: BODYWEIGHT, sets: [] });
    expect(screen.queryByText(/Loads a problem you reported/)).toBeNull();
    await logTen();
    expect(mockDialog.show).not.toHaveBeenCalled();
    expect(mockLogSet).toHaveBeenCalledTimes(1);
  });
});

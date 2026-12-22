import { useMemo, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Text, View } from 'react-native';

import { useOpenKey, useSaveForm } from '@/components/form';
import { ChipRow, SHEET_GUTTER, Sheet, SheetForm } from '@/components/ui';
import { LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import type { Equipment } from '@/db/schema';
import { useT } from '@/i18n';
import { formatNumber, parseDecimal } from '@/lib/numbers';
import type { Units } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { addRackExtra, dumbbellRack, removeRackExtra, saveRackLadder } from '../dumbbell-rack';
import { rungOf } from '../ladder';
import {
  loadModesFor,
  rackWeights,
  stackPlates,
  unitToKg,
  type LoadDetail,
  type LoadMode,
  type StackDetail,
} from '../load';
import {
  capExactText,
  capTypedText,
  exactLoad,
  exactMode,
  exactValue,
  loosePlatesOffered,
  machineText,
  parseJumpTexts,
  platesOfTyped,
  seedLoadSheet,
  sheetPins,
  sheetRack,
  typedFromPlates,
  typedMode,
  untouchedStack,
  type LoadSheetValues,
} from '../load-sheet';
import { plainNumberTitle } from '../load-summary';
import {
  addPlate,
  barsFor,
  barInUnit,
  barLabel,
  equivalentIn,
  plateOptions,
  platesToSide,
  removePlate,
  totalFromSide,
} from '../plate-math';
import { BarbellLoadForm } from './load/BarbellLoadForm';
import { DumbbellLoadForm } from './load/DumbbellLoadForm';
import { ExactWeightField, type ExactCopy } from './load/ExactWeightField';
import { LoadSectionLabel } from './load/LoadSectionLabel';
import { MachineLoadForm } from './load/MachineLoadForm';
import { PlateBadgeRow } from './load/PlateBadgeRow';

type LoadApply = {
  /**
   * The row's new number (display unit: a total, or ONE dumbbell) and how it
   * was built (kg, null for a plain number). Null leaves the row as it was: an
   * untouched open, or a stack described before any pin is picked.
   */
  row: { weightText: string; load: LoadDetail | null } | null;
  /** What to remember on the exercise (seeds the next open); null when nothing changed. */
  save: LoadDetail | null;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  unit: Units;
  /** The row's current weight draft (display unit). */
  initialWeight: string;
  /** The row's own detail, else the exercise's last-used config (kg). */
  initialLoad: LoadDetail | null;
  equipment: Equipment | null;
  /**
   * How many dumbbells a set of this exercise moves (`defaultHands`): one on a
   * unilateral lift or one held in both hands, else a pair. The exercise's
   * fact — the sheet never asks, and the number it takes is always ONE.
   */
  hands: 1 | 2;
  /** The mode to open in when the equipment offers several (the machine chooser). */
  preferMode?: LoadMode;
  onApply: (result: LoadApply) => void;
};

const num = parseDecimal;

/**
 * Half the screen and the whole of it (owner's call, 2026-12-03: "like a new
 * dedicated screen"). Plates, pins or a rack run past half on a phone, so the
 * sheet rises FULL (`openFull`) and its chevron takes it down to half; a typed
 * mode's field and total fit half and open small, riding the keyboard.
 */
const LOAD_STOPS = ['50%', '100%'];

/**
 * The weight sheet, shaped by how the exercise is loaded: a bar takes plates
 * per side (and remembers which bar; a plate-loaded machine types its base
 * instead), a stack takes a base + increment and offers the pins as badges,
 * dumbbells take ONE dumbbell off the gym's rack. Where it picks (plates, pins,
 * the rack), "Exact weight" above the picks takes a number straight in for
 * this set (`exactLoad`). Where the number is typed (`typedMode`: body weight's
 * added load, a band, a kettlebell, a plain total) that field IS the number,
 * focused as the sheet opens, with the plates (or the bells) under it as the
 * other way to it — the row's weight field opens this sheet in every mode and
 * never raises a keyboard itself. The sheet works in the DISPLAY unit end to
 * end (see plate-math) and converts once at Apply; an open that leaves every
 * field as it was → Apply returns the row's text as-is.
 *
 * Laid out for the fewest taps (owner's call, 2026-12-10): Cancel and Apply
 * are the header's X and ✓; under the header, never scrolled away, the total
 * the set will log and the exact weight; then the sheet's own scroll holds the
 * picks, every one laid out (no "Show more"), and under them the base the
 * picks go on — the bar, the sled, the stack's base and plate, the rack —
 * which changes least. Open, pick, ✓.
 */
export const WeightCalculatorSheet = ({ visible, onClose, ...props }: Props) => {
  // The sheet stays mounted between opens; the form inside starts over on
  // every open — otherwise it reopened on the first row's numbers.
  const openKey = useOpenKey(visible);
  return (
    <Sheet visible={visible} onClose={onClose} snapPoints={LOAD_STOPS} openFull>
      <LoadSheetForm key={openKey} onClose={onClose} {...props} />
    </Sheet>
  );
};

const LoadSheetForm = ({
  onClose,
  unit,
  initialWeight,
  initialLoad,
  equipment,
  hands,
  preferMode,
  onApply,
}: Omit<Props, 'visible'>) => {
  const t = useT();
  const nf = useNumberFormat();
  const [savedRack] = useState(() => dumbbellRack(unit));
  // The odd dumbbells are written the moment they are added or removed (the
  // gym's fact, kept even if the sheet is cancelled); this is the open sheet's copy.
  const [extras, setExtras] = useState<readonly number[]>(() => savedRack.extras ?? []);
  const [seed] = useState(() =>
    seedLoadSheet({ unit, initialWeight, initialLoad, equipment, preferMode, rack: savedRack }),
  );
  /** A machine marked as plates carries its sled weight where a bar would go. */
  const plateMachine = equipment === 'machine';

  // `isDirty` is "the lifter changed something": a field put back where it
  // opened (a plate added then removed, the chosen chip tapped again) is no
  // change, so Apply hands back the row's text verbatim — a total the sheet
  // cannot split (below the bar, not a number) must not come back as the bar
  // weight — and nothing is saved on the exercise.
  const form = useSaveForm<LoadSheetValues>({
    kind: 'create',
    defaultValues: seed,
    onSave: (values) => {
      // The rack is the gym's, not the exercise's: a device setting, written here.
      const typedRack = sheetRack(values);
      if (form.isDirty && values.mode === 'dumbbell' && typedRack.step > 0 && rackChanged(values))
        saveRackLadder(unit, typedRack);
      onApply(build(values));
      onClose();
    },
  });
  const v = useWatch({ control: form.control }) as LoadSheetValues;
  const set =
    <K extends keyof LoadSheetValues>(key: K) =>
    (value: LoadSheetValues[K]) =>
      form.setValue(key, value as never, { shouldDirty: true });

  /* ── Exact weight ────────────────────────────────────────────────────── */
  // Typed instead of picked, where the mode picks (plates, a stack, rack
  // dumbbells). The last one touched wins: typing clears the picks, and a pick
  // clears the number, so the sheet never holds two weights at once.
  const exactIn = exactMode(v.mode, equipment);
  const exact = exactIn ? exactValue(v.exactText) : null;
  /**
   * A pick (a plate, a pin, a dumbbell): the typed weight gives way to it. A
   * pin or a dumbbell tapped again comes back empty (null, '') and leaves the
   * sheet with neither: Apply then waits for a dumbbell, and a described stack
   * saves the machine and leaves the row as it was.
   */
  const pick =
    <K extends keyof LoadSheetValues>(key: K) =>
    (value: LoadSheetValues[K]) => {
      set(key)(value);
      set('exactText')('');
    };
  const onExactText = (text: string) => {
    if (!exactIn) return;
    const next = capExactText(text, exactIn, unit);
    set('exactText')(next);
    if (next.trim() === '') return;
    if (exactIn === 'dumbbell') set('perHandText')('');
    else if (exactIn === 'machine') set('step')(null);
    else set('plates')([]);
  };

  /* ── Plates ──────────────────────────────────────────────────────────── */
  const bar = barsFor(unit).find((b) => b.id === v.barId) ?? barsFor(unit)[0];
  const sledWeight = num(v.sledText) ?? 0;
  const baseWeight = plateMachine ? sledWeight : barInUnit(bar, unit);
  const side = platesToSide(v.plates);
  const barbellTotal = totalFromSide(side, baseWeight, plateMachine ? v.sides : 2);
  const barItems = useMemo(
    () =>
      barsFor(unit).map((b) => ({
        value: b.id,
        label: b.kg === 0 ? t('training.barNone') : `${barLabel(b, unit, nf.style)} ${unit}`,
      })),
    [t, unit, nf.style],
  );
  // From the live value, not the render's: two quick taps must both land.
  const onAddPlate = (p: number) => pick('plates')(addPlate(form.getValues('plates'), p));
  const onRemovePlate = (p: number) => pick('plates')(removePlate(form.getValues('plates'), p));

  /* ── Stack ───────────────────────────────────────────────────────────── */
  const base = num(v.baseText) ?? 0;
  const inc = num(v.incText) ?? 0;
  const pins = sheetPins(v, unit, untouchedStack(v, seed, initialLoad));
  const machineTotal = v.step != null ? (pins[v.step] ?? 0) : 0;
  // A described stack is worth keeping before any pin is picked: Apply then
  // saves the machine, and the row's field picks the pin from it next.
  const stackOnly = v.mode === 'machine' && inc > 0 && v.step == null && exact == null;

  /* ── Dumbbell ────────────────────────────────────────────────────────── */
  // The number is ONE dumbbell, and so is what the sheet shows: a pair is
  // counted twice in volume, never asked about nor doubled here.
  const perHand = num(v.perHandText);
  // A kettlebell shares the mode (one weight, typed) but is no dumbbell to name.
  const dumbbells = v.mode === 'dumbbell' && equipment !== 'kettlebell';
  const editedRack = sheetRack(v);
  // A rack mid-edit (no step yet) keeps showing the saved one rather than nothing.
  const rack = editedRack.step > 0 ? editedRack : savedRack;
  const weights = rackWeights({ ...rack, extras }, unit);
  // An odd dumbbell joins the rack at once and is the one picked: the lifter
  // just named the dumbbell in hand. One the rack already holds is only picked.
  const addExtra = (weight: number) => {
    if (rungOf(weights, weight) == null) setExtras(addRackExtra(unit, weight));
    pick('perHandText')(formatNumber(weight));
  };
  const removeExtra = (weight: number) => {
    setExtras(removeRackExtra(unit, weight));
    // The dumbbell in hand just left the rack: pick again (or type it as an
    // exact weight), or Apply would log a pick the rack no longer holds.
    if (perHand != null && Math.abs(perHand - weight) <= 0.01) set('perHandText')('');
  };
  /* ── A typed number ──────────────────────────────────────────────────── */
  // The field is the number and the plates (or the bells) its other way in:
  // typing shows the plates that make it, a plate tap writes their sum.
  const typed = typedMode(v.mode, equipment);
  // The keyboard comes up only for the mode the sheet opened in.
  const focusTyped = typedMode(seed.mode, equipment) && v.mode === seed.mode;
  const loose = loosePlatesOffered(v.mode, equipment);
  const onPlainText = (text: string) => {
    const next = capTypedText(text, 'none', unit);
    set('plainText')(next);
    set('loosePlates')(platesOfTyped(next, unit));
  };
  // From the live value, not the render's: two quick taps must both land.
  const setLoose = (plates: number[]) => {
    set('loosePlates')(plates);
    set('plainText')(typedFromPlates(plates));
  };
  const onAddLoose = (p: number) => setLoose(addPlate(form.getValues('loosePlates'), p));
  const onRemoveLoose = (p: number) => setLoose(removePlate(form.getValues('loosePlates'), p));
  const onBellText = (text: string) => set('perHandText')(capTypedText(text, 'dumbbell', unit));
  const looseCounts = new Map(stackPlates(v.loosePlates).map(({ plate, count }) => [plate, count]));

  const rackChanged = (values: LoadSheetValues): boolean =>
    values.rackStartText !== seed.rackStartText ||
    values.rackStepText !== seed.rackStepText ||
    JSON.stringify(values.rackJumps) !== JSON.stringify(seed.rackJumps);

  const total =
    exact ??
    (v.mode === 'barbell'
      ? barbellTotal
      : v.mode === 'machine'
        ? machineTotal
        : v.mode === 'dumbbell'
          ? (perHand ?? 0)
          : (num(v.plainText) ?? 0));

  // Every mode but the plain number must leave with a complete picture: that
  // picture is what the sheet saves, a half-described stack saves nothing. An
  // exact weight is complete on its own.
  const canApply =
    exact != null ||
    (v.mode === 'dumbbell' ? perHand != null : v.mode === 'machine' ? inc > 0 : true);

  const build = (values: LoadSheetValues): LoadApply => {
    if (!form.isDirty) return { row: null, save: null };
    // Typed, the exact weight is what the row logs — once, to the cent — with
    // the picture the picks would have drawn only where they can draw it.
    const typed = exactIn ? exactValue(values.exactText) : null;
    const exactRow = (load: LoadDetail | null) => ({ weightText: formatNumber(typed ?? 0), load });
    if (values.mode === 'barbell') {
      const barKg = plateMachine ? unitToKg(sledWeight, unit) : bar.kg;
      const onePost = plateMachine && values.sides === 1 ? { sides: 1 as const } : {};
      if (typed != null) {
        const load = exactLoad({
          mode: 'barbell',
          value: typed,
          unit,
          hands,
          base: { weight: baseWeight, kg: barKg, sides: plateMachine ? values.sides : 2 },
        });
        // The bar (or sled) is remembered either way; plates only when they make the total.
        const save: LoadDetail = load ?? { kind: 'barbell', barKg, platesKg: [], ...onePost };
        return { row: exactRow(load), save };
      }
      const load: LoadDetail = {
        kind: 'barbell',
        barKg,
        platesKg: values.plates.map((p) => unitToKg(p, unit)),
        ...onePost,
      };
      return { row: { weightText: String(barbellTotal), load }, save: load };
    }
    if (values.mode === 'machine') {
      const jumps = parseJumpTexts(values.jumps).map((j) => ({
        fromKg: unitToKg(j.from, unit),
        incrementKg: unitToKg(j.step, unit),
      }));
      // An untouched stack saves as it was: its fields are rounded in the other unit.
      const kept = untouchedStack(values, seed, initialLoad);
      const load: StackDetail = kept
        ? { ...kept, steps: values.step ?? 0 }
        : {
            kind: 'machine',
            baseKg: unitToKg(base, unit),
            incrementKg: unitToKg(inc, unit),
            steps: values.step ?? 0,
            ...(jumps.length ? { jumps } : {}),
          };
      if (typed != null) {
        // On a pin it keeps the pin; a stack described here is saved either way.
        const described = inc > 0 ? load : null;
        const pin = exactLoad({
          mode: 'machine',
          value: typed,
          unit,
          hands,
          stack: described ? { pins, detail: described } : null,
        });
        return { row: exactRow(pin), save: described ? (pin ?? described) : null };
      }
      return values.step == null
        ? { row: null, save: load }
        : { row: { weightText: String(machineTotal), load }, save: load };
    }
    if (values.mode === 'dumbbell') {
      // One dumbbell either way; a typed one is never added to the rack.
      if (typed != null) {
        const load = exactLoad({ mode: 'dumbbell', value: typed, unit, hands });
        return { row: exactRow(load), save: load };
      }
      const kg = unitToKg(perHand ?? 0, unit);
      const load: LoadDetail = { kind: 'dumbbell', perHandKg: kg, hands };
      return { row: { weightText: String(perHand ?? ''), load }, save: load };
    }
    // Typed: the row keeps machine text, whatever separator the field took.
    return { row: { weightText: machineText(values.plainText), load: null }, save: null };
  };

  const modes = loadModesFor(equipment, initialLoad);
  const modeLabel: Record<LoadMode, string> = {
    barbell: plateMachine ? t('load.machinePlates') : t('load.kindBarbell'),
    machine: plateMachine ? t('load.machineStack') : t('load.kindMachine'),
    dumbbell: t('load.kindDumbbell'),
    none: t('load.kindNone'),
  };
  const modeItems = modes.map((value) => ({ value, label: modeLabel[value] }));

  // A number of its own, not a total: what is added to body weight, a band's rating.
  const plainTitle = plainNumberTitle(equipment, t);
  const title = dumbbells
    ? t('load.dumbbellTitle')
    : v.mode === 'none' && plainTitle
      ? plainTitle
      : t('training.calculatorTitle');
  // One field per mode: beside the picks the exact weight, in a typed mode the number itself.
  const fieldCopy: ExactCopy | null =
    exactIn ??
    (v.mode === 'none'
      ? equipment === 'bodyweight'
        ? 'added'
        : equipment === 'band'
          ? 'band'
          : 'plain'
      : typed
        ? 'typedPick'
        : null);
  const field = exactIn
    ? { value: v.exactText, onChange: onExactText }
    : v.mode === 'none'
      ? { value: v.plainText, onChange: onPlainText }
      : { value: v.perHandText, onChange: onBellText };

  return (
    <>
      {/* Under the header, never scrolled away: what the set will log, and the
          number typed straight in. */}
      <View style={{ paddingHorizontal: SHEET_GUTTER }} className="pb-1">
        {/* A choice of how it is loaded only where the kit leaves it open. */}
        {modes.length > 1 ? (
          <>
            <Text className={`mb-4 ${LEAD_TEXT}`}>{t('load.sheetHint')}</Text>
            <LoadSectionLabel
              label={plateMachine ? t('load.machineKindTitle') : t('load.kind')}
              first
            />
            <ChipRow items={modeItems} value={v.mode} onChange={set('mode')} bleed={SHEET_GUTTER} />
          </>
        ) : null}

        <View
          className={[
            'rounded-field bg-ink-800 px-4 py-3',
            modes.length > 1 ? 'mt-4' : 'mt-1',
          ].join(' ')}
        >
          <View className="flex-row items-baseline justify-between">
            <Text className="min-w-0 flex-1 pr-3 text-sm text-ink-300">
              {dumbbells
                ? hands === 2
                  ? t('load.eachDumbbell')
                  : t('load.perHand')
                : v.mode === 'dumbbell'
                  ? t('training.weight')
                  : v.mode === 'none' && plainTitle
                    ? plainTitle
                    : t('training.total')}
            </Text>
            <Text className="shrink-0 text-2xl font-sans-bold tabular-nums text-ink-50">
              {nf.num(total)} {unit}
            </Text>
          </View>
          <Text className={`mt-0.5 text-right ${META_TEXT}`}>
            {t('training.totalEquivalent', {
              value: equivalentIn(total, unit),
              unit: unit === 'kg' ? 'lb' : 'kg',
            })}
          </Text>
          {v.mode !== 'none' ? (
            <Text className="mt-1.5 text-xs text-ink-300">{t('load.savedHint')}</Text>
          ) : null}
        </View>

        {/* Above the picks, never focused on open: picking stays the fast path.
            A typed mode's number, focused: the keyboard is its fast path, and
            the keyboard's "done" applies. Keyed by mode, so a switch starts it over. */}
        {fieldCopy ? (
          <ExactWeightField
            key={v.mode}
            copy={fieldCopy}
            unit={unit}
            value={field.value}
            onChange={field.onChange}
            focusOnOpen={focusTyped}
            onSubmit={
              typed
                ? () => {
                    if (canApply) form.submit();
                  }
                : undefined
            }
          />
        ) : null}
      </View>

      {/* The sheet's own scroll, to its bottom edge: the picks, every one laid
          out, then the base they go on, which changes least. */}
      <SheetForm
        title={title}
        onApply={() => form.submit()}
        applyLabel={stackOnly ? t('load.saveStack') : t('training.applyWeight')}
        applyDisabled={!canApply || !form.canSave}
        // Built one-handed between sets: the ✓ sits where the thumb is
        // (owner's request, 2026-12-21), not across the header.
        applyAt="thumb"
        dirty={form.isDirty}
      >
        {v.mode === 'barbell' ? (
          <BarbellLoadForm
            unit={unit}
            barItems={barItems}
            barId={v.barId}
            onBar={set('barId')}
            base={plateMachine ? { text: v.sledText, onText: set('sledText') } : undefined}
            sides={plateMachine ? { value: v.sides, onChange: set('sides') } : undefined}
            hasBar={bar.kg > 0}
            plates={v.plates}
            onAddPlate={onAddPlate}
            onRemovePlate={onRemovePlate}
          />
        ) : null}

        {v.mode === 'machine' ? (
          <MachineLoadForm
            unit={unit}
            baseText={v.baseText}
            onBaseText={set('baseText')}
            incText={v.incText}
            onIncText={(text) => {
              set('incText')(text);
              set('step')(null);
            }}
            jumps={v.jumps}
            onJumps={(next) => {
              set('jumps')(next);
              set('step')(null);
            }}
            pins={pins}
            step={v.step}
            onPick={pick('step')}
          />
        ) : null}

        {v.mode === 'dumbbell' ? (
          <DumbbellLoadForm
            unit={unit}
            perHandText={v.perHandText}
            onPerHandText={pick('perHandText')}
            weights={weights}
            typed={equipment !== 'dumbbell'}
            missing={perHand == null && exact == null}
            rack={{
              startText: v.rackStartText,
              onStartText: set('rackStartText'),
              stepText: v.rackStepText,
              onStepText: set('rackStepText'),
              jumps: v.rackJumps,
              onJumps: set('rackJumps'),
            }}
            extras={{ weights: extras, onAdd: addExtra, onRemove: removeExtra }}
          />
        ) : null}

        {loose ? (
          <>
            {/* The unit once, here: the plates carry only their numbers. */}
            <LoadSectionLabel label={`${t('load.loosePlates')} · ${unit}`} />
            <PlateBadgeRow
              options={plateOptions(unit)}
              counts={looseCounts}
              unit={unit}
              onAdd={onAddLoose}
              onRemove={onRemoveLoose}
            />
          </>
        ) : null}
      </SheetForm>
    </>
  );
};

import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  ReduceMotion,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Line, Polygon } from 'react-native-svg';

import { CheckIcon, ChevronRightIcon, FlipIcon, PlusIcon, StarIcon } from '@/components/icons';
import { Button, StatRow } from '@/components/ui';
import {
  CARD_TITLE,
  CONTROL_FONT_SCALE,
  ITEM_TITLE,
  LABEL_TEXT,
  LEAD_TEXT,
  META_TEXT,
  SECTION_TITLE,
  VALUE_TEXT,
} from '@/components/ui/typography';
import type { Sex } from '@/db/schema';
import { useT } from '@/i18n';
import type { Units } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import { doneArt } from '../done-card-art';
import type { DoneMark, ExerciseDone } from '../exercise-done';
import type { VisualId } from '../exercise-visuals';
import { isPair } from '../load';
import type { ExerciseMuscles } from '../muscle-load';
import { fromKgHalf } from '../progression';
import { recordReason, setText, signedNumber, signedPercent } from '../summary-copy';
import { BodyMap } from './BodyMap';
import { exerciseStill } from './ExerciseFrames';

/** The card rising into place, the seal, then the split drawn in: under a second. */
const ENTER_MS = 280;
const SEAL_DELAY_MS = 120;
const SEAL_MS = 240;
const SPLIT_DELAY_MS = 160;
const SPLIT_MS = 320;
/** The turn: under half a second, easing in and out like a card turned by hand. */
const FLIP_MS = 460;
/** Depth for the turn (dp): enough to read as a card in space, not a squeeze. */
const PERSPECTIVE = 1200;
/** How far the card shrinks at its edge-on moment, as if lifted off the page to turn. */
const FLIP_LIFT = 0.05;
/**
 * The meter on the back, on the turn's progress: the first set starts filling
 * as the back comes up (half way), the last one `METER_SPREAD` later, and each
 * fills over `METER_FILL` — the whole meter full as the turn lands.
 */
const METER_START = 0.5;
const METER_SPREAD = 0.3;
const METER_FILL = 0.2;
/** The art window's height: the still, or a figure at `FIGURE_SCALE` (its 400 dp body). */
const ART_HEIGHT = 160;
const FIGURE_SCALE = 0.4;

// Decoration only: with reduce motion on, each lands at once (`ReduceMotion.System`),
// so the turn becomes a cut. Timing all the way, never a spring.
const EASE_OUT = Easing.out(Easing.cubic);
const enterCard = FadeInDown.duration(ENTER_MS).easing(EASE_OUT).reduceMotion(ReduceMotion.System);
const enterSeal = ZoomIn.delay(SEAL_DELAY_MS)
  .duration(SEAL_MS)
  .easing(EASE_OUT)
  .reduceMotion(ReduceMotion.System);
const enterSplit = FadeIn.delay(SPLIT_DELAY_MS)
  .duration(SPLIT_MS)
  .reduceMotion(ReduceMotion.System);
const TURN = {
  duration: FLIP_MS,
  easing: Easing.inOut(Easing.cubic),
  reduceMotion: ReduceMotion.System,
};

/** A filled bar for a set done (extra ones too), a hollow red one for a skipped set. */
const MARK_CLASS: Record<DoneMark, string> = {
  logged: 'bg-brand',
  extra: 'bg-brand',
  skipped: 'border border-red-400',
  open: 'bg-ink-700',
};

/** Both faces wear one frame, so they read as the two sides of one card. */
const FACE = 'flex-1 overflow-hidden rounded-card border border-brand/40 bg-ink-800';

/**
 * One face's turn on ONE progress (0 = the front up, 1 = the back): the front
 * turns from 0° to 180°, the back from −180° to 0°, and each is drawn only on
 * its own half, so the swap happens edge-on and nothing relies on a hidden
 * back face (which Android does not always honour). At rest — 0 or 1, with
 * nothing running — the face up sits flat and whole.
 */
const useFaceStyle = (turn: SharedValue<number>, face: 'front' | 'back') =>
  useAnimatedStyle(() => {
    const p = turn.value;
    const up = face === 'front' ? p < 0.5 : p >= 0.5;
    const angle = face === 'front' ? p * 180 : p * 180 - 180;
    return {
      opacity: up ? 1 : 0,
      transform: [
        { perspective: PERSPECTIVE },
        { rotateY: `${angle}deg` },
        { scale: 1 - FLIP_LIFT * Math.sin(p * Math.PI) },
      ],
    };
  });

/** One set of the meter: it fills from the left as the back turns up, one after another. */
const MeterMark = ({
  mark,
  index,
  count,
  turn,
}: {
  mark: DoneMark;
  index: number;
  count: number;
  turn: SharedValue<number>;
}) => {
  const fill = useAnimatedStyle(() => {
    const start = METER_START + (METER_SPREAD * index) / Math.max(1, count);
    const shown = Math.min(1, Math.max(0, (turn.value - start) / METER_FILL));
    return { transform: [{ scaleX: mark === 'open' ? 1 : shown }] };
  });
  return (
    <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-700">
      <Animated.View
        testID={`done-mark-${mark}`}
        style={[{ transformOrigin: 'left' }, fill]}
        className={`h-full rounded-full ${MARK_CLASS[mark]}`}
      />
    </View>
  );
};

/**
 * The front's split: the corner above the diagonal tinted in the brand, and a
 * line from the bottom-left corner to the top-right one. Drawn in the card's
 * own box through a stretched view box, so nothing is measured; the stroke
 * keeps its width however the card is shaped.
 */
const DiagonalSplit = ({ brand }: { brand: string }) => (
  <Svg
    width="100%"
    height="100%"
    viewBox="0 0 100 100"
    preserveAspectRatio="none"
    style={StyleSheet.absoluteFill}
  >
    <Polygon points="0,0 100,0 0,100" fill={brand} fillOpacity={0.08} />
    <Line
      x1="0"
      y1="100"
      x2="100"
      y2="0"
      stroke={brand}
      strokeOpacity={0.6}
      strokeWidth={1.5}
      vectorEffect="non-scaling-stroke"
    />
  </Svg>
);

/** One number of the back: its name over it, the value shrinking to its third rather than clipping. */
const Cell = ({ label, value }: { label: string; value: string }) => (
  <View accessible accessibilityLabel={`${label}: ${value}`} className="min-w-0 flex-1">
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.75}
      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
      className={LABEL_TEXT}
    >
      {label}
    </Text>
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.6}
      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
      className={`mt-1 text-lg tabular-nums ${VALUE_TEXT}`}
    >
      {value}
    </Text>
  </View>
);

/** What the front pictures: the exercise's name, its art and what draws it. */
type DoneExercise = {
  name: string;
  /** Its frames (`visualIdFor`): the card shows the middle pose. Null: its muscles instead. */
  visualId: VisualId | null;
  /** What it trains (the screen's `muscleIndex` entry), for the figure. */
  muscles: ExerciseMuscles | null;
  /** The lifter's, for the figure (the library draws two); unknown draws the default. */
  sex: Sex | null;
};

type Props = {
  stats: ExerciseDone;
  exercise: DoneExercise;
  unit: Units;
  /** The exercise the session heads for next (`sessionNext`), or null when nothing is open. */
  next: { name: string } | null;
  onNext: () => void;
  /** One more set on this exercise: an extra row opens under the plan. */
  onAddSet: () => void;
  /**
   * The plan was settled while the lifter watched (not a page opened on an
   * exercise already done): the card plays its entrance. At rest it is drawn
   * whole either way — every entrance is an `entering` animation, which leaves
   * the view in place if it never runs.
   */
  celebrate: boolean;
  /** Called once, on its first layout, when it celebrates: the screen scrolls it into view. */
  onShown?: () => void;
  /** A set of the exercise is open for a correction: the card waits, its actions disabled. */
  locked?: boolean;
};

/**
 * The finish of an exercise as a CARD MOMENT (owner's calls, 2026-12-03: "a
 * bit like a game, and useful"; 2026-12-10: a collectible card). Once its plan
 * is settled the session stays on the exercise and this card closes its page.
 * Its FRONT says only that it is done — a seal in the corner and the words —
 * with the exercise's name and its art (the middle pose of its frames, else a
 * figure of the muscles it trains), over a split: the corner above a diagonal
 * tinted, the line running from corner to corner, from the turn-over mark to
 * the seal. A tap turns it over (a turn on the Y axis, timing only, the face
 * swapped edge-on; a cut under reduce motion) to the BACK: the sets as a
 * meter filling as it lands, the sets against the plan, the top set, the
 * volume (reps on body weight), the record the summary will name, the change
 * against "Last training" in neutral numbers and what comes next; a tap there
 * turns it back. Both faces share one box as tall as the taller, so turning it
 * never moves the page. Under the card, on either face, the two ways on: "Add
 * a set" opens an extra row here, and "Next exercise", the screen's one lime
 * action, pages to where the session heads (`sessionNext`). A screen reader
 * hears the front as one button whose name carries every number, so nothing
 * needs turning to be read. The rest timer keeps running in the dock meanwhile.
 * The design is our own (owner): no game's card art or layout is copied.
 */
export const ExerciseDoneCard = ({
  stats,
  exercise,
  unit,
  next,
  onNext,
  onAddSet,
  celebrate,
  onShown,
  locked = false,
}: Props) => {
  const t = useT();
  const { num, style } = useNumberFormat();
  const theme = useTheme();
  const { brand, brandContrast, muted } = theme;
  const shown = useRef(false);
  const { best, vsLast, record } = stats;
  // Body weight with nothing added moves no volume: the card counts reps instead.
  const byReps = stats.volumeKg <= 0;

  // The turn: state says which face is up (touch and screen readers follow it
  // at once), the shared value draws the way there.
  const [flipped, setFlipped] = useState(false);
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.value = withTiming(flipped ? 1 : 0, TURN);
  }, [flipped, turn]);
  const frontStyle = useFaceStyle(turn, 'front');
  const backStyle = useFaceStyle(turn, 'back');

  const bestText = !best
    ? '—'
    : best.weightKg > 0
      ? `${isPair(best.load) ? '2 × ' : ''}${setText(best, unit, style)}`
      : t('exerciseDone.reps', { n: best.reps });
  const change = vsLast
    ? [
        byReps && vsLast.volumeDeltaKg === 0
          ? t('exerciseDone.reps', { n: signedNumber(vsLast.repsDelta, style) })
          : `${signedNumber(fromKgHalf(vsLast.volumeDeltaKg, unit), style)} ${unit}`,
        vsLast.e1rmGain != null
          ? t('training.summaryE1rm', { pct: signedPercent(vsLast.e1rmGain, style) })
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : null;
  const setsText = `${num(stats.logged)}/${num(stats.planned)}`;
  const volumeLabel = t(byReps ? 'training.reps' : 'training.summaryVolume');
  const volumeText = byReps ? num(stats.reps) : `${num(fromKgHalf(stats.volumeKg, unit))} ${unit}`;
  const recordText = record ? recordReason(record, unit, t, style) : null;

  // The front, spoken: everything the back shows, so a screen reader never turns it.
  const frontLabel = [
    `${t('exerciseDone.title')}: ${exercise.name}`,
    `${t('exerciseDone.sets')}: ${setsText}`,
    `${t('exerciseDone.best')}: ${bestText}`,
    `${volumeLabel}: ${volumeText}`,
    recordText ? `${t('exerciseDone.record')}: ${recordText}` : null,
    change ? t('exerciseDone.vsLast', { change }) : null,
    next ? t('exerciseDone.upNext', { name: next.name }) : null,
  ]
    .filter(Boolean)
    .join('. ');

  const art = doneArt(exercise.visualId, exercise.muscles, theme);
  // The face down is out of reach: no touch, nothing a screen reader lands on.
  const faceProps = (up: boolean) =>
    ({
      collapsable: false,
      pointerEvents: up ? 'auto' : 'none',
      accessibilityElementsHidden: !up,
      importantForAccessibility: up ? 'auto' : 'no-hide-descendants',
    }) as const;

  return (
    <Animated.View
      testID="exercise-done"
      entering={celebrate ? enterCard : undefined}
      onLayout={() => {
        if (!celebrate || shown.current) return;
        shown.current = true;
        onShown?.();
      }}
      className="mt-3"
    >
      {/* Both faces in ONE box: a row of two full-width faces, the back pulled
       * over the front by a −100 % margin, so the box is as tall as the taller
       * face and both stretch to it — measured by layout, never by us. */}
      <View className="flex-row">
        <Animated.View
          testID="done-front"
          {...faceProps(!flipped)}
          style={[{ width: '100%' }, frontStyle]}
          className="shrink-0"
        >
          <Pressable
            onPress={() => setFlipped(true)}
            accessibilityRole="button"
            accessibilityLabel={frontLabel}
            accessibilityHint={t('exerciseDone.showStats')}
            className={FACE}
          >
            <Animated.View
              entering={celebrate ? enterSplit : undefined}
              pointerEvents="none"
              className="absolute inset-0"
            >
              <DiagonalSplit brand={brand} />
            </Animated.View>
            <View className="flex-1 p-4">
              {/* The name, and the seal where the diagonal ends. */}
              <View className="flex-row items-start gap-3">
                <Text numberOfLines={2} className={`min-w-0 flex-1 ${SECTION_TITLE}`}>
                  {exercise.name}
                </Text>
                <Animated.View
                  entering={celebrate ? enterSeal : undefined}
                  className="h-9 w-9 items-center justify-center rounded-full bg-brand"
                >
                  <CheckIcon color={brandContrast} size={20} strokeWidth={2.5} />
                </Animated.View>
              </View>
              <View
                style={{ minHeight: ART_HEIGHT }}
                className="my-3 flex-1 items-center justify-center"
              >
                {art.kind === 'still' ? (
                  <Image
                    testID="done-art-still"
                    source={exerciseStill(art.visualId)}
                    style={{ width: '100%', height: ART_HEIGHT }}
                    resizeMode="contain"
                  />
                ) : (
                  <View testID="done-art-muscles">
                    <BodyMap
                      fills={art.fills}
                      side={art.side}
                      sex={exercise.sex}
                      scale={FIGURE_SCALE}
                    />
                  </View>
                )}
              </View>
              {/* The turn-over mark where the diagonal starts, and the words. */}
              <View className="flex-row items-center gap-2">
                <View className="h-7 w-7 items-center justify-center rounded-full border border-ink-600 bg-ink-900">
                  <FlipIcon color={muted} size={14} />
                </View>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                  className="min-w-0 flex-1 text-right font-mono-medium text-xs uppercase tracking-wider text-accent"
                >
                  {t('exerciseDone.title')}
                </Text>
              </View>
            </View>
          </Pressable>
        </Animated.View>

        <Animated.View
          testID="done-back"
          {...faceProps(flipped)}
          style={[{ width: '100%', marginLeft: '-100%' }, backStyle]}
          className="shrink-0"
        >
          {/* A tap anywhere turns it back; its numbers stay single stops for a
           * screen reader, with the turn as a button of its own. */}
          <Pressable onPress={() => setFlipped(false)} accessible={false} className={`${FACE} p-4`}>
            <View className="flex-row items-center gap-3">
              <View className="h-7 w-7 items-center justify-center rounded-full bg-brand">
                <CheckIcon color={brandContrast} size={16} strokeWidth={2.5} />
              </View>
              <View className="min-w-0 flex-1">
                <Text accessibilityRole="header" className={CARD_TITLE}>
                  {t('exerciseDone.title')}
                </Text>
                <Text numberOfLines={1} className={META_TEXT}>
                  {exercise.name}
                </Text>
              </View>
              <Pressable
                onPress={() => setFlipped(false)}
                accessibilityRole="button"
                accessibilityLabel={t('exerciseDone.showFront')}
                className="-m-1.5 h-11 w-11 items-center justify-center rounded-full"
              >
                <FlipIcon color={muted} size={18} />
              </Pressable>
            </View>

            {/* The sets as a meter: decoration, since the Sets number says it in words. */}
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              className="mt-4 flex-row gap-1"
            >
              {stats.marks.map((mark, i) => (
                <MeterMark key={i} mark={mark} index={i} count={stats.marks.length} turn={turn} />
              ))}
            </View>

            <StatRow className="mt-4">
              <Cell label={t('exerciseDone.sets')} value={setsText} />
              <Cell label={t('exerciseDone.best')} value={bestText} />
              <Cell label={volumeLabel} value={volumeText} />
            </StatRow>

            {recordText ? (
              <View className="mt-4 flex-row items-center gap-2">
                <StarIcon color={brand} size={14} />
                <Text className={`min-w-0 flex-1 ${LEAD_TEXT}`}>
                  <Text className={ITEM_TITLE}>{t('exerciseDone.record')}</Text>
                  {` · ${recordText}`}
                </Text>
              </View>
            ) : null}
            {change ? (
              <Text className={`mt-3 ${LEAD_TEXT}`}>{t('exerciseDone.vsLast', { change })}</Text>
            ) : null}
            {next ? (
              <Text numberOfLines={1} className={`mt-3 ${META_TEXT}`}>
                {t('exerciseDone.upNext', { name: next.name })}
              </Text>
            ) : null}
          </Pressable>
        </Animated.View>
      </View>

      {/* The ways on, under the card whichever face is up. */}
      <View className="mt-3 flex-row gap-2">
        <View className="flex-1">
          <Button
            variant="brandSoft"
            label={t('exerciseDone.addSet')}
            leftIcon={<PlusIcon color={brand} size={16} />}
            onPress={onAddSet}
            disabled={locked}
          />
        </View>
        {next ? (
          <Pressable
            onPress={onNext}
            disabled={locked}
            accessibilityRole="button"
            accessibilityLabel={t('exerciseDone.nextLabel', { name: next.name })}
            accessibilityState={{ disabled: locked }}
            className={[
              'min-h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-field bg-brand px-4 py-2.5 active:opacity-90',
              locked ? 'opacity-50' : '',
            ].join(' ')}
          >
            <Text
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className="shrink text-center text-sm font-sans-semibold text-brandContrast"
            >
              {t('exerciseDone.next')}
            </Text>
            <ChevronRightIcon color={brandContrast} size={18} />
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
};

import { Pressable, Text, View } from 'react-native';

import { FlameIcon, NoneIcon } from '@/components/icons';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import type { EffortMode } from '@/db/schema';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { effortBand, isNoEffort, rirText, type EffortBand } from '../effort-mode';
import { effortChipLabel } from '../session-a11y';
import type { Effort } from '../workout-drafts';

type Props = {
  /** The effort on the row the docked bar drives (the live row or a correction). */
  effort: Effort | null;
  /** That row's prescription measures effort: the empty chip is tinted to say so. */
  wantsEffort: boolean;
  /** How the session reads effort (`effortModeFor`): the notation the chip speaks. */
  effortMode: EffortMode;
  /** Opens the effort sheet. */
  onPress: () => void;
};

/**
 * The chip's ONE width, in every mode and language (owner): the ± pairs beside it
 * share what it leaves, and a chip sized by its words ("Moderada", "Al fallo")
 * squeezed them on every pick. Room for "5+", the bars and a shrunk "ESFUERZO".
 */
export const EFFORT_CHIP_WIDTH = 52;

/** Simple mode's bands as bars, hardest fullest: easy one, moderate two, hard three. */
const BAND_BARS: Record<Exclude<EffortBand, 'failure'>, number> = { easy: 1, moderate: 2, hard: 3 };
/** Rising like a signal, in dp: shape says the level, so colour is never alone. */
const BAR_HEIGHTS = [6, 10, 14];

const Bars = ({ filled }: { filled: number }) => (
  <View testID="effort-bars" className="flex-row items-end gap-0.5">
    {BAR_HEIGHTS.map((height, i) => (
      <View
        key={height}
        style={{ height }}
        className={['w-1 rounded-sm', i < filled ? 'bg-brand' : 'bg-ink-600'].join(' ')}
      />
    ))}
  </View>
);

/**
 * What the chip draws under its legend: the flame alone for failure, simple
 * mode's bars, a reserve as its number (1–4, 5+), free mode's deliberate "no
 * effort" as ⊘ — and a dash while nothing is picked.
 */
const EffortValue = ({ effort, mode }: { effort: Effort | null; mode: EffortMode }) => {
  const { danger, muted } = useTheme();
  const none = isNoEffort(effort);
  if (!effort || (none && mode !== 'free'))
    return (
      <Text
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className="text-base font-sans-bold leading-5 text-ink-400"
      >
        –
      </Text>
    );
  if (none)
    return (
      <View testID="effort-none">
        <NoneIcon color={muted} size={15} />
      </View>
    );
  if (effort.failure)
    return (
      <View testID="effort-failure">
        <FlameIcon color={danger} size={16} />
      </View>
    );
  const band = mode === 'simple' ? effortBand({ rir: effort.rir, isFailure: false }) : null;
  if (band && band !== 'failure') return <Bars filled={BAND_BARS[band]} />;
  return (
    <Text
      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
      className="text-base font-sans-bold leading-5 tabular-nums text-brand"
    >
      {rirText(effort.rir ?? 0)}
    </Text>
  );
};

/**
 * The effort pick in the session's docked bar (`SessionControlBar`), beside
 * the ± pairs, on two lines at a fixed width (`EFFORT_CHIP_WIDTH`): a tiny legend naming the
 * scale (RIR; EFFORT in simple mode, shrinking to fit in Spanish) over the
 * value. As tall as the ± pairs; named with the whole phrase it holds
 * ("Effort: 2 in reserve", `effortChipLabel`).
 */
export const EffortChip = ({ effort, wantsEffort, effortMode, onPress }: Props) => {
  const t = useT();
  // Free mode's "no effort" is an answer too: the chip is tinted as picked.
  const picked = !!effort && (effortMode === 'free' || !isNoEffort(effort));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={effortChipLabel(effort, t, effortMode)}
      accessibilityHint={t('training.effortTitle')}
      style={{ width: EFFORT_CHIP_WIDTH }}
      className={[
        'min-h-11 items-center justify-center rounded-field border px-1 py-1',
        picked
          ? effort?.failure
            ? 'border-red-400/50 bg-red-500/15'
            : 'border-brand/40 bg-brand/10'
          : wantsEffort
            ? 'border-brand/25 bg-ink-800'
            : 'border-ink-700 bg-ink-800',
      ].join(' ')}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className="font-mono-medium text-xs uppercase leading-4 tracking-wider text-ink-300"
      >
        {effortMode === 'simple' ? t('training.effortShort') : 'RIR'}
      </Text>
      <View className="min-h-5 items-center justify-center">
        <EffortValue effort={effort} mode={effortMode} />
      </View>
    </Pressable>
  );
};

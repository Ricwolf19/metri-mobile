import { Pressable, Text, View } from 'react-native';

import { CheckIcon, SkipIcon, TrashIcon, XIcon } from '@/components/icons';
import { ScrollRow } from '@/components/ui';
import { useT } from '@/i18n';
import type { Units } from '@/lib/storage';
import { useTheme } from '@/theme/theme-context';

import type { LoadSummary } from '../load-summary';
import type { RowDraft } from '../workout-drafts';
import { LoadPickerField } from './LoadPickerField';
import { LoadSummaryLine } from './LoadSummaryLine';
import { SetInput } from './SetInput';
import { SetSuggestionLine, type SuggestionLine } from './SetSuggestionLine';

type Props = {
  label: string;
  legend: string | null;
  draft: RowDraft;
  unit: Units;
  onChange: (patch: Partial<RowDraft>) => void;
  onConfirm: () => void;
  /**
   * The load sheet, on this row's draft: the weight field opens it in every
   * mode (no keyboard in the row for the weight), and so does a bar's or a
   * cable's kit.
   */
  onOpenLoad: () => void;
  /**
   * The weight is typed rather than picked (the load added to body weight, a
   * band, a kettlebell, a plain total): the sheet opens on its field, keyboard
   * up. Only what the field says it opens changes.
   */
  typed?: boolean;
  /** What the number is loaded on and what makes it up (`loadSummary`). */
  summary?: LoadSummary | null;
  /** A machine's kit re-asks how it is loaded (plates per side, one post, stack). */
  onChangeKind?: () => void;
  onRemove?: () => void;
  /** What the X does here, for screen readers: drop an extra row, or stop a correction. */
  removeLabel?: string;
  /** Mark this planned set as missed and move on (the card confirms first). */
  onSkip?: () => void;
  /** "Skip set 2", for screen readers. */
  skipLabel?: string;
  /**
   * A correction only: the trash where the live row keeps Skip set. A tap; the
   * card asks in a dialog, whose full-size hold deletes (a hold on a glyph
   * among inputs was too small).
   */
  onDelete?: () => void;
  /** "Delete set 2", for screen readers. */
  deleteLabel?: string;
  /**
   * Another set of the exercise is open for a correction: this row stays in
   * view, dimmed, and none of its controls take input until that correction
   * is saved or cancelled.
   */
  locked?: boolean;
  /**
   * The live row's set suggestion (`suggestSet`): while the program's switch
   * is on, present on every live row — a value with Use, or how to start — and
   * on none while it is off, so the row keeps its height from set to set;
   * never on a correction.
   */
  suggestion?: SuggestionLine | null;
  /** Read with the weight field, where an empty weight logs as 0 (body weight, a band). */
  weightHint?: string;
};

/**
 * Around a header glyph: a 44 dp target whose margins give back what it takes
 * beyond the header's one text line — into the row's top padding (`pt-2.5`)
 * and the gap under the header (`mb-2.5`), never past the row or onto the
 * line below — so the fields never move.
 */
const CORNER = '-my-2.5 h-11 w-11 shrink-0 items-center justify-center rounded-full';

/**
 * The set being filled. The header is ONE uppercase mono line ("SET 1 | 12
 * REPS @ FAILURE") that scrolls sideways rather than wrapping or clipping, and
 * its top-right corner holds what takes the set out of the plan, as glyphs:
 * Skip on the live row ("Skip set 2"), the trash and the X that stops a
 * correction, the X that drops an extra row — one place for all of them
 * (owner's call, 2026-12-01: the labelled Skip set between the data and the
 * check cluttered the line the thumb works on). On the live row the
 * suggestion follows — a hint the lifter takes with Use, never a fill. Then
 * the two number fields, full width, the unit or REPS in its own box — reps on
 * the left, the load on the right (owner's request, 2026-12-21): the
 * weight is never typed here but opens the load sheet in every mode, the
 * docked bar's ± step it in place. Last, the load summary (`LoadSummaryLine`:
 * the kit as a labelled control, the plates on each side in words) and the
 * check, 44 dp, at the same height in every mode. No placeholders: the header
 * names the target, and a grey number in an empty field read as one already
 * typed. The ± / effort controls are the session's docked bar
 * (`SessionControlBar`), driving this row.
 */
export const ActiveSetRow = ({
  label,
  legend,
  draft,
  unit,
  onChange,
  onConfirm,
  onOpenLoad,
  typed = false,
  summary = null,
  onChangeKind,
  onRemove,
  removeLabel,
  onSkip,
  skipLabel,
  onDelete,
  deleteLabel,
  locked = false,
  suggestion = null,
  weightHint,
}: Props) => {
  const t = useT();
  const { brandContrast, muted, danger } = useTheme();
  const kitPress =
    summary?.action === 'kind'
      ? onChangeKind
      : summary?.action === 'sheet'
        ? onOpenLoad
        : undefined;

  return (
    // Dims as a whole while locked, so it stays a view of its own (docs/ui.md:
    // a dimming view that Fabric re-hosts can crash the mount).
    <View
      collapsable={false}
      className={[
        'rounded-field border border-brand/40 bg-ink-850 px-3 pb-2 pt-2.5',
        locked ? 'opacity-40' : '',
      ].join(' ')}
    >
      <View className="mb-2.5 flex-row items-center">
        <View className="min-w-0 flex-1">
          <ScrollRow className="items-center pr-2" surface="sunken">
            <Text
              numberOfLines={1}
              className="font-mono-medium text-xs uppercase leading-4 tracking-wider text-brand"
            >
              {label}
              {legend ? ` | ${legend}` : ''}
            </Text>
          </ScrollRow>
        </View>
        {onSkip ? (
          <Pressable
            onPress={onSkip}
            disabled={locked}
            accessibilityRole="button"
            accessibilityLabel={skipLabel ?? t('training.skipSet')}
            className={`${CORNER} active:bg-ink-700`}
          >
            <SkipIcon color={muted} size={18} />
          </Pressable>
        ) : null}
        {onDelete ? (
          <Pressable
            onPress={onDelete}
            disabled={locked}
            accessibilityRole="button"
            accessibilityLabel={deleteLabel}
            className={`${CORNER} active:bg-red-500/15`}
          >
            <TrashIcon color={danger} size={18} />
          </Pressable>
        ) : null}
        {onRemove ? (
          <Pressable
            onPress={onRemove}
            disabled={locked}
            accessibilityRole="button"
            accessibilityLabel={removeLabel ?? t('training.removeSet')}
            className={`${CORNER} active:bg-ink-700`}
          >
            <XIcon color={muted} size={16} />
          </Pressable>
        ) : null}
      </View>
      {suggestion ? (
        <SetSuggestionLine
          {...suggestion}
          unit={unit}
          disabled={locked}
          // The total is the truth: `side` re-derives from it, and the effort is never touched.
          onFill={({ weight, reps }) => onChange({ weight, reps, side: undefined })}
        />
      ) : null}
      <View className="flex-row items-center gap-2">
        {/* Reps on the left, the load on the right (owner's request, 2026-12-21):
            the count is what is typed after every set, the load mostly carries
            over. The dock's pairs follow the same order. */}
        <View className="flex-1">
          <SetInput
            value={draft.reps}
            onChangeText={(reps) => onChange({ reps })}
            disabled={locked}
            unitLabel={t('training.repsShort')}
            keyboardType="number-pad"
            maxLength={3}
            accessibilityLabel={t('training.reps')}
          />
        </View>
        <View className="flex-1">
          <LoadPickerField
            value={draft.weight}
            unitLabel={unit}
            onPress={onOpenLoad}
            disabled={locked}
            hint={weightHint ?? t(typed ? 'training.typeWeightHint' : 'training.pickLoadHint')}
          />
        </View>
      </View>
      <View className="mt-2 flex-row items-start gap-2">
        {summary ? (
          <LoadSummaryLine summary={summary} onPress={kitPress} disabled={locked} />
        ) : (
          <View className="flex-1" />
        )}
        <Pressable
          onPress={onConfirm}
          disabled={locked}
          accessibilityRole="button"
          accessibilityLabel={t('training.addSet')}
          className="h-11 w-11 shrink-0 items-center justify-center rounded-field bg-brand"
        >
          <CheckIcon color={brandContrast} size={20} />
        </Pressable>
      </View>
    </View>
  );
};

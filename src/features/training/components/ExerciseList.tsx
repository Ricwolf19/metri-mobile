import { useLiveQuery } from '@/db/useLiveQuery';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import {
  Card,
  ChipRow,
  EmptyState,
  Input,
  PressableScale,
  SCREEN_GUTTER,
  useSheetBleed,
  SHEET_END,
} from '@/components/ui';
import { CARD_TITLE, META_TEXT } from '@/components/ui/typography';
import type { Equipment, Exercise } from '@/db/schema';
import { ExerciseDocButton } from '@/features/training/components/ExerciseDocButton';
import { exercisesQuery } from '@/features/training/exercises.repo';
import { LockTag } from '@/features/training/injuries/components/LockTag';
import { useInjuryLocks } from '@/features/training/injuries/useInjuryLocks';
import { EQUIPMENT_KEY, exerciseDisplayName } from '@/features/training/labels';
import {
  MUSCLE_HEADS,
  exerciseHeads,
  muscleHeadKey,
  type MuscleHead,
} from '@/features/training/muscles';
import { KIT_FILTERS, matchesFilters } from '@/features/training/exercise-filters';
import { useI18n, useT } from '@/i18n';
import { FRESH_LIST } from '@/lib/fresh-list';

/** Sentinel for the unfiltered chip — `undefined` cannot be a chip value. */
const ALL = '__all__';

type Props = {
  userId: string;
  onPick: (exercise: Exercise) => void;
  /** Rendered between the filters and the list (e.g. the picker's "New exercise" button). */
  above?: React.ReactNode;
  /** Trailing slot per row (e.g. a delete chip for custom exercises). */
  trailing?: (exercise: Exercise) => React.ReactNode;
  /** Icon at the row's right edge. */
  rowIcon?: React.ReactNode;
  /** Shows the standard book affordance per row (technique guide / history). */
  showDoc?: boolean;
  /** Ids left out of the list (a live session's own exercises). */
  exclude?: ReadonlySet<string>;
  /**
   * Inside a `<Sheet fill>`, as its last child: it fills the sheet and runs
   * through the sheet's bottom safe area to the physical edge, the last row
   * padded clear of the navigation bar (`sheet-bottom.tsx`).
   */
  inSheet?: boolean;
};

const Gap = () => <View className="h-2" />;

/**
 * Searchable list of catalog + own custom exercises (picker and library),
 * filtered by the muscle it trains — the same vocabulary the body map and the
 * split badges use, so "quads" means the same thing everywhere — and by the kit
 * it takes (`KIT_FILTERS`), so a home lifter sees only what they can do.
 *
 * It IS its own scroller: the search and the muscle chips stay put above a
 * virtualized `FlashList` (the library is ~100 rows and growing; mounted
 * whole inside a ScrollView it built every card on open). So it must sit in a
 * bounded parent — a non-scroll `Screen`, or a `<Sheet fill>` with `inSheet`:
 * a content-sized sheet has no height to give it, and it collapsed to nothing.
 */
export const ExerciseList = ({
  userId,
  onPick,
  above,
  trailing,
  rowIcon,
  showDoc,
  exclude,
  inSheet = false,
}: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const [search, setSearch] = useState('');
  const [head, setHead] = useState<MuscleHead | undefined>();
  // A home lifter sees only what their kit can do.
  const [kit, setKit] = useState<Equipment | undefined>();
  const { data: exercises } = useLiveQuery(exercisesQuery(userId), [userId]);
  // An exercise that loads a problem the lifter reported says so (owner's call, 2026-12-10).
  const locks = useInjuryLocks(userId);
  const { inset: bleed } = useSheetBleed(inSheet);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter(
      (e) =>
        !exclude?.has(e.id) &&
        matchesFilters(e, head, kit) &&
        (!q || exerciseDisplayName(e, locale).toLowerCase().includes(q)),
    );
  }, [exercises, search, head, kit, locale, exclude]);

  // A new word, muscle or kit is a new list: it starts at its first rows, wherever the last one was
  // scrolled to. It holds only with the list's own anchoring off (`FRESH_LIST`).
  const list = useRef<FlashListRef<Exercise>>(null);
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [search, head, kit]);

  return (
    <View style={bleed ? { flex: 1, marginBottom: -bleed } : { flex: 1 }}>
      <Input
        value={search}
        onChangeText={setSearch}
        search={t('editor.searchExercises')}
        autoCapitalize="none"
        autoCorrect={false}
      />

      <View className="mt-3">
        {/* Every host pads it px-5: a non-scroll screen's content, the add sheet's body. */}
        <ChipRow
          items={[
            { value: ALL, label: t('common.all') },
            ...MUSCLE_HEADS.map((h) => ({ value: h, label: t(muscleHeadKey(h)) })),
          ]}
          value={head ?? ALL}
          onChange={(v) => setHead(v === ALL ? undefined : (v as MuscleHead))}
          bleed={SCREEN_GUTTER}
          accessibilityLabel={t('editor.filterMuscle')}
        />
      </View>

      <View className="mt-2">
        <ChipRow
          items={[
            { value: ALL, label: t('common.all') },
            ...KIT_FILTERS.map((k) => ({ value: k, label: t(EQUIPMENT_KEY[k]) })),
          ]}
          value={kit ?? ALL}
          onChange={(v) => setKit(v === ALL ? undefined : (v as Equipment))}
          bleed={SCREEN_GUTTER}
          accessibilityLabel={t('editor.filterKit')}
        />
      </View>

      <FlashList
        ref={list}
        data={filtered}
        maintainVisibleContentPosition={FRESH_LIST}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        // Android 12+'s stretch overscroll catches the next touch while it
        // relaxes: a tap on a row right after the list hit its end went to the
        // list. The same as the screens and sheets around it (`Screen`, `ScrollArea`).
        overScrollMode="never"
        contentContainerStyle={{ paddingBottom: (inSheet ? SHEET_END : 40) + bleed }}
        ListHeaderComponent={
          <>
            {above}
            <View className="h-4" />
          </>
        }
        ListEmptyComponent={<EmptyState hint={t('editor.noMatches')} />}
        ItemSeparatorComponent={Gap}
        renderItem={({ item: e }) => {
          const lock = locks.lockOf(e.id);
          return (
            <PressableScale onPress={() => onPick(e)}>
              <Card className="flex-row items-center py-3">
                <View className="min-w-0 flex-1">
                  <Text className={CARD_TITLE} numberOfLines={2}>
                    {exerciseDisplayName(e, locale)}
                  </Text>
                  <Text className={`mt-0.5 ${META_TEXT}`} numberOfLines={1}>
                    {exerciseHeads(e)
                      .slice(0, 3)
                      .map((h) => t(muscleHeadKey(h)))
                      .join(' · ')}
                    {e.isCustom ? ` · ${t('editor.custom')}` : ''}
                  </Text>
                  {lock ? <LockTag lock={lock} className="mt-1" /> : null}
                </View>
                {showDoc ? <ExerciseDocButton exerciseId={e.id} /> : null}
                {trailing?.(e)}
                {rowIcon}
              </Card>
            </PressableScale>
          );
        }}
      />
    </View>
  );
};

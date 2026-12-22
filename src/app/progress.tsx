import { FlashList } from '@shopify/flash-list';
import { Redirect, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CompareIcon, GalleryIcon, PlusIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  BlockingOverlay,
  ChipRow,
  EmptyState,
  IconButton,
  Screen,
  SCREEN_GUTTER,
  ScreenLead,
  SectionLabel,
  TOP_BAR_GAP,
  useScrollEdge,
  type ChipItem,
} from '@/components/ui';
import { CONTROL_FONT_SCALE, HINT_TEXT } from '@/components/ui/typography';
import { dateFromKey } from '@/features/training/dates';
import { LockGate } from '@/features/app-lock/LockGate';
import { useAuth } from '@/features/auth/auth-context';
import { ManualButton } from '@/features/manuals/ManualButton';
import { PHOTOS_MANUALS } from '@/features/photos/manuals';
import {
  commonestPose,
  comparable,
  filterTimeline,
  poseLabelKey,
  POSES,
  type TimelineFilter,
} from '@/features/photos/checkins';
import { CheckinCard } from '@/features/photos/components/CheckinCard';
import { MediaStorage } from '@/features/photos/components/MediaStorage';
import { ProgressEmpty } from '@/features/photos/components/ProgressEmpty';
import { SelectionBar } from '@/features/photos/components/SelectionBar';
import { totalBytes } from '@/features/photos/format';
import { deleteCheckins } from '@/features/photos/photos.repo';
import { useMediaExport } from '@/features/photos/useMediaExport';
import { useProgressLog, type ProgressEntry } from '@/features/photos/useProgressLog';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useDateFormat } from '@/lib/useDateFormat';
import { useUnits } from '@/lib/useUnits';
import { useTheme } from '@/theme/theme-context';

/** One row of the virtualized timeline: a month heading, or a check-in under it. */
type Item =
  { kind: 'month'; key: string; title: string } | { kind: 'checkin'; entry: ProgressEntry };

/**
 * The progress timeline: every photo check-in, newest first under month
 * headings, narrowed by pose or to the clips. It grows a card a week for
 * years, so the list virtualizes and IS the scroller (src/components/AGENTS.md "Long lists");
 * the lead line, the filter and the compare action ride as its header, and its
 * foot is the storage block (counts, size, export, picking check-ins). The bar
 * holds the two ways in: the gallery import and the camera. While check-ins are
 * being picked the bar's actions step aside and a docked bar holds the held delete.
 */
const ProgressContent = () => {
  const { user } = useAuth();
  const router = useRouter();
  const t = useT();
  const { brand, brandContrast } = useTheme();
  const { monthYear } = useDateFormat();
  const { units } = useUnits();
  const { entries, keySite } = useProgressLog(user?.id ?? '', user?.sex ?? null);
  const [filter, setFilter] = useState<TimelineFilter>('all');
  // Null: not picking. A set (maybe empty): the check-ins picked for the held delete.
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null);
  const exporter = useMediaExport(user?.id ?? '', entries);
  // The list scrolls itself: it tells the bar when cards pass under it.
  const edge = useScrollEdge();
  // Back while picking stops picking; the next back leaves.
  usePreventRemove(selected !== null, () => setSelected(null));

  if (!user) return <Redirect href="/" />;

  const shown = filterTimeline(entries, filter);
  const items: Item[] = [];
  let lastMonth = '';
  for (const entry of shown) {
    const key = entry.checkin.date.slice(0, 7);
    if (key !== lastMonth) {
      items.push({ kind: 'month', key, title: monthYear(dateFromKey(`${key}-01`)) });
      lastMonth = key;
    }
    items.push({ kind: 'checkin', entry });
  }

  const canCompare = comparable(entries, commonestPose(entries)).length >= 2;
  const filters: ChipItem<TimelineFilter>[] = [
    { value: 'all', label: t('common.all') },
    ...POSES.map((pose) => ({ value: pose, label: t(poseLabelKey(pose)) })),
    { value: 'video', label: t('photos.filterClips') },
  ];

  const capture = (params: { checkin?: string; pose?: string } = {}) =>
    router.push({ pathname: '/progress/capture', params });
  const importFromGallery = () => router.push('/progress/import');

  // Picking check-ins: only the ones on screen count — one deleted elsewhere, or hidden by
  // the filter, is never deleted unseen.
  const picked = selected ? shown.filter((e) => selected.has(e.checkin.id)) : [];
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const deletePicked = () => {
    const ids = picked.map((e) => e.checkin.id);
    deleteCheckins(ids, user.id);
    // The cards leave the list: said, not drawn.
    announce(t('photos.checkinsDeleted', { n: ids.length }));
    setSelected(null);
  };

  // The bar's own actions, 31.5 dp discs like every other one there (their slop
  // reaches 44 dp): a 44 dp disc made the bar taller than its siblings'.
  const barActions = selected ? undefined : (
    <>
      <ManualButton manual={PHOTOS_MANUALS.progress} />
      <IconButton
        icon={<GalleryIcon color={brand} size={18} />}
        onPress={importFromGallery}
        accessibilityLabel={t('photos.importTitle')}
      />
      <IconButton
        icon={<PlusIcon color={brandContrast} size={20} strokeWidth={2.5} />}
        onPress={() => capture()}
        accessibilityLabel={t('photos.newCheckin')}
        tone="brand"
      />
    </>
  );

  const header = (
    <View className="pb-2">
      <ScreenLead text={t('photos.subtitle')} />
      {entries.length ? (
        <>
          <ChipRow items={filters} value={filter} onChange={setFilter} bleed={SCREEN_GUTTER} />
          {selected ? null : canCompare ? (
            <Pressable
              onPress={() => router.push('/progress/compare')}
              accessibilityRole="button"
              className="mt-3 min-h-11 flex-row items-center justify-center gap-2 rounded-field border border-brand/30 bg-brand/10 px-4"
            >
              <CompareIcon color={brand} size={18} />
              <Text
                maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                numberOfLines={1}
                className="shrink text-sm font-sans-semibold text-brand"
              >
                {t('photos.compare')}
              </Text>
            </Pressable>
          ) : (
            <Text className={`mt-3 ${HINT_TEXT}`}>{t('photos.needTwo')}</Text>
          )}
        </>
      ) : null}
    </View>
  );

  return (
    <Screen
      edges={['top']}
      header={
        <TopBar
          showBack
          title={selected ? t('photos.selectTitle') : t('photos.title')}
          right={barActions}
        />
      }
      scrollEdge={edge}
      footer={
        selected ? (
          <SelectionBar
            count={picked.length}
            total={shown.length}
            bytes={totalBytes(picked.flatMap((e) => [...e.photos, ...e.videos]))}
            onAll={() => setSelected(new Set(shown.map((e) => e.checkin.id)))}
            onNone={() => setSelected(new Set())}
            onDone={() => setSelected(null)}
            onDelete={deletePicked}
          />
        ) : undefined
      }
    >
      {/* The side padding lives in the list's content, not around the list: a
          frame inset by it clipped the strips inside at the padding line. */}
      <FlashList
        data={items}
        keyExtractor={(item) => (item.kind === 'month' ? `m:${item.key}` : item.entry.checkin.id)}
        getItemType={(item) =>
          item.kind === 'month' ? 'month' : `checkin:${filter}:${selected ? 'pick' : 'open'}`
        }
        // A picked card redraws its check: the list re-renders its rows when the pick changes.
        extraData={selected}
        showsVerticalScrollIndicator={false}
        // The filter chips and each check-in's extras scroll sideways: Android
        // 12+'s stretch overscroll caught the next swipe on them after a drag.
        overScrollMode="never"
        onScroll={edge.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: TOP_BAR_GAP,
          paddingBottom: 40,
        }}
        ListHeaderComponent={header}
        ListFooterComponent={
          entries.length && !selected ? (
            <MediaStorage
              entries={entries}
              onExport={exporter.start}
              onSelect={() => setSelected(new Set())}
            />
          ) : null
        }
        ListEmptyComponent={
          entries.length ? (
            <EmptyState hint={t('photos.filterEmpty')} />
          ) : (
            <ProgressEmpty onStart={() => capture()} onImport={importFromGallery} />
          )
        }
        renderItem={({ item }) =>
          item.kind === 'month' ? (
            <SectionLabel label={item.title} className="mt-6" />
          ) : (
            <CheckinCard
              entry={item.entry}
              filter={filter}
              keySite={keySite}
              units={units}
              onOpen={(id) => router.push({ pathname: '/progress/checkin/[id]', params: { id } })}
              onOpenMedia={(id) => router.push({ pathname: '/progress/[id]', params: { id } })}
              onAddPose={(checkin, pose) => capture({ checkin, pose })}
              onStartSelect={(id) => setSelected(new Set([id]))}
              selection={
                selected
                  ? {
                      selected: selected.has(item.entry.checkin.id),
                      onToggle: () => toggle(item.entry.checkin.id),
                    }
                  : undefined
              }
            />
          )
        }
      />
      <BlockingOverlay visible={exporter.busy} label={exporter.label} onShow={exporter.onShow} />
    </Screen>
  );
};

/** Behind the private-section lock when the lifter turned it on (`features/app-lock`). */
const Progress = () => (
  <LockGate section="photos">
    <ProgressContent />
  </LockGate>
);

export default Progress;

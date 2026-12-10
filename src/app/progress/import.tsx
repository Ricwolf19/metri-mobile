import { FlashList } from '@shopify/flash-list';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChevronDownIcon, ChevronRightIcon, GalleryIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  BlockingOverlay,
  Button,
  DatePicker,
  Screen,
  SCREEN_GUTTER,
  ScreenLead,
  SectionLabel,
  TOP_BAR_GAP,
  useScrollEdge,
  useToast,
  useUnsavedGuard,
} from '@/components/ui';
import { CARD_TITLE, CONTROL_FONT_SCALE, HINT_TEXT } from '@/components/ui/typography';
import { LockGate } from '@/features/app-lock/LockGate';
import { useAuth } from '@/features/auth/auth-context';
import { pickManyFromLibrary } from '@/features/photos/capture';
import { ImportRow } from '@/features/photos/components/ImportRow';
import {
  draftGroups,
  isTooLong,
  settleFallback,
  tagDraft,
  toDraft,
  toImportGroups,
  type DraftGroup,
  type DraftItem,
} from '@/features/photos/import-plan';
import { importCheckins, ImportItemError } from '@/features/photos/photos.repo';
import { dateFromKey, localDateKey } from '@/features/training/dates';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { captureError } from '@/lib/telemetry';
import { useBlockingTask } from '@/lib/useBlockingTask';
import { useDateFormat } from '@/lib/useDateFormat';
import { useTodayKey } from '@/lib/useTodayKey';
import { useTheme } from '@/theme/theme-context';

type Row = { kind: 'group'; group: DraftGroup } | { kind: 'item'; item: DraftItem };

/**
 * Many photos and clips in from the gallery at once (`/progress/import`). The
 * picker opens on arrival; what comes back is grouped into check-ins by the
 * day each was taken (its EXIF, else a camera's file name), the undated ones
 * on a day the lifter picks (today until then). Each item takes its pose with
 * one tap — one photo per pose in a check-in, a clash swaps — then Import
 * writes them all behind the blocking overlay, all or nothing
 * (`importCheckins`): each date a NEW check-in, nothing already there replaced.
 */
const ImportContent = () => {
  const { user } = useAuth();
  const router = useRouter();
  const t = useT();
  const toast = useToast();
  const today = useTodayKey();
  const { dateKey } = useDateFormat();
  const { muted, brand } = useTheme();
  const edge = useScrollEdge();
  const blocking = useBlockingTask<'import'>();
  const [items, setItems] = useState<DraftItem[]>([]);
  const [fallback, setFallback] = useState(today);
  const [editingDate, setEditingDate] = useState(false);
  // The picker uri of the item that could not be read in (the repo names its source file).
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  // One picker at a time: a second tap would open another over it.
  const picking = useRef(false);
  const userId = user?.id ?? '';

  const commit = () => {
    if (!items.length || !userId) return;
    const batch = toImportGroups(items, fallback);
    setFailedUri(null);
    blocking.start('import', async () => {
      try {
        const ids = await importCheckins(userId, batch, (done, total) =>
          setProgress({ done, total }),
        );
        // The timeline it returns to shows them: said, not drawn.
        announce(t('photos.imported', { n: ids.length }));
        guard.leave(() => router.back());
      } catch (e) {
        if (e instanceof ImportItemError) {
          captureError(e.reason);
          setFailedUri(batch.flatMap((g) => g.items)[e.index]?.srcUri ?? null);
          toast.error(t('photos.importItemFailed'));
        } else {
          captureError(e);
          toast.error(t('photos.importFailed'));
        }
      } finally {
        setProgress(null);
      }
    });
  };

  const guard = useUnsavedGuard({
    dirty: items.length > 0 && blocking.busy === null,
    onSave: () => {
      commit();
      // The import leaves by itself once everything is in.
      return false;
    },
  });

  const pick = async (first: boolean) => {
    if (picking.current) return;
    picking.current = true;
    try {
      const picked = await pickManyFromLibrary();
      if (!picked) {
        // Backed out of the first pick: there is nothing here to tag.
        if (first) router.back();
        return;
      }
      const long = picked.filter(isTooLong);
      if (long.length) toast.error(t('photos.importTooLong', { n: long.length }));
      setItems((prev) =>
        toDraft(
          picked.filter((p) => !isTooLong(p)),
          prev,
        ),
      );
    } catch (e) {
      captureError(e);
      toast.error(t('photos.importPickFailed'));
    } finally {
      picking.current = false;
    }
  };

  // The picker on arrival, once: the screen exists to tag what it returns.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void pick(true);
  });

  if (!user) return <Redirect href="/" />;

  const groups = draftGroups(items, fallback);
  const undated = items.filter((i) => i.date === null).length;
  const rows: Row[] = groups.flatMap((group) => [
    { kind: 'group' as const, group },
    ...group.items.map((item) => ({ kind: 'item' as const, item })),
  ]);

  const header = (
    <View className="pb-2">
      <ScreenLead text={t('photos.importLead')} />
      {undated ? (
        <View className="mt-4">
          <Text className={HINT_TEXT}>{t('photos.importUndated')}</Text>
          <Pressable
            onPress={() => setEditingDate((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: editingDate }}
            className="mt-2 min-h-11 flex-row items-center justify-between gap-3 border-y border-ink-700 py-3"
          >
            <Text
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className="shrink-0 text-sm text-ink-300"
            >
              {t('photos.date')}
            </Text>
            <View className="min-w-0 shrink flex-row items-center gap-1">
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                className={`shrink ${CARD_TITLE}`}
              >
                {dateKey(fallback)}
              </Text>
              {editingDate ? (
                <ChevronDownIcon color={muted} size={18} />
              ) : (
                <ChevronRightIcon color={muted} size={18} />
              )}
            </View>
          </Pressable>
          {editingDate ? (
            <View className="mt-2">
              <DatePicker
                value={dateFromKey(fallback)}
                onChange={(d) => {
                  const next = localDateKey(d);
                  setFallback(next);
                  setItems((prev) => settleFallback(prev, next));
                }}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const footer = (
    <View className="gap-2">
      <Button
        variant="brand"
        label={t('photos.importCount', { n: items.length })}
        disabled={!items.length}
        onPress={commit}
      />
      <Button
        variant="secondary"
        label={t('photos.importMore')}
        leftIcon={<GalleryIcon color={brand} size={18} />}
        onPress={() => void pick(false)}
      />
    </View>
  );

  return (
    <Screen
      header={<TopBar showBack title={t('photos.importTitle')} />}
      scrollEdge={edge}
      footer={footer}
    >
      <FlashList
        data={rows}
        keyExtractor={(row) => (row.kind === 'group' ? `g:${row.group.date}` : row.item.key)}
        getItemType={(row) => row.kind}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        onScroll={edge.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: SCREEN_GUTTER,
          paddingTop: TOP_BAR_GAP,
          paddingBottom: 24,
        }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text className={`mt-6 text-center ${HINT_TEXT}`}>{t('photos.importEmpty')}</Text>
        }
        renderItem={({ item: row }) =>
          row.kind === 'group' ? (
            <SectionLabel label={dateKey(row.group.date)} className="mt-6" />
          ) : (
            <ImportRow
              item={row.item}
              failed={row.item.uri === failedUri}
              onTag={(pose) => setItems((prev) => tagDraft(prev, row.item.key, pose, fallback))}
              onRemove={() => setItems((prev) => prev.filter((i) => i.key !== row.item.key))}
            />
          )
        }
      />
      <BlockingOverlay
        visible={blocking.busy !== null}
        onShow={blocking.onShow}
        label={
          progress
            ? t('photos.importing', { done: progress.done, total: progress.total })
            : t('photos.importingStart')
        }
      />
    </Screen>
  );
};

/** Behind the private-section lock: what comes in is progress media. */
const ProgressImport = () => (
  <LockGate section="photos">
    <ImportContent />
  </LockGate>
);

export default ProgressImport;

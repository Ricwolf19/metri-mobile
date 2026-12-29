import { useEffect, useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { SettingKeys, storage } from '@/lib/storage';
import { useTransitionSettled } from '@/lib/useTransitionSettled';

import { createHeightStore, heightKey } from './deferred-heights';
import { Skeleton } from './Skeleton';

type Props = {
  /**
   * A stable name for the block (`metrics.body`). With one, the block's laid-out height is
   * remembered for this window width and font scale (in memory and in MMKV), and the next
   * time it waits — this visit or the next launch — its placeholder holds exactly that height.
   * Leave it off a block whose height follows its data: the remembered one would be wrong.
   */
  id?: string;
  /** Position in a list of deferred blocks; each waits a frame longer than the one before. */
  order?: number;
  /**
   * What holds the space meanwhile: a skeleton of the block's shape (`SectionSkeleton`), or a
   * plain skeleton block by default — the one loading look in the app (a spinner is for work
   * the user started, `BlockingOverlay`). `null` holds nothing (a block below the fold) until
   * a height is remembered, then holds that room empty.
   */
  fallback?: ReactNode;
  children: ReactNode;
};

const STAGGER_MS = 16;

const heights = createHeightStore({
  load: () => storage.getString(SettingKeys.deferredHeights),
  save: (raw) => storage.set(SettingKeys.deferredHeights, raw),
});

/**
 * Mounts its children only once the screen's transition has finished
 * (`useTransitionSettled`) and a frame per `order` later, so a screen's first
 * paint is its header and the blocks above the fold, and the push animation
 * never shares a frame with every chart and markdown body at once. A block with
 * an `id` reserves its last real height meanwhile, so nothing jumps as it lands
 * (owner's request, 2026-12-21).
 */
export const Deferred = ({ id, order = 0, fallback, children }: Props) => {
  const settled = useTransitionSettled();
  const [ready, setReady] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => setReady(true), order * STAGGER_MS);
    return () => clearTimeout(timer);
  }, [settled, order]);

  const key = id ? heightKey(id, width, fontScale) : null;

  if (ready) {
    if (!key) return <>{children}</>;
    return <View onLayout={(e) => heights.set(key, e.nativeEvent.layout.height)}>{children}</View>;
  }

  const remembered = key ? heights.get(key) : undefined;
  if (remembered === undefined) {
    return fallback === undefined ? <Skeleton className="min-h-40" /> : fallback;
  }
  return (
    <View
      testID="deferred-reserved"
      style={{ height: remembered, overflow: 'hidden' }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {fallback === undefined ? <Skeleton style={{ height: remembered }} /> : fallback}
    </View>
  );
};

import { useState } from 'react';
import { Text, View } from 'react-native';

import { SegmentedControl } from '@/components/ui';
import { BODY_TEXT, HINT_TEXT } from '@/components/ui/typography';
import { BodyMap } from '@/features/training/components/BodyMap';
import { MapLegend } from '@/features/training/components/MapLegend';
import { balanceFill } from '@/features/training/muscle-colors';
import { muscleBalance, WEEKLY_SET_TARGET } from '@/features/training/muscle-load';
import { muscleHeadKey, type MuscleHead } from '@/features/training/muscles';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { sampleMuscleIndex, sampleWeekSets } from './fixtures';
import type { DemoProps } from './registry';

/**
 * The Metrics tab's body map in its balance view, over a sample week of
 * presses, rows, squats and hinges: each muscle's sets (a secondary mover
 * counts half) against the weekly band, the legend under it. A tap on a
 * muscle names its sets.
 *
 * @public Required lazily by `registry.ts`, which knip cannot follow.
 */
export const BodyMapDemo = (_: DemoProps) => {
  const t = useT();
  const theme = useTheme();
  const [now] = useState(() => Date.now());
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [picked, setPicked] = useState<MuscleHead[] | null>(null);

  const balance = muscleBalance(sampleWeekSets(now), sampleMuscleIndex());
  const fills = new Map(
    balance.map((b) => [b.head, { color: balanceFill(theme, b.status), weight: b.sets }] as const),
  );
  const pickedLines = picked
    ? balance
        .filter((b) => picked.includes(b.head))
        .map((b) => t('demo.bodyMap.sets', { muscle: t(muscleHeadKey(b.head)), n: b.sets }))
    : [];

  return (
    <>
      <Text className={`mb-3 ${HINT_TEXT}`}>
        {t('demo.bodyMap.lead', { min: WEEKLY_SET_TARGET.min, max: WEEKLY_SET_TARGET.max })}
      </Text>
      <BodyMap fills={fills} side={side} sex={null} onPressRegion={setPicked} />
      <View className="mt-3 w-52 self-center">
        <SegmentedControl
          size="sm"
          value={side}
          segments={[
            { value: 'front', label: t('stats.front') },
            { value: 'back', label: t('stats.back') },
          ]}
          onChange={(next) => {
            setSide(next);
            setPicked(null);
          }}
        />
      </View>
      <View className="mt-4">
        <MapLegend view="balance" />
      </View>
      <Text className={`mt-3 ${pickedLines.length ? BODY_TEXT : HINT_TEXT}`}>
        {pickedLines.length ? pickedLines.join('\n') : t('stats.tapMuscle')}
      </Text>
    </>
  );
};

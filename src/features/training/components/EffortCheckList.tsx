import { Text, View } from 'react-native';

import { InfoCircleIcon } from '@/components/icons';
import { Card } from '@/components/ui';
import { BODY_TEXT, ITEM_TITLE, LABEL_TEXT, META_TEXT } from '@/components/ui/typography';
import type { EffortMode } from '@/db/schema';
import { useT } from '@/i18n';
import type { Units } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import type { EffortAnomaly } from '../effort-anomalies';
import { anomalyCopy, type AnomalyText } from '../effort-anomaly-copy';

/**
 * The effort check's findings on one card (owner's request, 2026-12-21): per
 * finding what it may mean, the exercise and how often it was seen, what was
 * logged, and what to do — the sky glyph of information and the words, never
 * red, never an alarm. The caller heads it (`SectionLabel`) and hides it when
 * there is nothing to say.
 */
export const EffortCheckList = ({
  anomalies,
  most = null,
  nameOf,
  unit,
  mode,
}: {
  anomalies: readonly EffortAnomaly[];
  /** Failure on most exercises at once (`mostToFailure`): said first, about none of them alone. */
  most?: { failed: number; exercises: number } | null;
  nameOf: (exerciseId: string) => string;
  unit: Units;
  mode: EffortMode;
}) => {
  const t = useT();
  const { style } = useNumberFormat();
  const rows = anomalies.map((a) => ({
    key: `${a.exerciseId}:${a.kind}:${a.sessions[0].logId}`,
    ...anomalyCopy(a, { t, unit, style, mode }),
    meta: `${nameOf(a.exerciseId)} · ${t(a.severity === 'medium' ? 'effortCheck.strong' : 'effortCheck.seen')}`,
  }));
  if (most)
    rows.unshift({
      key: 'most',
      title: t('effortCheck.mostTitle'),
      meta: t('effortCheck.mostMeta', { failed: most.failed, exercises: most.exercises }),
      body: t('effortCheck.mostBody'),
      action: t('effortCheck.mostAction'),
    });
  return (
    <Card className="py-1">
      {rows.map(({ key, ...row }, i) => (
        <Finding key={key} {...row} first={i === 0} />
      ))}
    </Card>
  );
};

const Finding = ({
  title,
  meta,
  body,
  action,
  first,
}: AnomalyText & { meta: string; first: boolean }) => {
  const t = useT();
  const { info } = useTheme();
  return (
    <View className={`py-3 ${first ? '' : 'border-t border-ink-700'}`}>
      <View className="flex-row gap-2">
        <View className="pt-0.5">
          <InfoCircleIcon color={info} size={16} />
        </View>
        <View className="min-w-0 flex-1">
          <Text className={ITEM_TITLE}>{title}</Text>
          <Text className={`mt-0.5 ${META_TEXT}`}>{meta}</Text>
        </View>
      </View>
      <Text className={`mt-2 ${BODY_TEXT}`}>{body}</Text>
      <Text className={`mt-2 ${LABEL_TEXT}`}>{t('effortCheck.whatToDo')}</Text>
      <Text className={`mt-0.5 ${BODY_TEXT}`}>{action}</Text>
    </View>
  );
};

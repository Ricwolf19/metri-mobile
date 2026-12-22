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
import { anomalyCopy } from '../effort-anomaly-copy';

/**
 * The effort check's findings on one card (owner's request, 2026-12-21): per
 * finding what it may mean, the exercise and how often it was seen, what was
 * logged, and what to do — the sky glyph of information and the words, never
 * red, never an alarm. The caller heads it (`SectionLabel`) and hides it when
 * there is nothing to say.
 */
export const EffortCheckList = ({
  anomalies,
  nameOf,
  unit,
  mode,
}: {
  anomalies: readonly EffortAnomaly[];
  nameOf: (exerciseId: string) => string;
  unit: Units;
  mode: EffortMode;
}) => {
  const t = useT();
  const { style } = useNumberFormat();
  const { info } = useTheme();
  return (
    <Card className="py-1">
      {anomalies.map((a, i) => {
        const copy = anomalyCopy(a, { t, unit, style, mode });
        const seen = t(a.severity === 'medium' ? 'effortCheck.strong' : 'effortCheck.seen');
        return (
          <View
            key={`${a.exerciseId}:${a.kind}:${a.sessions[0].logId}`}
            className={`py-3 ${i ? 'border-t border-ink-700' : ''}`}
          >
            <View className="flex-row gap-2">
              <View className="pt-0.5">
                <InfoCircleIcon color={info} size={16} />
              </View>
              <View className="min-w-0 flex-1">
                <Text className={ITEM_TITLE}>{copy.title}</Text>
                <Text className={`mt-0.5 ${META_TEXT}`}>{`${nameOf(a.exerciseId)} · ${seen}`}</Text>
              </View>
            </View>
            <Text className={`mt-2 ${BODY_TEXT}`}>{copy.body}</Text>
            <Text className={`mt-2 ${LABEL_TEXT}`}>{t('effortCheck.whatToDo')}</Text>
            <Text className={`mt-0.5 ${BODY_TEXT}`}>{copy.action}</Text>
          </View>
        );
      })}
    </Card>
  );
};

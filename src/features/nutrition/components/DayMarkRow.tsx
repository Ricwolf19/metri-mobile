import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { HINT_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import type { DayMarkStatus } from '@/db/schema';
import { useT, type TranslationKey } from '@/i18n';

/** One thing a row offers: a mark to set, or null to clear the one it carries. */
export type DayMarkAction = { label: TranslationKey; status: DayMarkStatus | null };

type Props = {
  icon: ReactNode;
  /** The kind's name: "Food", "Water". */
  name: string;
  /** What the day's kind reads as, in words. */
  line: string;
  actions: readonly DayMarkAction[];
  onAct: (status: DayMarkStatus | null) => void;
};

/**
 * One kind of a day in `DayMarksCard`: its glyph and name, what it reads as, and the marks it
 * offers as outline buttons, each named with the kind for a screen reader (two rows offer the
 * same words).
 */
export const DayMarkRow = ({ icon, name, line, actions, onAct }: Props) => {
  const t = useT();
  return (
    <View>
      <View className="flex-row items-start gap-3">
        <View className="h-5 justify-center">{icon}</View>
        <View className="min-w-0 flex-1">
          <Text className={ITEM_TITLE}>{name}</Text>
          <Text className={`mt-0.5 ${HINT_TEXT}`}>{line}</Text>
        </View>
      </View>
      <View className="mt-2 flex-row flex-wrap gap-2 pl-8">
        {actions.map((a) => (
          <Button
            key={a.label}
            label={t(a.label)}
            variant="outline"
            fullWidth={false}
            accessibilityLabel={`${name}: ${t(a.label)}`}
            onPress={() => onAct(a.status)}
          />
        ))}
      </View>
    </View>
  );
};

import { Text, View } from 'react-native';

import { ScrollArea, Sheet } from '@/components/ui';
import { CARD_TITLE, LABEL_TEXT, META_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { kgToUnit } from '@/features/training/load';
import { muscleHeadKey, type MuscleHead } from '@/features/training/muscles';
import type { MuscleBalance, MuscleFatigue, MuscleStrength } from '@/features/training/muscle-load';
import { balanceFill, DETRAINED_DAYS } from '@/features/training/muscle-colors';
import type { Units } from '@/lib/storage';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useEquipmentUnits } from '@/lib/useUnits';
import { useTheme } from '@/theme/theme-context';

export type MuscleDetail = {
  balance: MuscleBalance;
  fatigue: MuscleFatigue;
  strength: MuscleStrength;
  /** Exercises that trained this head in the window, most volume first. */
  exercises: { id: string; name: string; sets: number }[];
};

type Props = {
  /** Heads behind the tapped region — several, since the figure draws one
   * shape for e.g. all three deltoid heads. This is where that detail returns. */
  heads: MuscleHead[];
  details: ReadonlyMap<MuscleHead, MuscleDetail>;
  onClose: () => void;
};

const Row = ({ label, value }: { label: string; value: string }) => (
  <View className="flex-row items-center justify-between py-1">
    <Text className="min-w-0 flex-1 pr-3 text-xs text-ink-300" numberOfLines={1}>
      {label}
    </Text>
    <Text className="shrink-0 text-xs font-sans-semibold text-ink-50">{value}</Text>
  </View>
);

const HeadBlock = ({
  head,
  detail,
  unit,
}: {
  head: MuscleHead;
  detail: MuscleDetail;
  /** The equipment unit: an estimated max is measured on the kit, like the sets it came from. */
  unit: Units;
}) => {
  const t = useT();
  const { num } = useNumberFormat();
  const theme = useTheme();
  const { balance, fatigue, strength, exercises } = detail;

  return (
    <View className="mb-5">
      <View className="mb-2 flex-row items-center gap-2">
        <View
          className="h-3 w-3 rounded-full"
          style={{ backgroundColor: balanceFill(theme, balance.status) }}
        />
        <Text className={`shrink ${CARD_TITLE}`}>{t(muscleHeadKey(head))}</Text>
      </View>

      <Row label={t('stats.weeklySets')} value={num(balance.sets)} />
      <Row label={t('stats.fatigue')} value={`${Math.round(fatigue.index * 100)}%`} />
      <Row
        label={t('stats.lastTrained')}
        value={
          strength.daysSince == null
            ? t('stats.never')
            : strength.daysSince === 0
              ? t('stats.today')
              : t('stats.daysAgo', { n: strength.daysSince })
        }
      />
      {strength.bestE1rmKg != null ? (
        <Row
          label={t('stats.bestE1rm')}
          // Rounded once, in the unit shown: kg rounded first drifted a lb gym's numbers.
          value={`${num(kgToUnit(strength.bestE1rmKg, unit), { maxDecimals: 1 })} ${unit}`}
        />
      ) : null}
      {strength.daysSince != null && strength.daysSince >= DETRAINED_DAYS ? (
        <Text className="mt-2 text-xs leading-5 text-amber-500">{t('stats.detrained')}</Text>
      ) : null}

      {exercises.length ? (
        <View className="mt-3">
          <Text className="mb-1 font-mono-medium text-[10px] uppercase tracking-wider text-ink-300">
            {t('stats.viaExercises')}
          </Text>
          {exercises.slice(0, 5).map((e) => (
            <View key={e.id} className="flex-row items-center justify-between py-0.5">
              <Text className="flex-1 text-xs text-ink-200" numberOfLines={1}>
                {e.name}
              </Text>
              <Text className={`ml-3 ${META_TEXT}`}>{num(e.sets)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
};

/** Per-muscle breakdown behind a tapped region on the body map. */
export const MuscleDetailSheet = ({ heads, details, onClose }: Props) => {
  const t = useT();
  const { units: unit } = useEquipmentUnits();
  return (
    <Sheet visible={heads.length > 0} onClose={onClose} snapPoints={['55%', '92%']} openFull>
      <ScrollArea inSheet className="px-5">
        {/* The end room inside the list, not under it: padding below the list
            stopped it short of the sheet's edge. */}
        <View className="pb-6">
          <Text className={`mb-4 mt-1 ${LABEL_TEXT}`}>{t('stats.muscleDetail')}</Text>
          {heads.map((head) => {
            const detail = details.get(head);
            return detail ? <HeadBlock key={head} head={head} detail={detail} unit={unit} /> : null;
          })}
        </View>
      </ScrollArea>
    </Sheet>
  );
};

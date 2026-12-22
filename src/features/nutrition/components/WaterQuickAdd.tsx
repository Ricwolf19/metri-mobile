import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { DropletIcon, UndoIcon } from '@/components/icons';
import { Button, Card, IconButton, TextLink } from '@/components/ui';
import { CARD_TITLE, CONTROL_FONT_SCALE, HINT_TEXT, META_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { useT, type TranslationKey } from '@/i18n';
import { announce } from '@/lib/announce';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTheme } from '@/theme/theme-context';

import { waterColor } from '../colors';
import { progress } from '../diary';
import { useWater } from '../useWater';
import { litres, WATER_STEP_ML, type WaterTarget } from '../water';
import { addWater, deleteWater } from '../water.repo';
import { WaterAmountSheet } from './WaterAmountSheet';

type Props = {
  userId: string;
  /** 'YYYY-MM-DD' the drinks land on: the day the Nutrition tab stepped to. */
  date: string;
  /** The weight the estimate reads (the week's average where the host has the body log); the
   * profile's when left out. */
  weightKg?: number | null;
  /** Under the add buttons: the day's water mark (`DayMark`), where the drinks are logged. */
  mark?: ReactNode;
};

const SOURCE_HINT: Record<WaterTarget['source'], TranslationKey> = {
  calculator: 'water.fromCalculator',
  estimate: 'water.fromWeight',
  default: 'water.fromDefault',
};

/**
 * The day's water against its target, with a glass (+250 ml) one tap away, any other amount
 * in a sheet, and the last drink taken back. Self-contained — it reads the lifter, the day's
 * drinks and the kept hydration run itself — so any screen can host it with a user and a day.
 * The card shows every change, so an add is spoken, never toasted.
 */
export const WaterQuickAdd = ({ userId, date, weightKg, mark }: Props) => {
  const t = useT();
  const router = useRouter();
  const { num } = useNumberFormat();
  const { user } = useAuth();
  const { muted } = useTheme();
  const water = useWater(
    userId,
    date,
    weightKg ?? user?.weightKg ?? null,
    user?.activityLevel ?? null,
  );
  const [custom, setCustom] = useState(false);
  const color = waterColor();
  // In litres as the card writes them: a few ml short read "0 L to go" under a full bar.
  const left = litres(Math.max(0, water.target.ml - water.totalMl));
  const last = water.drinks[0];

  const add = (ml: number) => {
    addWater(userId, date, ml);
    announce(t('water.added', { n: ml }));
  };
  const undo = () => {
    if (!last) return;
    deleteWater(last.id);
    announce(t('water.removed', { n: last.ml }));
  };

  return (
    <Card>
      <View className="flex-row items-center">
        <DropletIcon color={color} size={18} />
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className={`ml-2 min-w-0 flex-1 ${CARD_TITLE}`}
        >
          {t('water.title')}
        </Text>
        <Text className={`ml-3 shrink text-right ${META_TEXT}`}>
          {left > 0 ? t('water.toGo', { n: left }) : t('water.reached')}
        </Text>
      </View>
      <View className="mt-3 flex-row flex-wrap items-baseline">
        <Text className="text-2xl font-sans-bold text-ink-50">{num(litres(water.totalMl))}</Text>
        <Text className="ml-1.5 text-sm text-ink-400">
          {t('water.ofTarget', { n: litres(water.target.ml) })}
        </Text>
      </View>
      <View className="mt-2 h-2 overflow-hidden rounded-full bg-ink-700">
        <View
          className="h-full rounded-full"
          style={{
            width: `${progress(water.totalMl, water.target.ml) * 100}%`,
            backgroundColor: color,
          }}
        />
      </View>

      <View className="mt-4 flex-row items-center gap-2">
        <View className="flex-1">
          <Button
            label={t('water.add', { n: WATER_STEP_ML })}
            variant="secondary"
            onPress={() => add(WATER_STEP_ML)}
          />
        </View>
        <View className="flex-1">
          <Button
            label={t('water.addCustom')}
            variant="secondary"
            onPress={() => setCustom(true)}
          />
        </View>
        <IconButton
          icon={<UndoIcon color={muted} size={16} />}
          onPress={undo}
          disabled={!last}
          accessibilityLabel={last ? t('water.undoLast', { n: last.ml }) : t('water.undoNothing')}
        />
      </View>
      {mark}

      <Text className={`mt-3 ${HINT_TEXT}`}>{t(SOURCE_HINT[water.target.source])}</Text>
      <TextLink
        className="mt-1"
        label={t('water.openCalculator')}
        onPress={() => router.push('/calculators/water')}
      />

      <WaterAmountSheet
        visible={custom}
        onClose={() => setCustom(false)}
        onConfirm={(ml) => {
          add(ml);
          setCustom(false);
        }}
      />
    </Card>
  );
};

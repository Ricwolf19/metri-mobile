import { useState, type ComponentType } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ControlledInput, useOpenKey, useSaveForm } from '@/components/form';
import { BookmarkIcon, CopyIcon, type IconProps } from '@/components/icons';
import { ScrollArea, Sheet, SheetForm, useToast } from '@/components/ui';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import type { FoodLog, Meal } from '@/db/schema';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { createSavedMeal } from '../saved-meals.repo';
import { useCopyToDays } from '../useCopyToDays';
import { CopyDaysForm } from './CopyDaysSheet';

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  date: string;
  meal: Meal;
  /** The meal's entries, in the order they were logged. */
  entries: readonly FoodLog[];
};

type Mode = 'menu' | 'copy' | 'save';

/** Longest saved meal name: what a row shows on two lines. */
const NAME_MAX = 60;

/**
 * A logged meal's ⋯ (or a long press on its name): copy it to other days, or save it as a meal
 * to log again in one tap. ONE sheet whose body becomes the chosen task, so no sheet opens while
 * another is still falling.
 */
export const MealMenuSheet = ({ visible, onClose, ...props }: Props) => {
  const t = useT();
  const openKey = useOpenKey(visible);
  const mealName = t(`diary.meal.${props.meal}`);
  return (
    <Sheet visible={visible} onClose={onClose} title={mealName}>
      <MenuBody key={openKey} onClose={onClose} {...props} />
    </Sheet>
  );
};

const MenuBody = ({ onClose, userId, date, meal, entries }: Omit<Props, 'visible'>) => {
  const t = useT();
  const [mode, setMode] = useState<Mode>('menu');
  const copyToDays = useCopyToDays(userId);
  const mealName = t(`diary.meal.${meal}`);

  if (mode === 'save') {
    return <SaveMealForm userId={userId} entries={entries} meal={meal} onSaved={onClose} />;
  }
  return (
    <ScrollArea inSheet>
      {mode === 'copy' ? (
        <CopyDaysForm
          from={date}
          lead={t('foodCopy.leadMeal', { meal: mealName })}
          onCopy={(days) => {
            copyToDays(entries, days);
            onClose();
          }}
        />
      ) : (
        <View className="gap-1">
          <MenuRow Icon={CopyIcon} label={t('foodCopy.action')} onPress={() => setMode('copy')} />
          <MenuRow
            Icon={BookmarkIcon}
            label={t('savedMeal.save')}
            onPress={() => setMode('save')}
          />
        </View>
      )}
    </ScrollArea>
  );
};

const MenuRow = ({
  Icon,
  label,
  onPress,
}: {
  Icon: ComponentType<IconProps>;
  label: string;
  onPress: () => void;
}) => {
  const { brand } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="min-h-11 flex-row items-center gap-3 rounded-field px-3 py-3.5 active:bg-ink-700"
    >
      <Icon color={brand} size={20} />
      <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} className="flex-1 text-base text-ink-50">
        {label}
      </Text>
    </Pressable>
  );
};

/** "Save as a meal": its name, then saved with every food at the amount it was logged. */
const SaveMealForm = ({
  userId,
  entries,
  meal,
  onSaved,
}: {
  userId: string;
  entries: readonly FoodLog[];
  meal: Meal;
  onSaved: () => void;
}) => {
  const t = useT();
  const toast = useToast();
  const form = useSaveForm<{ name: string }>({
    kind: 'create',
    // The meal's own name to start from: a value, not a placeholder.
    defaultValues: { name: t(`diary.meal.${meal}`) },
    normalize: (v) => ({ name: v.name.trim() }),
    onSave: ({ name }) => {
      createSavedMeal(userId, name, entries);
      // It lands in the add sheet's My foods, out of sight from here.
      toast.success(t('savedMeal.saved'));
      onSaved();
    },
  });
  return (
    <SheetForm
      onApply={() => form.submit()}
      applyLabel={t('savedMeal.saveButton')}
      applyDisabled={!form.canSave}
      dirty={form.isDirty}
    >
      <ControlledInput
        control={form.control}
        name="name"
        rules={{ validate: (v) => v.trim().length >= 1 }}
        label={t('savedMeal.name')}
        hint={t('savedMeal.nameHint')}
        maxLength={NAME_MAX}
        selectTextOnFocus
        returnKeyType="done"
        onSubmitEditing={() => form.submit()}
      />
    </SheetForm>
  );
};

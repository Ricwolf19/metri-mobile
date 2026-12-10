import { Text, View } from 'react-native';

import { XIcon } from '@/components/icons';
import { Card, IconButton, Input, Select, UnitSuffix } from '@/components/ui';
import { ITEM_TITLE, META_TEXT } from '@/components/ui/typography';
import { useI18n, useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { GRAM_UNIT, sameWeight, unitChoices, type FoodUnits, type UnitChoice } from '../amounts';
import { useCatalogLookup } from '../catalog';
import { unitLabel } from '../food-log';
import { draftGrams, lineFromDraft, type LineDraft } from '../food-lines';
import { entryLabel } from '../foods';

type Props = {
  lines: readonly LineDraft[];
  /** What each line's food is counted in (`useFoodUnits`). */
  unitsOf: (foodId: string | null) => FoodUnits | null;
  onAmount: (index: number, text: string) => void;
  /** Counted in another unit (its weight, `amounts.ts`): the same grams written in it. */
  onUnit: (index: number, unitG: number) => void;
  onRemove: (index: number) => void;
};

/** The units a line offers: its food's, and the one it is counted in even when the food no
 * longer lists it (a serving of that weight). */
const choicesFor = (line: LineDraft, food: FoodUnits | null): UnitChoice[] => {
  const choices = unitChoices(food);
  return choices.some((c) => sameWeight(c.unitG, line.unitG))
    ? choices
    : [{ kind: 'serving', unitG: line.unitG }, ...choices];
};

/**
 * The foods of a recipe or a saved meal, each its name over its calories (and its grams, when it
 * is counted in a serving or a household portion), its amount and what that amount counts —
 * grams, the food's serving or one of its household portions, the food's own equivalences — (a
 * quick add has none: its numbers stand) and an × that takes it out of the draft. Every change
 * shows in the totals at once; nothing is written until the screen's Save.
 */
export const FoodLinesCard = ({ lines, unitsOf, onAmount, onUnit, onRemove }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const lookup = useCatalogLookup();
  const { muted } = useTheme();
  return (
    <Card className="gap-0 py-1">
      {lines.map((line, i) => {
        const name = entryLabel(line, lookup, locale);
        const stored = lineFromDraft(line);
        const grams = draftGrams(line);
        const choices = line.per100 ? choicesFor(line, unitsOf(line.foodId)) : [];
        const inGrams = choices.length < 2;
        const meta = !line.per100
          ? t('foodLine.noWeight', { kcal: line.fixed?.kcal ?? 0 })
          : stored
            ? sameWeight(line.unitG, GRAM_UNIT) || grams == null
              ? t('foodLog.kcal', { n: stored.kcal })
              : `${t('foodLog.kcal', { n: stored.kcal })} · ${t('foodLog.gramsAmount', { g: grams })}`
            : '—';
        return (
          <View
            key={line.key}
            className={['py-3', i > 0 ? 'border-t border-ink-700' : ''].join(' ')}
          >
            <View className="min-h-11 flex-row items-center">
              <View className="min-w-0 flex-1 pr-2">
                <Text className={ITEM_TITLE} numberOfLines={2}>
                  {name}
                </Text>
                <Text className={META_TEXT}>{meta}</Text>
              </View>
              <IconButton
                tone="ghost"
                icon={<XIcon color={muted} size={16} />}
                onPress={() => onRemove(i)}
                accessibilityLabel={t('foodLine.remove', { food: name })}
              />
            </View>
            {line.per100 ? (
              <View className="mt-2 flex-row items-start gap-2">
                <View className={inGrams ? 'w-28' : 'w-24'}>
                  <Input
                    value={line.amount}
                    onChangeText={(v) => onAmount(i, v)}
                    keyboardType="decimal-pad"
                    maxLength={7}
                    selectTextOnFocus
                    accessibilityLabel={t('foodLine.amount', { food: name })}
                    rightSlot={inGrams ? <UnitSuffix label="g" /> : undefined}
                  />
                </View>
                {inGrams ? null : (
                  <View className="min-w-0 flex-1">
                    <Select
                      items={choices.map((c) => ({
                        value: String(c.unitG),
                        label: unitLabel(c, t, locale),
                      }))}
                      value={String(choices.find((c) => sameWeight(c.unitG, line.unitG))?.unitG)}
                      onChange={(v) => onUnit(i, Number(v))}
                      accessibilityLabel={t('foodLine.unit', { food: name })}
                    />
                  </View>
                )}
              </View>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
};

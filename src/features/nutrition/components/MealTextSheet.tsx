import type { Href } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { Text, View, type TextInput } from 'react-native';

import { useOpenKey, useSaveForm } from '@/components/form';
import { Card, Input, Sheet, SheetForm } from '@/components/ui';
import { HINT_TEXT, LABEL_TEXT, LEAD_TEXT } from '@/components/ui/typography';
import type { Meal } from '@/db/schema';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { haptic } from '@/lib/haptics';
import { useDebounced } from '@/lib/useDebounced';
import { useFocusAfterOpen } from '@/lib/useFocusAfterOpen';

import { sumTotals } from '../diary';
import { addMealEntries } from '../food-log.repo';
import type { Food } from '../foods';
import { applyChoice, draftEntries, parseMealText, type MealTextItem } from '../meal-text';
import { usePhaseTargets } from '../useDiary';
import { useMealTextCatalog } from '../useMealTextCatalog';
import { FoodDetailSheet, type DetailTarget } from './FoodDetailSheet';
import { FoodMatchSheet } from './FoodMatchSheet';
import { MacroStats } from './MacroStats';
import { MealDraftRow } from './MealDraftRow';

/** The drafts are read again after this pause in the typing (or the dictation). */
const PARSE_DEBOUNCE_MS = 300;
/** A meal's worth of words; past it, a second description is the clearer way. */
const MAX_TEXT = 400;

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  /** The diary day the foods go to. */
  date: string;
  /** The meal they go to: the add sheet's. */
  meal: Meal;
  /** Added: the host closes (the add sheet, or the add screen goes back). */
  onLogged: () => void;
  /** Off to another screen from a food's detail (its own form): the host closes first. */
  onLeave: (href: Href) => void;
};

type Draft = { text: string };

/**
 * A meal described in words, typed or dictated through the keyboard's microphone — metri never
 * asks for the microphone itself. The words are read into drafts as they come (`parseMealText`,
 * offline): each food with its amount and calories, picked again or resized by a tap, and the
 * words that found nothing said so, with a search. "Add N foods" writes every matched draft to
 * the meal in ONE transaction (`addMealEntries`), once. Full height at one stop, so the drafts
 * growing under the field never resize the sheet.
 */
export const MealTextSheet = ({ visible, onClose, ...props }: Props) => {
  const t = useT();
  // A blank description on every opening; the words stay drawn while the close plays.
  const openKey = useOpenKey(visible);
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('mealText.title')}
      snapPoints={['100%']}
      fill
    >
      <MealTextForm key={openKey} open={visible} {...props} />
    </Sheet>
  );
};

const MealTextForm = ({
  open,
  userId,
  date,
  meal,
  onLogged,
  onLeave,
}: Omit<Props, 'visible' | 'onClose'> & { open: boolean }) => {
  const t = useT();
  const catalog = useMealTextCatalog(userId);
  const targets = usePhaseTargets(userId);
  const inputRef = useRef<TextInput | null>(null);
  // Inside the sheet's Modal `autoFocus` would fire before Android shows it.
  useFocusAfterOpen(inputRef, open);
  /** Foods picked, by the words they were picked for (a new amount keeps them). */
  const [picked, setPicked] = useState<ReadonlyMap<string, Food>>(() => new Map());
  /** Amounts set in a food's detail, by the draft. */
  const [sized, setSized] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [picking, setPicking] = useState<MealTextItem | null>(null);
  const [sizing, setSizing] = useState<{ key: string; target: DetailTarget } | null>(null);
  const mealName = t(`diary.meal.${meal}`);

  const resolve = (items: readonly MealTextItem[]): MealTextItem[] =>
    items.map((item) =>
      applyChoice(
        item,
        { food: picked.get(item.foodKey), grams: sized.get(item.key) },
        catalog.portions,
      ),
    );

  const form = useSaveForm<Draft>({
    kind: 'create',
    defaultValues: { text: '' },
    onSave: (v) => {
      // What was typed, read as the drafts show it: the button waits for the last keystroke.
      const entries = draftEntries(resolve(parseMealText(v.text, catalog)));
      if (!entries.length) return false;
      addMealEntries(userId, { date, meal, items: entries });
      haptic('confirm');
      // Behind the sheets: the diary that shows them is out of sight.
      announce(
        entries.length === 1
          ? t('mealText.loggedOne', { meal: mealName })
          : t('mealText.logged', { count: entries.length, meal: mealName }),
      );
      onLogged();
    },
  });
  const text = useWatch({ control: form.control, name: 'text' });
  const settled = useDebounced(text, PARSE_DEBOUNCE_MS);
  const items = useMemo(() => parseMealText(settled, catalog), [settled, catalog]);
  const drafts = resolve(items);
  const entries = draftEntries(drafts);
  const unmatched = drafts.some((d) => d.kind === 'unmatched');
  const reading = settled !== text;

  const label =
    entries.length > 1
      ? t('mealText.log', { count: entries.length, meal: mealName })
      : entries.length === 1
        ? t('mealText.logOne', { meal: mealName })
        : t('diary.addTo', { meal: mealName });

  return (
    <>
      <SheetForm
        onApply={() => form.submit()}
        applyLabel={label}
        applyDisabled={!form.canSave || !entries.length || reading}
        dirty={form.isDirty}
      >
        <Text className={LEAD_TEXT}>{t('mealText.lead')}</Text>
        <View className="mt-4">
          {/* RHF's own Controller: the field's ref is also the one the open focuses. */}
          <Controller
            control={form.control}
            name="text"
            render={({ field }) => (
              <Input
                ref={(el) => {
                  field.ref(el);
                  inputRef.current = el;
                }}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                label={t('mealText.field')}
                hint={t('mealText.hint')}
                multiline
                maxLength={MAX_TEXT}
              />
            )}
          />
        </View>

        {drafts.length ? (
          <View className="mt-6">
            <Text accessibilityRole="header" className={`mb-2 ${LABEL_TEXT}`}>
              {t('mealText.found')}
            </Text>
            {/* Clipped: a pressed row's fill keeps to the card's corners. */}
            <Card padded={false} className="overflow-hidden">
              {drafts.map((item, i) => (
                <MealDraftRow
                  key={item.key}
                  item={item}
                  divided={i > 0}
                  onPick={() => setPicking(item)}
                  onAmount={() => {
                    if (item.kind !== 'matched') return;
                    setSizing({
                      key: item.key,
                      target: { kind: 'food', food: item.food, grams: item.amount.grams },
                    });
                  }}
                />
              ))}
            </Card>
            {unmatched ? (
              <Text className={`mt-2 ${HINT_TEXT}`}>{t('mealText.leftOut')}</Text>
            ) : null}
          </View>
        ) : null}

        {entries.length ? (
          <MacroStats className="mt-6" macros={sumTotals(entries)} targets={targets} />
        ) : null}
      </SheetForm>

      {/* Beside the form, not in its scroll: sheets over this one. */}
      <FoodMatchSheet
        item={picking}
        search={catalog.search}
        onClose={() => setPicking(null)}
        onPick={(food) => {
          if (!picking) return;
          const { foodKey, key } = picking;
          setPicked((m) => new Map(m).set(foodKey, food));
          // Another food: its amount is read from the words again.
          setSized((m) => {
            const next = new Map(m);
            next.delete(key);
            return next;
          });
        }}
      />
      <FoodDetailSheet
        userId={userId}
        target={sizing?.target ?? null}
        meal={meal}
        confirmLabel={t('mealText.useAmount')}
        onClose={() => setSizing(null)}
        onLog={(_, grams) => {
          if (sizing) setSized((m) => new Map(m).set(sizing.key, grams));
          setSizing(null);
        }}
        onLeave={onLeave}
      />
    </>
  );
};

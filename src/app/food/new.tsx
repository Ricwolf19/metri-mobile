import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Text, View } from 'react-native';

import { ControlledInput, useSaveForm } from '@/components/form';
import { TopBar } from '@/components/TopBar';
import {
  Button,
  HoldButton,
  Screen,
  SectionLabel,
  SourceTag,
  UnitSuffix,
  useToast,
  useUnsavedGuard,
} from '@/components/ui';
import { HINT_TEXT, LEAD_TEXT } from '@/components/ui/typography';
import type { CustomFood } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useAuth } from '@/features/auth/auth-context';
import { LabelScan } from '@/features/nutrition/components/LabelScan';
import { canonicalCode } from '@/features/nutrition/barcode';
import { createFoodWithCode, foodCodesQuery } from '@/features/nutrition/barcode.repo';
import {
  createCustomFood,
  customFoodQuery,
  deleteCustomFood,
  updateCustomFood,
  type CustomFoodInput,
} from '@/features/nutrition/food-log.repo';
import { catalogFood } from '@/features/nutrition/catalog';
import { labelFields, type LabelReading } from '@/features/nutrition/label-parse';
import { packagedFoodName, packagedRowById, type PackagedRow } from '@/features/nutrition/packaged';
import { useI18n, useT } from '@/i18n';
import { announce } from '@/lib/announce';

const num = (raw: string): number => {
  const v = Number(raw.replace(',', '.'));
  return Number.isFinite(v) && v >= 0 ? v : 0;
};

type FoodDraft = {
  name: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  serving: string;
};

type NumberField = Exclude<keyof FoodDraft, 'name'>;

const BLANK: FoodDraft = {
  name: '',
  kcal: '',
  protein: '',
  carbs: '',
  fat: '',
  fiber: '',
  serving: '100',
};

/** A stored label back as the form's text. */
const draftOf = (food: CustomFoodInput): FoodDraft => ({
  name: food.name,
  kcal: String(food.kcal),
  protein: String(food.proteinG),
  carbs: String(food.carbsG),
  fat: String(food.fatG),
  fiber: String(food.fiberG),
  serving: String(food.servingG),
});

const inputOf = (v: FoodDraft): CustomFoodInput => ({
  name: v.name.trim(),
  kcal: num(v.kcal),
  proteinG: num(v.protein),
  carbsG: num(v.carbs),
  fatG: num(v.fat),
  fiberG: num(v.fiber),
  servingG: num(v.serving) || 100,
});

/** A packaged product's row as the form's text: what its label states, an unknown left blank. */
const draftOfPackaged = (row: PackagedRow): FoodDraft => {
  const text = (n: number | null) => (n == null ? '' : String(n));
  return {
    name: packagedFoodName(row),
    kcal: text(row.kcal),
    protein: text(row.proteinG),
    carbs: text(row.carbsG),
    fat: text(row.fatG),
    fiber: text(row.fiberG),
    serving: text(row.servingG) || '100',
  };
};

/**
 * A food from its label: per-100 g values, exactly as printed on the package. The ways in: blank
 * (New food), one of the lifter's own foods to correct (`?id=`, the food detail's "Edit this
 * food"), a catalogue food as a starting copy (`?from=<slug>`, "Save a copy to edit") — the
 * catalogue itself stays as USDA published it — and a scanned package: a packaged product or a
 * partial label as the copy (`?from=off:<code>`), or a code found nowhere (`?code=`). A food made
 * from a package carries its code (`food_barcodes`), so the next scan finds it. Entries already
 * logged keep their snapshot whatever this form saves.
 */
const NewFood = () => {
  const t = useT();
  const { locale } = useI18n();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ id?: string; from?: string; code?: string }>();
  const { id, from } = params;
  const userId = user?.id ?? '';
  // Deps: the user resolves after mount (`useLiveQuery`'s rule).
  const { data } = useLiveQuery(customFoodQuery(userId, id ?? ''), [userId, id]);
  // The food as last seen: deleting it from this form must not unmount the form mid-leave.
  const [kept, setKept] = useState<CustomFood | null>(null);
  if (data[0] && data[0] !== kept) setKept(data[0]);

  if (!user) return null;

  const own = id ? (data[0] ?? kept) : null;
  if (id && !own) {
    return (
      <Screen contentClassName="px-5" header={<TopBar showBack title={t('foodLog.editTitle')} />}>
        <Text className="mt-8 text-sm text-ink-300">{t('foodLog.foodGone')}</Text>
      </Screen>
    );
  }
  const copy = !own && from ? catalogFood(from) : undefined;
  const packaged = !own && from ? packagedRowById(from) : null;
  // The package's code the new food will carry: the scanned product's, or a code found nowhere.
  const code = own
    ? null
    : packaged
      ? packaged.code
      : typeof params.code === 'string'
        ? canonicalCode(params.code)
        : null;
  const seed = own
    ? draftOf(own)
    : copy
      ? draftOf({ ...copy, name: locale === 'es' ? copy.es : copy.en })
      : packaged
        ? draftOfPackaged(packaged)
        : BLANK;

  return (
    <FoodForm
      key={own?.id ?? copy?.id ?? (code ? `code:${code}` : 'new')}
      userId={user.id}
      own={own}
      seed={seed}
      code={code}
    />
  );
};

const FoodForm = ({
  userId,
  own,
  seed,
  code,
}: {
  userId: string;
  /** The lifter's food being corrected; null for a new one (blank or a copy). */
  own: CustomFood | null;
  seed: FoodDraft;
  /** A new food's package code, linked on save (`food_barcodes`); null when none was scanned. */
  code: string | null;
}) => {
  const t = useT();
  const router = useRouter();
  const toast = useToast();
  // A new food: `create`, one food per visit — a double tap on Save used to store two. A
  // correction: `edit`, Save once something changed, and leaving with changes asks first.
  const form = useSaveForm<FoodDraft>({
    kind: own ? 'edit' : 'create',
    defaultValues: seed,
    normalize: (v) => ({ ...v, name: v.name.trim() }),
    onSave: (v) => {
      if (own) {
        updateCustomFood(own.id, inputOf(v));
        announce(t('diary.foodSaved'));
      } else {
        if (code) createFoodWithCode(userId, inputOf(v), code);
        else createCustomFood(userId, inputOf(v));
        // Back where it was made the food sits in My foods, out of sight until that tab is open.
        toast.success(t('diary.foodSaved'));
      }
      guard.leave(() => router.back());
    },
  });
  const guard = useUnsavedGuard({ dirty: own != null && form.isDirty, onSave: form.saveNow });
  // The codes a scan finds this food by: the one it is being made with, or those it carries.
  const { data: linked } = useLiveQuery(foodCodesQuery(userId, own?.id ?? ''), [userId, own?.id]);
  const codes = code ? [code] : linked.map((l) => l.code);

  // What a label scan wrote in each field: its tag stays until the field is edited.
  const [scanned, setScanned] = useState<Partial<Record<NumberField, string>>>({});
  const values = useWatch({ control: form.control });
  const onScan = (reading: LabelReading) => {
    const filled: Partial<Record<NumberField, string>> = {};
    for (const [name, value] of Object.entries(labelFields(reading)) as [NumberField, number][]) {
      filled[name] = String(value);
      form.setValue(name, String(value), { shouldDirty: true, shouldValidate: true });
    }
    setScanned((prev) => ({ ...prev, ...filled }));
  };

  // The unit sits in the field, not the label: "Protein g" wrapped in Spanish and the
  // rows' fields fell out of line.
  const field = (
    label: string,
    name: NumberField,
    { unit, required = false }: { unit?: string; required?: boolean } = {},
  ) => (
    <View className="flex-1">
      <ControlledInput
        control={form.control}
        name={name}
        rules={required ? { validate: (v) => num(v) > 0 } : undefined}
        label={label}
        accessibilityLabel={unit ? `${label} (${unit})` : label}
        rightSlot={unit ? <UnitSuffix label={unit} /> : undefined}
        keyboardType="decimal-pad"
        maxLength={6}
      />
      {scanned[name] !== undefined && values[name] === scanned[name] ? (
        <SourceTag label={t('labelScan.fromLabel')} />
      ) : null}
    </View>
  );

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={
        <TopBar
          showBack
          title={own ? t('foodLog.editTitle') : t('diary.newFood')}
          subtitle={t('diary.newFoodSubtitle')}
        />
      }
      footer={
        <Button
          label={t('editor.save')}
          variant="brand"
          fullWidth
          disabled={!form.canSave}
          onPress={() => form.submit()}
        />
      }
    >
      {/* A form: the screen is its container, every section's fields on the page itself
          (owner's call, 2026-12-03). */}
      <SectionLabel label={t('diary.foodName')} className="mt-2" />
      <ControlledInput
        control={form.control}
        name="name"
        rules={{ validate: (v) => v.trim().length >= 2 }}
        // Named by the section label above it.
        accessibilityLabel={t('diary.foodName')}
        maxLength={60}
      />
      {codes.map((c) => (
        <Text key={c} className={`mt-2 ${HINT_TEXT}`}>
          {t('barcode.linked', { code: c })}
        </Text>
      ))}

      {own ? null : <LabelScan onRead={onScan} />}

      <SectionLabel label={t('diary.per100Label')} hint={t('diary.per100Hint')} />
      <View className="gap-3">
        <View className="flex-row items-start gap-2">
          {field(t('goal.kcal'), 'kcal', { required: true })}
          {field(t('goal.protein'), 'protein', { unit: 'g' })}
        </View>
        <View className="flex-row items-start gap-2">
          {field(t('goal.carbs'), 'carbs', { unit: 'g' })}
          {field(t('goal.fat'), 'fat', { unit: 'g' })}
        </View>
        <View className="flex-row items-start gap-2">
          {field(t('diary.fiber'), 'fiber', { unit: 'g' })}
          {field(t('diary.servingG'), 'serving', { unit: 'g' })}
        </View>
        <Text className={HINT_TEXT}>{t('diary.servingHint')}</Text>
      </View>

      {own ? (
        <>
          <Text className={`mt-6 ${LEAD_TEXT}`}>{t('foodLog.editNote')}</Text>
          <View className="mt-4">
            <HoldButton
              label={t('diary.deleteFood')}
              onComplete={() => {
                deleteCustomFood(own.id);
                announce(t('diary.foodDeleted'));
                guard.leave(() => router.back());
              }}
            />
          </View>
        </>
      ) : null}
    </Screen>
  );
};

export default NewFood;

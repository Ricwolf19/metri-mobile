import { useRouter } from 'expo-router';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { ShareIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import {
  Button,
  Card,
  ChipRow,
  ClampedText,
  EmptyState,
  RangeField,
  Screen,
  ScreenLead,
  SectionLabel,
  SegmentedControl,
  Select,
  SourceTag,
  TextLink,
  useToast,
} from '@/components/ui';
import { SCREEN_GUTTER } from '@/components/ui/gutter';
import { BODY_TEXT, HINT_TEXT, ITEM_TITLE, LABEL_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { useI18n, useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useEquipmentUnits, useUnits } from '@/lib/useUnits';
import { useTheme } from '@/theme/theme-context';

import { calcFormat } from '../_shared';
import { CALC_CONTENT } from '../content';
import { energySnapshot } from '../energy-snapshot';
import { storeEnergySnapshot } from '../energy-snapshot.repo';
import { readCalcFacts } from '../facts.repo';
import { calculationHistoryQuery, keptValue, recordCalculation } from '../history.repo';
import { seedCalcValues, withDefaults } from '../prefill';
import { type ActivityLevel, type BmrFormula, type Sex, bodyFatNavy } from '../math';
import { type CalcUnits, metricValue, scaleOf, shownValue, valuesIn } from '../measures';
import { CALCULATORS } from '../registry';
import {
  type CalcChart as ChartSpec,
  type CalcField,
  type CalcId,
  type CalcValues,
  type NumberField as NumberFieldSpec,
  fieldInUse,
} from '../types';
import { CalcChart } from './CalcChart';
import { CalcShareSheet } from './CalcShareSheet';
import { PrefillNotice } from './PrefillNotice';

/** Reserved height per chart kind (size="lg") — the plate stack, bar rows or
 * gauge can redraw with every input without ever resizing the layout. */
const CHART_HEIGHT: Record<ChartSpec['kind'], number> = {
  scale: 265,
  split: 115,
  bars: 200,
  ring: 185,
  barbell: 135,
};

/** A number field: metrifitness.com's, through the shared `RangeField` (label and value, − field +,
 * a slider over the field's range), in the lifter's unit. It holds and reports kg and cm: the
 * value the maths reads. */
const NumberField = ({
  field,
  value,
  units,
  onChange,
  disabled,
}: {
  field: NumberFieldSpec;
  value: number | string;
  units: CalcUnits;
  onChange: (v: number | string) => void;
  disabled: boolean;
}) => {
  const t = useT();
  const scale = scaleOf(field, units);
  return (
    <RangeField
      label={t(field.labelKey)}
      unit={scale.unit}
      min={scale.min}
      max={scale.max}
      step={scale.step ?? 1}
      value={shownValue(field, Number(value) || 0, units)}
      onChange={(shown) => onChange(metricValue(field, shown, units))}
      disabled={disabled}
    />
  );
};

const FieldControl = ({
  field,
  value,
  units,
  onChange,
  disabled,
}: {
  field: CalcField;
  value: number | string;
  units: CalcUnits;
  onChange: (v: number | string) => void;
  disabled: boolean;
}) => {
  const t = useT();
  if (field.kind === 'number') {
    return (
      <NumberField
        field={field}
        value={value}
        units={units}
        onChange={onChange}
        disabled={disabled}
      />
    );
  }
  const items = field.options.map((o) => ({ value: o.value, label: t(o.labelKey, o.labelVars) }));
  // Few options fit a segmented control; more open a dropdown.
  if (items.length <= 3) {
    return (
      <SegmentedControl
        label={t(field.labelKey)}
        segments={items}
        value={String(value)}
        onChange={(val) => onChange(val)}
        disabled={disabled}
      />
    );
  }
  return (
    <Select
      label={t(field.labelKey)}
      items={items}
      value={String(value)}
      onChange={(val) => onChange(val)}
      disabled={disabled}
    />
  );
};

/** One input. A field the current formula ignores (`usedWhen`) stays visible
 * but disabled, with one line saying why, rather than disappearing: the form
 * keeps its shape when the formula or sex changes. Under a number field, as on
 * metrifitness.com: its quick values as chips, and its hint — what the value is, the
 * calculator that finds it, or a one-tap switch of a sibling field. Last, while it
 * still holds what the lifter's data filled in, the tag that says so: above the chips,
 * its line vanishing on the first edit would pull the slider out from under the finger. */
const Field = ({
  field,
  values,
  units,
  prefilled,
  onChange,
  onSet,
}: {
  field: CalcField;
  values: CalcValues;
  units: CalcUnits;
  /** Still the value the lifter's data filled in (`seedCalcValues`), untouched since. */
  prefilled: boolean;
  /** The field's new value, in kg and cm. */
  onChange: (v: number | string) => void;
  /** A hint's one-tap change to another field. */
  onSet: (name: string, v: string) => void;
}) => {
  const t = useT();
  const router = useRouter();
  const { num } = useNumberFormat();
  const inUse = fieldInUse(field, values);
  const number = field.kind === 'number' ? field : null;
  const scale = number ? scaleOf(number, units) : null;
  const presets = scale?.presets ?? [];
  const current = number ? shownValue(number, Number(values[field.name]), units) : NaN;
  const hint = number?.hint;
  const route = hint?.route;
  const set = hint?.set && values[hint.set.field] !== hint.set.value ? hint.set : null;
  return (
    <View>
      <FieldControl
        field={field}
        value={values[field.name]}
        units={units}
        onChange={onChange}
        disabled={!inUse}
      />
      {number && presets.length ? (
        <View className="mt-2">
          <ChipRow
            bleed={SCREEN_GUTTER}
            items={presets.map((p) => ({
              value: String(p),
              label: scale?.unit ? `${num(p)} ${scale.unit}` : num(p),
            }))}
            value={presets.includes(current) ? String(current) : null}
            onChange={(v) => onChange(metricValue(number, Number(v), units))}
            // The quick values follow their field: inert while the formula ignores it.
            disabled={!inUse}
            accessibilityLabel={t('calc.quickValues', { field: t(field.labelKey) })}
          />
        </View>
      ) : null}
      {!inUse && field.usedWhen?.reasonKey ? (
        <Text className={`mt-1.5 ${HINT_TEXT}`}>{t(field.usedWhen.reasonKey)}</Text>
      ) : null}
      {hint ? (
        <View className="mt-2 gap-1.5">
          <Text className={HINT_TEXT}>{t(hint.key)}</Text>
          {route ? (
            <TextLink
              label={t(route.labelKey)}
              onPress={() =>
                router.push({ pathname: '/calculators/[id]', params: { id: route.id } })
              }
            />
          ) : null}
          {set ? (
            <TextLink label={t(set.labelKey)} onPress={() => onSet(set.field, set.value)} />
          ) : null}
        </View>
      ) : null}
      {prefilled ? <SourceTag /> : null}
    </View>
  );
};

/** Ruled by default: the reading runs paragraph after paragraph, and the line parts its sections. */
const Section = ({
  title,
  paragraphs,
  rule = true,
}: {
  title: string;
  paragraphs: string[];
  rule?: boolean;
}) => {
  if (!paragraphs.length) return null;
  return (
    <View>
      <SectionLabel label={title} rule={rule} />
      <View className="gap-2">
        {paragraphs.map((p, i) => (
          <ClampedText key={i} lines={4} className={BODY_TEXT}>
            {p}
          </ClampedText>
        ))}
      </View>
    </View>
  );
};

export const Calculator = ({ id, docId }: { id: CalcId; docId?: string }) => {
  const t = useT();
  const { locale } = useI18n();
  const { user, updateMyProfile, reload } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const config = CALCULATORS[id];
  const content = CALC_CONTENT[id][locale];

  // The body's unit (kg with cm, lb with inches) and the gym's (the bar's loads).
  const { units: body } = useUnits();
  const { units: equipment } = useEquipmentUnits();
  const units = useMemo<CalcUnits>(() => ({ body, equipment }), [body, equipment]);

  // Seeded once, on open, from what the phone knows (profile, latest logs,
  // the active phase, kept runs); nothing re-seeds under the lifter's edits.
  // Held in kg and cm, so a unit switch meanwhile only rewrites the fields.
  // `prefilled` names the fields that still hold what those facts filled in:
  // a field's first edit takes it off, and the notice goes with the last one.
  const [form, setForm] = useState<{ held: CalcValues; prefilled: readonly string[] }>(() => {
    const seed = seedCalcValues(config, user ? readCalcFacts(user, CALCULATORS) : null, units);
    return { held: seed.values, prefilled: seed.filled };
  });
  const { held, prefilled } = form;
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const { muted } = useTheme();
  const setValue = (name: string, v: number | string) =>
    setForm((prev) =>
      // A press that leaves the value as it was is no edit: the field is still the lifter's data.
      prev.held[name] === v
        ? prev
        : {
            held: { ...prev.held, [name]: v },
            prefilled: prev.prefilled.filter((n) => n !== name),
          },
    );
  // "Use defaults": what the facts filled (and nothing the lifter edited) back on the
  // calculator's defaults in the units shown now. Nothing stored changes.
  const restoreDefaults = () => {
    setForm((prev) => ({
      held: withDefaults(config, prev.held, prev.prefilled, units),
      prefilled: [],
    }));
    announce(t('calc.prefillCleared'));
  };
  // What the fields show and the maths reads: in range for the unit shown now.
  const values = useMemo(() => valuesIn(config, held, units), [config, held, units]);

  const { style } = useNumberFormat();
  const result = useMemo(
    () => config.compute(values, calcFormat(style), units),
    [config, values, style, units],
  );
  const { date } = useDateFormat();
  const { data: history } = useLiveQuery(calculationHistoryQuery(user?.id ?? '', id), [
    user?.id,
    id,
  ]);

  // A few calculators feed the rest of the app (the energy card, Katch/FFMI prefills,
  // the water target on Nutrition). Offer to persist their result.
  const num = (k: string) => Number(values[k]) || 0;
  const str = (k: string) => String(values[k] ?? '');
  const savable = !!user && (id === 'tdee' || id === 'bodyfat' || id === 'water');
  const onSave = () => {
    if (!user || !result) return;
    // A water run needs nothing more: the kept run IS the target, re-read from its inputs.
    if (id === 'tdee') {
      const snap = energySnapshot({
        formula: str('formula') as BmrFormula,
        sex: str('sex') as Sex,
        activityLevel: str('activity') as ActivityLevel,
        weightKg: num('weight'),
        heightCm: num('height'),
        age: num('age'),
        bodyFatPct: num('bodyFat'),
      });
      if (!snap) return;
      storeEnergySnapshot(user.id, snap);
      reload();
    } else if (id === 'bodyfat') {
      const bf = bodyFatNavy({
        sex: str('sex') as Sex,
        heightCm: num('height'),
        neckCm: num('neck'),
        waistCm: num('waist'),
        hipCm: num('hip'),
      });
      if (bf <= 0) return;
      updateMyProfile({ bodyFatPct: bf });
    }
    recordCalculation(
      user.id,
      id,
      { ...values },
      keptValue(result.primaryValue, result.primaryUnit),
    );
    toast.success(t(id === 'water' ? 'calc.savedWaterToast' : 'calc.savedToast'));
    router.back();
  };

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-12"
      header={<TopBar showBack title={content.h1} docId={docId} />}
    >
      <ScreenLead text={content.tagline} />

      {/* Actions sit on top, ahead of everything whose height follows the
          inputs (the result, its note and rows, the disabled-field reasons),
          so they never move while the calculator is in use. Present for the
          whole visit — disabled while there's no result — never appearing
          and disappearing with the values. */}
      {/* Share is every calculator's, as on metrifitness.com (owner's call, 2026-12-03): the
          card, the web calculator on the same inputs, the link to its result. */}
      <View className="mb-5 flex-row flex-wrap gap-2">
        {savable ? (
          <Button
            label={t(id === 'water' ? 'calc.saveWaterTarget' : 'calc.saveProfile')}
            variant="brandSoft"
            size="sm"
            fullWidth={false}
            disabled={!result}
            onPress={onSave}
          />
        ) : null}
        <Button
          label={t('calcShare.action')}
          variant="secondary"
          size="sm"
          fullWidth={false}
          disabled={!result}
          leftIcon={<ShareIcon color={muted} size={16} />}
          onPress={() => setSharing(true)}
        />
      </View>
      <CalcShareSheet
        visible={sharing}
        onClose={() => setSharing(false)}
        config={config}
        title={content.h1}
        values={values}
        units={units}
        result={result}
      />

      {/* Live result */}
      {result ? (
        <View className="overflow-hidden rounded-card border border-brand/20 bg-ink-850 p-5">
          <Text className={LABEL_TEXT}>{t(result.primaryLabelKey)}</Text>
          <View className="mt-1 flex-row items-baseline">
            <Text className="font-mono-medium text-4xl text-brand">{result.primaryValue}</Text>
            {result.primaryUnit ? (
              <Text className="ml-1 text-lg text-ink-300">{result.primaryUnit}</Text>
            ) : null}
          </View>
          {result.noteKey ? (
            <View className="mt-3 flex-row items-start gap-2 self-start rounded-field border border-brand/30 bg-brand/10 px-3 py-2">
              <View className="mt-2 h-1.5 w-1.5 rounded-full bg-brand" />
              <Text className="shrink text-xs font-sans-semibold leading-5 text-brand">
                {t(result.noteKey, result.noteVars)}
              </Text>
            </View>
          ) : null}

          {/* Fixed height per chart kind: input changes never resize the area. */}
          {result.chart ? (
            <View
              style={{ height: CHART_HEIGHT[result.chart.kind] }}
              className="mt-5 justify-center"
            >
              <CalcChart chart={result.chart} size="lg" />
            </View>
          ) : null}

          {result.rows && result.rows.length > 0 ? (
            <View className="mt-5 gap-2 border-t border-ink-700 pt-4">
              {result.rows.map((row, i) => (
                <View key={i} className="flex-row items-center justify-between">
                  <Text className="min-w-0 flex-1 pr-3 text-sm text-ink-300">
                    {row.labelKey ? t(row.labelKey) : row.label}
                  </Text>
                  <Text className="shrink-0 font-mono text-sm text-ink-50">{row.value}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : (
        <EmptyState hint={t('calc.emptyPrompt')} />
      )}

      {/* Above the inputs it speaks for, as on metrifitness.com; gone once dismissed, used or
          left with nothing to speak for (every filled field edited). */}
      {prefilled.length > 0 && !noticeDismissed ? (
        <View className="mt-6">
          <PrefillNotice
            onDismiss={() => setNoticeDismissed(true)}
            onUseDefaults={restoreDefaults}
          />
        </View>
      ) : null}

      {/* Inputs */}
      <View className="mt-6 gap-6">
        {config.fields.map((field) => (
          <Field
            key={field.name}
            field={field}
            values={values}
            units={units}
            prefilled={prefilled.includes(field.name)}
            onChange={(v) => setValue(field.name, v)}
            onSet={setValue}
          />
        ))}
      </View>

      {history?.length ? (
        <View>
          <SectionLabel label={t('calc.history')} rule />
          <Card className="gap-3">
            {history.map((h) => (
              <View key={h.id} className="flex-row items-center justify-between">
                <Text className="min-w-0 flex-1 pr-3 text-sm text-ink-300">
                  {date(h.createdAt)}
                </Text>
                <Text className="shrink-0 font-mono text-sm text-ink-50">{h.primaryValue}</Text>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {/* Educational content */}
      {/* The reading starts with a line after the inputs; under the history's card, its edge. */}
      <Section title={t('calc.overviewTitle')} paragraphs={content.about} rule={!history?.length} />
      {content.formula ? (
        <View>
          <SectionLabel label={t('calc.formula')} rule />
          <Card padded surface="sunken">
            <Text className="font-mono text-[13px] leading-5 text-ink-50">{content.formula}</Text>
          </Card>
          {docId ? (
            <TextLink
              className="mt-2"
              label={t('calc.readGuide')}
              onPress={() => router.push({ pathname: '/docs/[id]', params: { id: docId } })}
            />
          ) : null}
        </View>
      ) : null}
      <Section title={t('calc.howTitle')} paragraphs={content.how} />
      <Section title={t('calc.interpretTitle')} paragraphs={content.interpret} />

      {content.faq.length > 0 ? (
        <View>
          <SectionLabel label={t('calc.faqTitle')} rule />
          {/* Questions and answers to read, none to open: rows on the surface between
              hairlines, never a card each (owner's call, 2026-12-03). */}
          {content.faq.map((item, i) => (
            <View key={i} className={i > 0 ? 'mt-4 border-t border-ink-700 pt-4' : ''}>
              <Text className={ITEM_TITLE}>{item.q}</Text>
              <ClampedText lines={4} className={`mt-1.5 ${BODY_TEXT}`}>
                {item.a}
              </ClampedText>
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
};

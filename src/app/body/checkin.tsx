import { and, eq } from 'drizzle-orm';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Pressable, Text, View } from 'react-native';

import { ControlledInput, useSaveForm } from '@/components/form';
import { TopBar } from '@/components/TopBar';
import {
  Button,
  Card,
  DatePicker,
  HoldButton,
  Screen,
  SectionLabel,
  UnitSuffix,
  useUnsavedGuard,
} from '@/components/ui';
import { BODY_TEXT, CARD_TITLE, HINT_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { db } from '@/db/client';
import { bodyMeasurements, bodyMetrics } from '@/db/schema';
import { useAuth } from '@/features/auth/auth-context';
import { BODY_MANUALS } from '@/features/body/manuals';
import { ManualButton } from '@/features/manuals/ManualButton';
import { lbToKg } from '@/features/bmr/calc';
import {
  formulaFromProfile,
  profileEnergySnapshot,
  readingUpdatesProfile,
} from '@/features/calculators/energy-snapshot';
import { storeEnergySnapshot } from '@/features/calculators/energy-snapshot.repo';
import { saveMeasurements } from '@/features/body/body-measurements.repo';
import { calcFormat } from '@/features/calculators/_shared';
import { keptValue, recordCalculation } from '@/features/calculators/history.repo';
import { deleteBodyMetric, saveBodyMetric } from '@/features/body/body-metrics.repo';
import {
  checkinChanges,
  checkinOpenDay,
  normalizeCheckin,
  parseReading,
  type CheckinDraft,
} from '@/features/body/checkin-draft';
import { SiteField } from '@/features/body/components/SiteField';
import { SiteHowSheet } from '@/features/body/components/SiteHowSheet';
import { navyFromTape } from '@/features/body/navy';
import {
  checkinSites,
  MEASUREMENT_SITES,
  regionColor,
  regionLabelKey,
  sitesByRegion,
  type SiteId,
} from '@/features/body/sites';
import { fromCm, lengthUnitFor, toCm } from '@/features/body/units';
import { dateFromKey, localDateKey } from '@/features/training/dates';
import { fromKg } from '@/features/training/progression';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { settings } from '@/lib/storage';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useTodayKey } from '@/lib/useTodayKey';

/** The check-in's "before you start", in the order a lifter meets them. */
const BEFORE_KEYS = [
  'body.before.when',
  'body.before.tape',
  'body.before.stand',
  'body.before.side',
  'body.before.twice',
] as const;

/**
 * What is already saved for a day, as the strings the form edits, and the sites the day shows:
 * the check-in's own, plus any other the day holds a reading for (`checkinSites`).
 */
const loadDraft = (userId: string, date: string, units: 'kg' | 'lb') => {
  const [metric] = db
    .select()
    .from(bodyMetrics)
    .where(and(eq(bodyMetrics.userId, userId), eq(bodyMetrics.date, date)))
    .all();
  const tape = db
    .select()
    .from(bodyMeasurements)
    .where(and(eq(bodyMeasurements.userId, userId), eq(bodyMeasurements.date, date)))
    .all();
  const sites = checkinSites(tape.map((r) => r.site));
  const draft: CheckinDraft = {
    weight: metric?.weightKg != null ? String(fromKg(metric.weightKg, units)) : '',
    sites: {},
  };
  for (const site of sites) {
    const row = tape.find((r) => r.site === site);
    if (row) draft.sites[site] = String(fromCm(row.valueCm, units));
  }
  return { draft, sites, metricId: metric?.id ?? null };
};

/**
 * The weekly check-in: scale and tape in one sitting, for any day. Picking a
 * past date — or arriving with one (`date`) — loads what was saved then, so
 * this screen is also how a day is corrected or removed. Save writes only what changed against that day.
 */
const BodyCheckin = () => {
  const t = useT();
  const router = useRouter();
  const { user, updateMyProfile, reload } = useAuth();
  const { dateKey } = useDateFormat();
  const { style } = useNumberFormat();
  // A kept result is written as the calculator writes its own.
  const fmt = calcFormat(style);
  const today = useTodayKey();
  const units = settings.getUnits();
  const userId = user?.id ?? '';

  // A link may open a past day (the timeline's weigh-in and tape rows); a bad
  // or future date opens today.
  const params = useLocalSearchParams<{ date?: string }>();
  const [date, setDate] = useState(() => checkinOpenDay(params.date, today));
  const [pickingDate, setPickingDate] = useState(false);
  const [loaded, setLoaded] = useState(() => loadDraft(userId, date, units));
  const { sites } = loaded;
  // The how-to sheet's site outlives its close, so the sheet falls with its words.
  const [how, setHow] = useState<{ site: SiteId | null; open: boolean }>({
    site: null,
    open: false,
  });

  // Body fat from a tape (US Navy method). A complete tape is saved
  // automatically with the day — the estimate and the calculator agree by
  // construction (both run the same formula on the same values).
  const navyPct = (draft: CheckinDraft): number | null => {
    const typedCm: Partial<Record<SiteId, number>> = {};
    for (const site of sites) {
      const typed = parseReading(draft.sites[site]);
      if (typed != null) typedCm[site] = toCm(typed, units);
    }
    const navy = navyFromTape({
      latestCm: typedCm,
      sex: user?.sex ?? null,
      heightCm: user?.heightCm ?? null,
    });
    return navy && 'pct' in navy ? navy.pct : null;
  };

  // What the kept body-fat entry lists as its inputs — the calculator's field names.
  const tapeInputs = (draft: CheckinDraft): Record<string, number | string> => {
    const out: Record<string, number | string> = {};
    if (user?.sex) out.sex = user.sex;
    if (user?.heightCm) out.height = user.heightCm;
    for (const [site, field] of [
      ['neck', 'neck'],
      ['waist', 'waist'],
      ['hips', 'hip'],
    ] as const) {
      const typed = parseReading(draft.sites[site]);
      if (typed != null) out[field] = toCm(typed, units);
    }
    return out;
  };

  const save = (draft: CheckinDraft) => {
    const changes = checkinChanges(loaded.draft, draft, sites);
    const toKg = (n: number) => (units === 'lb' ? lbToKg(n) : n);
    if (changes.weight != null) {
      saveBodyMetric(userId, date, { weightKg: Math.round(toKg(changes.weight) * 100) / 100 });
    }
    const tapeChanged = Object.keys(changes.tape).length > 0;
    if (tapeChanged) {
      saveMeasurements(
        userId,
        date,
        Object.fromEntries(
          Object.entries(changes.tape).map(([site, n]) => [
            site,
            n == null ? null : toCm(n, units),
          ]),
        ),
      );
    }

    // A complete tape auto-fills body fat (Navy) and, with a complete profile,
    // the TDEE snapshot — no manual calculator round-trip. Body fat is recorded
    // only when the tape changed (the same tape is the same estimate); the TDEE
    // follows a changed weight too. The profile only follows a reading dated
    // today: correcting a past day must not roll the current weight and body
    // fat back.
    const pct = navyPct(draft);
    const current = readingUpdatesProfile(date, today);
    if (pct != null) {
      if (tapeChanged) {
        saveBodyMetric(userId, date, { bodyFatPct: pct });
        recordCalculation(userId, 'bodyfat', tapeInputs(draft), keptValue(fmt(pct), '%'));
        if (current) updateMyProfile({ bodyFatPct: pct });
      }
      const typedWeight = parseReading(draft.weight);
      const kg = typedWeight != null ? toKg(typedWeight) : null;
      const snap =
        current && user ? profileEnergySnapshot(user, { weightKg: kg, bodyFatPct: pct }) : null;
      if (snap) {
        recordCalculation(
          userId,
          'tdee',
          {
            weight: snap.weightKg,
            height: snap.heightCm,
            age: snap.age,
            activity: snap.activityLevel ?? '',
            formula: formulaFromProfile(snap.bmrFormula),
          },
          keptValue(fmt(Math.round(snap.tdee)), 'kcal'),
        );
        storeEnergySnapshot(userId, snap);
        reload();
      }
    }
    // What the day holds now is the baseline for the next change.
    setLoaded(loadDraft(userId, date, units));
    announce(t('body.checkinSaved'));
  };

  const form = useSaveForm<CheckinDraft>({
    defaultValues: loaded.draft,
    normalize: (draft) => normalizeCheckin(draft, sites),
    onSave: save,
  });
  const draft = useWatch({ control: form.control }) as CheckinDraft;

  const guard = useUnsavedGuard({ dirty: form.isDirty, onSave: form.saveNow });

  if (!user) return null;

  const changeDate = (next: Date) => {
    // The future has no readings; clamp instead of refusing the wheel.
    const key = localDateKey(next) > today ? today : localDateKey(next);
    const fresh = loadDraft(userId, key, units);
    setDate(key);
    setLoaded(fresh);
    form.reset(fresh.draft);
  };

  const removeDay = () => {
    if (loaded.metricId) deleteBodyMetric(loaded.metricId);
    // Every catalogue site, not only the fields shown: "this day's readings" is all of them.
    saveMeasurements(
      userId,
      date,
      Object.fromEntries(MEASUREMENT_SITES.map((s) => [s.id, null])) as Partial<
        Record<SiteId, null>
      >,
    );
    announce(t('body.dayDeleted'));
    changeDate(dateFromKey(date));
  };

  const hasSaved = loaded.metricId != null || Object.keys(loaded.draft.sites).length > 0;

  const navyNow = navyPct(draft);
  const lengthUnit = lengthUnitFor(units);

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={t('body.checkin')} subtitle={t('body.checkinSubtitle')} />}
      footer={
        <Button
          label={t('editor.save')}
          variant="brand"
          fullWidth
          disabled={!form.canSave}
          onPress={() => {
            if (form.saveNow()) guard.leave(() => router.back());
          }}
        />
      }
    >
      {/* A form: the screen is its container, every section on the page itself (owner's call,
          2026-12-03 — the cards only boxed one field each, and the day's wheel, a box of its
          own, sat in a second one). */}
      <SectionLabel label={t('body.day')} className="mt-2" />
      <Pressable
        onPress={() => setPickingDate((v) => !v)}
        accessibilityRole="button"
        // A row 44 dp tall, the date giving way before the action: a long date in Spanish at a
        // large font ran into "Cambiar", and only the line of text took the tap.
        className="min-h-11 flex-row items-center gap-3"
      >
        <Text className={`min-w-0 flex-1 ${CARD_TITLE}`}>{dateKey(date)}</Text>
        <Text className="shrink-0 text-sm text-brand">
          {pickingDate ? t('common.done') : t('body.changeDay')}
        </Text>
      </Pressable>
      {pickingDate ? (
        <View className="mt-3">
          <DatePicker value={dateFromKey(date)} onChange={changeDate} yearsBack={3} />
        </View>
      ) : null}

      {/* Every section past the first is ruled: on a form with no cards, the line is
          where one ends (owner's request, 2026-12-21). The tape's regions keep their rails. */}
      <SectionLabel label={t('body.weight')} hint={t('body.weighInHint')} rule />
      <ControlledInput
        control={form.control}
        name="weight"
        // The section above is its visible name; the unit rides inside the box.
        accessibilityLabel={`${t('body.weight')} (${units})`}
        rightSlot={<UnitSuffix label={units} />}
        keyboardType="decimal-pad"
        maxLength={6}
      />

      <SectionLabel
        label={t('body.tape')}
        hint={t('body.tapeHint')}
        info={<ManualButton manual={BODY_MANUALS.checkin} />}
        rule
      />
      <Card className="gap-2">
        <Text accessibilityRole="header" className={ITEM_TITLE}>
          {t('body.beforeTitle')}
        </Text>
        {BEFORE_KEYS.map((key) => (
          <View key={key} className="flex-row gap-2.5">
            <Text importantForAccessibility="no" className="text-sm leading-6 text-ink-400">
              •
            </Text>
            <Text className={`flex-1 ${BODY_TEXT}`}>{t(key)}</Text>
          </View>
        ))}
      </Card>
      {/* Grouped by region (owner's request, 2026-12-21: one wall of like fields): each group
          headed by its name and its colour, the colour running down its edge, and every site
          marked on a figure. The name carries it; the colour only helps the eye. */}
      {sitesByRegion(sites).map(({ region, sites: regionSites }) => (
        <View key={region} className="mt-7">
          <View accessible accessibilityRole="header" className="flex-row items-center gap-2.5">
            <View
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: regionColor(region) }}
            />
            <Text className="text-base font-sans-bold text-ink-50">
              {t(regionLabelKey(region))}
            </Text>
          </View>
          <View
            className="ml-1 mt-3 gap-6 border-l-2 pl-4"
            style={{ borderLeftColor: regionColor(region) }}
          >
            {regionSites.map((site) => (
              <SiteField
                key={site}
                site={site}
                control={form.control}
                unit={lengthUnit}
                onHow={(next) => setHow({ site: next, open: true })}
              />
            ))}
          </View>
        </View>
      ))}
      <SiteHowSheet
        site={how.site}
        visible={how.open}
        onClose={() => setHow((h) => ({ ...h, open: false }))}
      />

      {navyNow != null ? (
        <View className="mt-4">
          <Text className={BODY_TEXT}>{t('body.navyEstimate', { n: navyNow })}</Text>
          <Text className={`mt-1 ${HINT_TEXT}`}>{t('body.navyAutoSaved')}</Text>
        </View>
      ) : null}

      <SectionLabel label={t('body.photos')} hint={t('body.photosHint')} rule />
      <Button
        label={t('body.openPhotos')}
        variant="secondary"
        onPress={() => router.push('/progress')}
      />

      {hasSaved ? (
        <View className="mt-8">
          <HoldButton label={t('body.deleteDay')} onComplete={removeDay} />
        </View>
      ) : null}
    </Screen>
  );
};

export default BodyCheckin;

import { createMMKV } from 'react-native-mmkv';

import { DAY_MS } from './date';
import { parseNumberFormat, type NumberFormat } from './number-format';
import { parseJson, parseJsonArray } from './safe-json';

/**
 * MMKV — fast, synchronous key-value storage.
 *
 * Used for small values that must be read instantly without a flash on launch
 * (theme, units, onboarding flags, "last weight" cache). It does NOT replace
 * SQLite, which remains the relational source of truth. Requires a development
 * build; MMKV does not work in Expo Go.
 */
export const storage = createMMKV({ id: 'metri' });

export type Units = 'kg' | 'lb';
export type LocaleCode = 'en' | 'es';
export type ClockFormat = '24' | '12';

export const SettingKeys = {
  // The app-wide unit: body weight, goals, check-ins, calculators.
  units: 'settings.units',
  // The unit of the kit: sets, plates, bars, dumbbells, stacks, training
  // volume. Absent = follows `units` (a gym can be lb in a kg country).
  equipmentUnits: 'settings.equipmentUnits',
  // The gym's dumbbell rack per unit, as the lifter described it (see training/ladder).
  dumbbellRack: 'training.dumbbellRack',
  locale: 'settings.locale',
  // `settings.theme` is retired (the app is dark only since 2026-10-20): never reuse the id.
  clock: 'settings.clock',
  // Read reactively through `useDateFormat`.
  dateFormat: 'settings.dateFormat',
  // Held by the i18n provider (`t` writes numbers too); read through `useNumberFormat`.
  numberFormat: 'settings.numberFormat',
  // `settings.pinnedActions` is retired (Home's quick actions are gone since 2026-12-01):
  // never reuse the id.
  // `body.proSites` is retired (the check-in asks every lifter for the same sites since
  // 2026-12-21, features/body/sites): never reuse the id.
  onboarded: 'settings.onboarded',
  premiumIntroSeen: 'settings.premiumIntroSeen',
  dismissedAnnouncements: 'announcements.dismissed',
  notificationsEnabled: 'settings.notificationsEnabled',
  localBannerSnoozedUntil: 'settings.localBannerSnoozedUntil',
  // `settings.workoutLayout` is retired (the session has one view): never reuse the id.
  weightStep: 'settings.weightStep',
  repsStep: 'settings.repsStep',
  // `settings.restStep` is retired (the rest timer's ± opens one sheet since 2026-12-10,
  // training/rest-adjust): never reuse the id.
  // Whether the live set row opens prefilled; absent = automatic (off on metri
  // Foundations, see training/set-prefill `prefillEnabled`). Read through `useSetPrefill`.
  setPrefill: 'training.setPrefill',
  // The programs whose sessions show the set suggestion: a JSON list of template
  // program ids, custom programs only; absent = off everywhere (see training/
  // set-suggestion `suggestionEnabled`). Read through `useSuggestionSetting`.
  setSuggestion: 'training.setSuggestion',
  // `metrics.layout` is retired (the Metrics tab has one fixed order since 2026-12-01): never
  // reuse the id.
  // `settings.showExerciseArt` is retired (illustrations live on the exercise screen only).
  widgetPromoSnoozedUntil: 'widget.promoSnoozedUntil',
  docsPromoSnoozedUntil: 'docs.promoSnoozedUntil',
  // The guides read to their end on this device: a JSON list of doc ids (see docs/read-marks).
  docsRead: 'docs.read',
  sessionUserId: 'auth.userId',
  // One-shot: seed body_metrics from progress-photo weights (see body-metrics.repo).
  bodyMetricsBackfilled: 'body.metricsBackfilled',
  // In-flight rest timer (see features/training/rest-state).
  activeRest: 'training.activeRest',
  // The last rest the lifter ended, until the next set records it (see features/training/rest-taken).
  restTaken: 'training.restTaken',
  // The six answers that suggest a program, as JSON, and whether the popup that offers them before
  // a first start was shown (see features/training/programs/program-fit).
  programFit: 'training.programFit',
  programFitAsked: 'training.programFitAsked',
  // In-flight workout session (see features/training/session-state).
  activeSession: 'training.activeSession',
  // `notif.checkinHold` and `notif.trainingHold` are retired (the session check-in and the
  // training-time reminder went on 2026-12-01): never reuse the ids.
  // Latest known release payload + when it was fetched (see features/release).
  // `release.latest` (the version-only cache) is retired: never reuse that id.
  latestReleasePayload: 'release.payload',
  latestReleaseCheckedAt: 'release.checkedAt',
  // Last version announced by a system notification / hidden from Home.
  releaseNotified: 'release.notified',
  releaseDismissed: 'release.dismissed',
  // The last downloaded OTA update (its id) and the last APK version offered by the popup at open.
  updatePrompted: 'release.updatePrompted',
  apkPrompted: 'release.apkPrompted',
  // Release-announcement emails, mirrored to the account profile.
  releaseEmails: 'release.emails',
  // Training days written to metri's own phone calendar (see features/calendar).
  calendarSync: 'calendar.sync',
  // The calendar metri created + the events it wrote, so a re-sync only diffs.
  calendarState: 'calendar.state',
  // Private sections that ask for the phone's biometrics / PIN (see features/app-lock).
  lockPhotos: 'lock.photos',
  lockSettings: 'lock.settings',
  // The progress camera's overlay (pose guide or last photo, shown, strength) as JSON, read
  // through `readOverlayLook` (features/photos/capture-flow).
  captureOverlay: 'photos.captureOverlay',
  // An opt-in online feature's switch (see features/online): absent until the lifter decides
  // (the feature's invite shows), then their on/off. Read through `useOnlineFeature`.
  onlineFoodSearch: 'online.foodSearch',
  // metri's own food list and meal ideas in the diary (see features/nutrition/built-in): absent is
  // off, so a diary starts with only the lifter's foods.
  builtInFoods: 'nutrition.builtInFoods',
  // The inbox (see features/inbox): the notes worked out today, as a versioned JSON cache, a
  // JSON list of the note ids read, the deleted marks (`{ id, at, purged? }`; a bare id list
  // from before 2026-12-03 still reads) and a JSON list of the what's-new ids seen.
  inboxMessages: 'inbox.messages',
  inboxRead: 'inbox.read',
  inboxDismissed: 'inbox.dismissed',
  inboxNewsSeen: 'inbox.newsSeen',
  // The last laid-out height of each `Deferred` block, per window width and font scale: a
  // capped JSON map (see components/ui/deferred-heights), so its placeholder holds that height.
  deferredHeights: 'ui.deferredHeights',
  // `quiz.scores` is retired (the knowledge check lives on metrifitness.com): never reuse the id.
} as const;

/** Every unit's dumbbell rack as stored; an unreadable value reads as none described. */
const storedRacks = (): Record<string, unknown> => {
  const racks = parseJson<unknown>(storage.getString(SettingKeys.dumbbellRack), null);
  return racks && typeof racks === 'object' && !Array.isArray(racks)
    ? (racks as Record<string, unknown>)
    : {};
};

/** Typed accessors for every `SettingKeys` entry — screens never touch `storage` directly. */
export const settings = {
  getUnits(): Units {
    return (storage.getString(SettingKeys.units) as Units) ?? 'kg';
  },
  setUnits(units: Units) {
    storage.set(SettingKeys.units, units);
  },
  /** The equipment unit; until chosen it follows the app-wide one. */
  getEquipmentUnits(): Units {
    return (storage.getString(SettingKeys.equipmentUnits) as Units) ?? settings.getUnits();
  },
  /** The described dumbbell rack of `unit`, unvalidated — read it through `dumbbellRack`. */
  getDumbbellRack(unit: Units): unknown {
    return storedRacks()[unit] ?? null;
  },
  setDumbbellRack(unit: Units, rack: unknown) {
    storage.set(SettingKeys.dumbbellRack, JSON.stringify({ ...storedRacks(), [unit]: rack }));
  },
  /** The user's saved locale, or null if they've never chosen one (use device default). */
  getLocale(): LocaleCode | null {
    return (storage.getString(SettingKeys.locale) as LocaleCode) ?? null;
  },
  setLocale(locale: LocaleCode) {
    storage.set(SettingKeys.locale, locale);
  },
  hasBackfilledBodyMetrics(): boolean {
    return storage.getBoolean(SettingKeys.bodyMetricsBackfilled) ?? false;
  },
  markBodyMetricsBackfilled() {
    storage.set(SettingKeys.bodyMetricsBackfilled, true);
  },
  // Local-mode card snooze deadline (epoch ms) — Home's carousel; the id is the banner's.
  getLocalBannerSnoozedUntil(): number {
    return storage.getNumber(SettingKeys.localBannerSnoozedUntil) ?? 0;
  },
  snoozeLocalBanner(days = 14) {
    storage.set(SettingKeys.localBannerSnoozedUntil, Date.now() + days * DAY_MS);
  },
  // Widget card snooze deadline (epoch ms) — Home's carousel.
  getWidgetPromoSnoozedUntil(): number {
    return storage.getNumber(SettingKeys.widgetPromoSnoozedUntil) ?? 0;
  },
  snoozeWidgetPromo(days = 14) {
    storage.set(SettingKeys.widgetPromoSnoozedUntil, Date.now() + days * DAY_MS);
  },
  // "Learn before you lift" card snooze deadline (epoch ms) — Home's carousel.
  getDocsPromoSnoozedUntil(): number {
    return storage.getNumber(SettingKeys.docsPromoSnoozedUntil) ?? 0;
  },
  snoozeDocsPromo(days = 30) {
    storage.set(SettingKeys.docsPromoSnoozedUntil, Date.now() + days * DAY_MS);
  },
  /** Plate jump and rep jump the ± buttons apply; a lifter's does not change per set. */
  getWeightStep(): number {
    return storage.getNumber(SettingKeys.weightStep) ?? 5;
  },
  setWeightStep(value: number) {
    storage.set(SettingKeys.weightStep, value);
  },
  getRepsStep(): number {
    return storage.getNumber(SettingKeys.repsStep) ?? 1;
  },
  setRepsStep(value: number) {
    storage.set(SettingKeys.repsStep, value);
  },
  getClockFormat(): ClockFormat {
    return (storage.getString(SettingKeys.clock) as ClockFormat) ?? '24';
  },
  setClockFormat(clock: ClockFormat) {
    storage.set(SettingKeys.clock, clock);
  },
  /** How numbers read (see lib/number-format); absent or unknown = 'system'. */
  getNumberFormat(): NumberFormat {
    return parseNumberFormat(storage.getString(SettingKeys.numberFormat));
  },
  setNumberFormat(format: NumberFormat) {
    storage.set(SettingKeys.numberFormat, format);
  },
  hasOnboarded(): boolean {
    return storage.getBoolean(SettingKeys.onboarded) ?? false;
  },
  setOnboarded(value: boolean) {
    storage.set(SettingKeys.onboarded, value);
  },
  hasSeenPremiumIntro(): boolean {
    return storage.getBoolean(SettingKeys.premiumIntroSeen) ?? false;
  },
  setPremiumIntroSeen(value: boolean) {
    storage.set(SettingKeys.premiumIntroSeen, value);
  },
  /** Announcement ids the user dismissed (see features/announcements). */
  getDismissedAnnouncements(): string[] {
    return parseJsonArray<string>(storage.getString(SettingKeys.dismissedAnnouncements), []);
  },
  addDismissedAnnouncement(id: string) {
    const seen = new Set(settings.getDismissedAnnouncements());
    seen.add(id);
    storage.set(SettingKeys.dismissedAnnouncements, JSON.stringify([...seen]));
  },
  /** Master switch for app-scheduled notifications (reminders). Default on;
   * the OS permission is still requested lazily the first time it matters. */
  getNotificationsEnabled(): boolean {
    return storage.getBoolean(SettingKeys.notificationsEnabled) ?? true;
  },
  setNotificationsEnabled(value: boolean) {
    storage.set(SettingKeys.notificationsEnabled, value);
  },
  /** Cached `/api/latest-version` payload, unvalidated — run it through
   * `parseLatestRelease` (see features/release). */
  getLatestReleasePayload(): unknown {
    return parseJson<unknown>(storage.getString(SettingKeys.latestReleasePayload), null);
  },
  setLatestReleasePayload(payload: unknown) {
    storage.set(SettingKeys.latestReleasePayload, JSON.stringify(payload));
  },
  getLatestReleaseCheckedAt(): number {
    return storage.getNumber(SettingKeys.latestReleaseCheckedAt) ?? 0;
  },
  setLatestReleaseCheckedAt(at: number) {
    storage.set(SettingKeys.latestReleaseCheckedAt, at);
  },
  getReleaseNotified(): string | null {
    return storage.getString(SettingKeys.releaseNotified) ?? null;
  },
  setReleaseNotified(version: string) {
    storage.set(SettingKeys.releaseNotified, version);
  },
  /** The release version whose Home card the user hid (the next version shows again). */
  getReleaseDismissed(): string | null {
    return storage.getString(SettingKeys.releaseDismissed) ?? null;
  },
  setReleaseDismissed(version: string) {
    storage.set(SettingKeys.releaseDismissed, version);
  },
  /** The id of the downloaded OTA update the popup was last shown for (once per update). */
  /** Unvalidated: read through `readFitAnswers`. */
  getProgramFit(): unknown {
    return parseJson<unknown>(storage.getString(SettingKeys.programFit), null);
  },
  setProgramFit(answers: unknown) {
    storage.set(SettingKeys.programFit, JSON.stringify(answers));
  },
  hasAskedProgramFit(): boolean {
    return storage.getBoolean(SettingKeys.programFitAsked) ?? false;
  },
  setProgramFitAsked() {
    storage.set(SettingKeys.programFitAsked, true);
  },
  getUpdatePrompted(): string | null {
    return storage.getString(SettingKeys.updatePrompted) ?? null;
  },
  setUpdatePrompted(updateId: string) {
    storage.set(SettingKeys.updatePrompted, updateId);
  },
  /** The release version the new-APK popup was last shown for (once per version). */
  getApkPrompted(): string | null {
    return storage.getString(SettingKeys.apkPrompted) ?? null;
  },
  setApkPrompted(version: string) {
    storage.set(SettingKeys.apkPrompted, version);
  },
  /** Release-announcement emails for accounts. Default on (the server's default too). */
  getReleaseEmails(): boolean {
    return storage.getBoolean(SettingKeys.releaseEmails) ?? true;
  },
  setReleaseEmails(value: boolean) {
    storage.set(SettingKeys.releaseEmails, value);
  },
  /** Training days mirrored into metri's own calendar on this phone. Off until switched on. */
  getCalendarSync(): boolean {
    return storage.getBoolean(SettingKeys.calendarSync) ?? false;
  },
  setCalendarSync(value: boolean) {
    storage.set(SettingKeys.calendarSync, value);
  },
  /** What the last calendar sync wrote, unvalidated — read through `features/calendar`. */
  getCalendarState(): unknown {
    return parseJson<unknown>(storage.getString(SettingKeys.calendarState), null);
  },
  setCalendarState(state: unknown) {
    storage.set(SettingKeys.calendarState, JSON.stringify(state));
  },
  clearCalendarState() {
    storage.remove(SettingKeys.calendarState);
  },
  /** Whether a private section asks to unlock. Only the choice is stored, never a credential. */
  getSectionLock(section: 'photos' | 'settings'): boolean {
    return (
      storage.getBoolean(
        section === 'photos' ? SettingKeys.lockPhotos : SettingKeys.lockSettings,
      ) ?? false
    );
  },
  setSectionLock(section: 'photos' | 'settings', value: boolean) {
    storage.set(section === 'photos' ? SettingKeys.lockPhotos : SettingKeys.lockSettings, value);
  },
  /** The progress camera's overlay as stored, unvalidated — read it through `readOverlayLook`. */
  getCaptureOverlay(): unknown {
    return parseJson<unknown>(storage.getString(SettingKeys.captureOverlay), null);
  },
  setCaptureOverlay(look: unknown) {
    storage.set(SettingKeys.captureOverlay, JSON.stringify(look));
  },
  /** Per-event notification config (see features/notifications/events). */
  getEventConfig<T>(eventId: string, defaults: T): T {
    const stored = parseJson<Partial<T> | null>(
      storage.getString(`notifications.event.${eventId}`),
      null,
    );
    return stored ? { ...defaults, ...stored } : defaults;
  },
  setEventConfig(eventId: string, config: unknown) {
    storage.set(`notifications.event.${eventId}`, JSON.stringify(config));
  },
  /** OS notification ids scheduled for an event (cancel-then-reschedule). */
  getEventIds(eventId: string): string[] {
    return parseJsonArray<string>(storage.getString(`notifications.ids.${eventId}`), []);
  },
  /** Forget a retired event entirely — its config and its scheduled ids. */
  clearEvent(eventId: string) {
    storage.remove(`notifications.event.${eventId}`);
    storage.remove(`notifications.ids.${eventId}`);
  },
  setEventIds(eventId: string, ids: string[]) {
    storage.set(`notifications.ids.${eventId}`, JSON.stringify(ids));
  },
};

/**
 * Auth session — the id of the signed-in user. Stored in MMKV so the app can
 * resolve "am I logged in?" synchronously on launch, with no spinner flash.
 */
export const session = {
  getUserId(): string | null {
    return storage.getString(SettingKeys.sessionUserId) ?? null;
  },
  setUserId(id: string) {
    storage.set(SettingKeys.sessionUserId, id);
  },
  clear() {
    storage.remove(SettingKeys.sessionUserId);
  },
};

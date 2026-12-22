import { useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { Card, Notice, SectionLabel, SwitchRow } from '@/components/ui';
import { useT, type TranslationKey } from '@/i18n';
import { settings } from '@/lib/storage';

import { canLock, LOCK_SECTIONS, setSectionLock, subscribeLock, type LockSection } from './lock';

const COPY: Record<LockSection, { label: TranslationKey; hint: TranslationKey }> = {
  photos: { label: 'lock.photos', hint: 'lock.photosHint' },
  settings: { label: 'lock.settings', hint: 'lock.settingsHint' },
};

const LockRow = ({ section, available }: { section: LockSection; available: boolean }) => {
  const t = useT();
  const on = useSyncExternalStore(subscribeLock, () => settings.getSectionLock(section));
  const toggle = (next: boolean) =>
    void setSectionLock(section, next, {
      message: t('lock.confirmPrompt'),
      cancel: t('common.cancel'),
    });
  return (
    <SwitchRow
      title={t(COPY[section].label)}
      body={t(COPY[section].hint)}
      value={on}
      onValueChange={toggle}
      disabled={!available && !on}
    />
  );
};

/**
 * The settings card for the private-section lock: one switch per section, each
 * flipped only after the phone's own unlock succeeds. A phone with no PIN,
 * pattern or biometric has nothing to unlock with, so the switches stay off
 * and say why (one already on stays reachable, so it can still be turned off).
 * `rule`: its heading's line, for the screen to set where the section above ends on the page.
 */
export const PrivacyLockCard = ({ rule = false }: { rule?: boolean }) => {
  const t = useT();
  const [available, setAvailable] = useState(true);
  useEffect(() => {
    let live = true;
    void canLock().then((ok) => {
      if (live) setAvailable(ok);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <SectionLabel label={t('lock.sectionTitle')} hint={t('lock.sectionHint')} rule={rule} />
      <Card>
        <View className="gap-4">
          {LOCK_SECTIONS.map((s) => (
            <LockRow key={s} section={s} available={available} />
          ))}
        </View>
        {available ? null : (
          <View className="mt-4">
            <Notice tone="warn" text={t('lock.unavailable')} />
          </View>
        )}
      </Card>
    </>
  );
};

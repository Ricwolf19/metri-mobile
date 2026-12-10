import { useRouter } from 'expo-router';
import { Text } from 'react-native';

import { CheckCircleIcon, PlusIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import { Screen, ScreenLead, SectionLabel } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useAuth } from '@/features/auth/auth-context';
import { ActiveInjuryRow } from '@/features/training/injuries/components/ActiveInjuryRow';
import { InjuryRow } from '@/features/training/injuries/components/InjuryRow';
import { injuriesQuery } from '@/features/training/injuries/injuries.repo';
import { problemName } from '@/features/training/injuries/locks';
import { useT } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';
import { useTheme } from '@/theme/theme-context';

/**
 * Every problem the lifter recorded (owner's call, 2026-12-10): the active
 * ones, then the past ones — each with its dates and how it was handled, a
 * tap from its whole history.
 */
const InjuriesScreen = () => {
  const t = useT();
  const router = useRouter();
  const { muted } = useTheme();
  const { dateKey } = useDateFormat();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { data: all } = useLiveQuery(injuriesQuery(userId), [userId]);
  if (!user) return null;
  const active = all.filter((i) => !i.resolvedOn);
  const past = all.filter((i) => i.resolvedOn);
  const open = (id: string) => router.push({ pathname: '/training/injury/[id]', params: { id } });

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-10"
      header={<TopBar showBack title={t('injury.title')} />}
    >
      <ScreenLead text={t('injury.listLead')} />

      <SectionLabel label={t('injury.active')} />
      {active.map((p) => (
        <ActiveInjuryRow key={p.id} problem={p} onPress={() => open(p.id)} />
      ))}
      {!active.length ? (
        <Text className={`mb-2 ${HINT_TEXT}`}>{t('injury.noneActive')}</Text>
      ) : null}
      <InjuryRow
        icon={<PlusIcon color={muted} size={20} />}
        title={t('injury.record')}
        sub={t('injury.recordSub')}
        onPress={() => router.push('/training/injury/new')}
      />

      <SectionLabel label={t('injury.past')} />
      {past.length ? (
        past.map((p) => (
          <InjuryRow
            key={p.id}
            icon={<CheckCircleIcon color={muted} size={20} />}
            title={problemName(p, t)}
            sub={[`${dateKey(p.startedOn)} – ${dateKey(p.resolvedOn ?? p.startedOn)}`, p.resolution]
              .filter(Boolean)
              .join(' · ')}
            onPress={() => open(p.id)}
          />
        ))
      ) : (
        <Text className={HINT_TEXT}>{t('injury.nonePast')}</Text>
      )}
    </Screen>
  );
};

export default InjuriesScreen;

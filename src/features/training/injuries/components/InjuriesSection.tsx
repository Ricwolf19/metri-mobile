import { useRouter } from 'expo-router';

import { HistoryIcon, PlusIcon, SwapIcon } from '@/components/icons';
import { SectionLabel } from '@/components/ui';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { exposedExercises } from '../adapt.repo';
import { injuriesQuery } from '../injuries.repo';
import { useInjuryLocks } from '../useInjuryLocks';
import { useRemainingProgram } from '../useRemainingProgram';
import { ActiveInjuryRow } from './ActiveInjuryRow';
import { InjuryRow } from './InjuryRow';

/**
 * The Train tab's "Injuries & pain" (owner's call, 2026-12-10): each active
 * problem (a tap opens it), the program's exercises they lock with the way to
 * adapt it, recording a new one, and the past ones once there are any.
 */
export const InjuriesSection = ({ userId }: { userId: string }) => {
  const t = useT();
  const router = useRouter();
  const { muted, brand } = useTheme();
  const { data: all } = useLiveQuery(injuriesQuery(userId), [userId]);
  const locks = useInjuryLocks(userId);
  const program = useRemainingProgram(userId);
  const active = all.filter((i) => !i.resolvedOn);
  const past = all.length - active.length;
  const exposed = program && active.length ? exposedExercises(program.rows, locks) : [];

  return (
    <>
      <SectionLabel label={t('injury.title')} hint={t('injury.sectionHint')} anchor="injuries" />
      {active.map((problem) => (
        <ActiveInjuryRow
          key={problem.id}
          problem={problem}
          onPress={() =>
            router.push({ pathname: '/training/injury/[id]', params: { id: problem.id } })
          }
        />
      ))}
      {exposed.length ? (
        <InjuryRow
          icon={<SwapIcon color={brand} size={20} />}
          title={t('injury.adaptCta')}
          sub={t('injury.lockedCount', { n: exposed.length })}
          onPress={() => router.push('/training/injury/adapt')}
        />
      ) : null}
      <InjuryRow
        icon={<PlusIcon color={muted} size={20} />}
        title={t('injury.record')}
        sub={t('injury.recordSub')}
        onPress={() => router.push('/training/injury/new')}
      />
      {past ? (
        <InjuryRow
          icon={<HistoryIcon color={muted} size={20} />}
          title={t('injury.history')}
          sub={t('injury.historyCount', { n: past })}
          onPress={() => router.push('/training/injuries')}
        />
      ) : null}
    </>
  );
};

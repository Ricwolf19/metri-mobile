import { WarningIcon } from '@/components/icons';
import type { Injury } from '@/db/schema';
import { useT } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';

import { LOCK_HEX, problemName } from '../locks';
import { InjuryRow } from './InjuryRow';

type Props = {
  problem: Pick<Injury, 'region' | 'side' | 'startedOn' | 'pain'>;
  onPress: () => void;
};

/** An active problem as the Train tab and the injuries page list it: the lock's glyph, its name, since when and the pain then. */
export const ActiveInjuryRow = ({ problem, onPress }: Props) => {
  const t = useT();
  const { dateKey } = useDateFormat();
  return (
    <InjuryRow
      icon={<WarningIcon color={LOCK_HEX} size={20} />}
      title={problemName(problem, t)}
      sub={`${t('injury.since', { date: dateKey(problem.startedOn) })} · ${t('injury.painOf', { n: problem.pain })}`}
      onPress={onPress}
    />
  );
};

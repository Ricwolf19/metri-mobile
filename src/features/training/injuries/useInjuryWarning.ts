import { useDialog } from '@/components/ui';
import type { DialogAction } from '@/components/ui/dialog-actions';
import { useT } from '@/i18n';

import { lockNames, type ExerciseLock } from './locks';

type Warning = {
  /** The exercise about to be loaded, as the screen names it. */
  exerciseName: string;
  lock: ExerciseLock;
  /** Offered first when the screen can swap the exercise right there (the session). */
  onSwap?: () => void;
  /** "Do it anyway", held: the lifter's call, never refused. */
  onProceed: () => void;
};

/**
 * The warning before a locked exercise is loaded (owner's call, 2026-12-10): you
 * reported this problem, the exercise loads that area, and a physiotherapist or
 * a specialist should see it for a diagnosis before it is loaded again. It never
 * diagnoses and never names a treatment. Then the way round it — a swap, where
 * the screen has one — or "Do it anyway" as a press-and-hold (a risk is never one
 * tap), and Cancel. A soft lock: nothing is refused.
 */
export const useInjuryWarning = () => {
  const dialog = useDialog();
  const t = useT();
  return ({ exerciseName, lock, onSwap, onProceed }: Warning) => {
    const actions: DialogAction[] = [
      ...(onSwap
        ? [{ label: t('injury.warnSwap'), style: 'confirm' as const, onPress: onSwap }]
        : []),
      { label: t('injury.warnAnyway'), style: 'destructive', onPress: onProceed },
      { label: t('common.cancel'), style: 'cancel' },
    ];
    dialog.show({
      title: t('injury.warnTitle', { name: exerciseName }),
      message: t('injury.warnBody', { problems: lockNames(lock, t) }),
      actions,
    });
  };
};

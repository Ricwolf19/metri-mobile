import { useDialog, useToast } from '@/components/ui';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useI18n, useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useBlockingTask } from '@/lib/useBlockingTask';

import { activeEnrollmentQuery } from './enroll';
import { presetProgramCopy } from './programs';
import { getProgram } from './programs.repo';
import { resumeEnrollment } from './resume.repo';

/**
 * Continue an ended program (`resumeEnrollment`) from any screen that offers it
 * (the Train tab, the program's page). A program running now is ended first,
 * so that is asked, naming it — the same answer as switching programs, and the
 * one ended can be continued in turn. The write runs behind
 * `<BlockingOverlay>`; a refusal (a program's session open, the copy gone) is
 * a toast, since the screen shows nothing of it. The caller renders the
 * overlay with `resuming` and `onShow`.
 */
export const useResumeProgram = (userId: string) => {
  const t = useT();
  const { locale } = useI18n();
  const dialog = useDialog();
  const toast = useToast();
  const blocking = useBlockingTask<'resuming'>();
  const { data: running } = useLiveQuery(activeEnrollmentQuery(userId), [userId]);

  const nameOf = (programId: string) => {
    const program = getProgram(programId);
    return presetProgramCopy(programId, locale)?.name ?? program?.name ?? '';
  };

  /** `onDone` runs once it is the running program again (a screen may leave for the tab). */
  const resume = (target: { id: string; programId: string }, onDone?: () => void) => {
    const go = () =>
      blocking.start('resuming', () => {
        const outcome = resumeEnrollment(userId, target.id);
        if (outcome === 'resumed') {
          // The tab shows the program again: said, never drawn (root "Editors").
          announce(t('resume.done'));
          onDone?.();
          return;
        }
        toast.error(t(outcome === 'sessionOpen' ? 'resume.sessionOpen' : 'resume.gone'));
      });
    const current = running[0];
    if (!current || current.id === target.id) {
      go();
      return;
    }
    dialog.confirm({
      title: t('resume.confirmTitle', { name: nameOf(target.programId) }),
      message: t('resume.confirmBody', { current: nameOf(current.programId) }),
      confirmLabel: t('resume.cta'),
      onConfirm: go,
    });
  };

  return { resuming: blocking.busy !== null, onShow: blocking.onShow, resume };
};

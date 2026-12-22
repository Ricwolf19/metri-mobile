import type { JumpItem } from '@/components/ui/section-jump';

/** Which of the Train tab's optional sections are on the page. */
type Shown = {
  /** The program running now. */
  program: boolean;
  /** No program runs, and an ended one can be picked up where it was left. */
  resume: boolean;
};

/**
 * The Train tab's jump row, in page order, listing only the sections on the
 * page (a chip with nothing under it would scroll nowhere): the program running
 * now — or, with none, the ended one to continue — then the free session and
 * the programs (owner's request, 2026-12-21: the catalogue is a screen of its
 * own; with nothing to run, the programs come before the free session), then
 * the sections always there — injuries & pain after the warm-ups (owner's
 * call, 2026-12-10) — the data row last (owner's call, 2026-12-03). Each id is
 * the `anchor` of its section's heading (the data row carries its own).
 */
export const trainingJumps = (shown: Shown): JumpItem[] => {
  const free = { id: 'free', label: 'freeSession.title' } as const;
  const programs = { id: 'programs', label: 'programs.title' } as const;
  return [
    ...(shown.program ? [{ id: 'program', label: 'training.currentProgram' } as const] : []),
    ...(!shown.program && shown.resume ? [{ id: 'program', label: 'resume.title' } as const] : []),
    ...(shown.program ? [free, programs] : [programs, free]),
    { id: 'warmups', label: 'jump.warmups' },
    { id: 'injuries', label: 'injury.jump' },
    { id: 'trainingData', label: 'jump.trainingData' },
  ];
};

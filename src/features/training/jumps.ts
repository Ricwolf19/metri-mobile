import type { JumpItem } from '@/components/ui/section-jump';

/** Which of the Train tab's optional sections are on the page. */
type Shown = { program: boolean; recommended: boolean; atHome: boolean };

/**
 * The Train tab's jump row, in page order, listing only the sections on the
 * page (a chip with nothing under it would scroll nowhere): the current
 * program while one runs, the ready-made plans and the home ones while any is
 * left to offer, then the sections always there — injuries & pain after the
 * warm-ups (owner's call, 2026-12-10) — the data row last (owner's call,
 * 2026-12-03). Each id is the `anchor` of its section's heading (the data
 * row carries its own).
 */
export const trainingJumps = (shown: Shown): JumpItem[] => [
  ...(shown.program ? [{ id: 'program', label: 'training.currentProgram' } as const] : []),
  ...(shown.recommended ? [{ id: 'recommended', label: 'jump.recommended' } as const] : []),
  ...(shown.atHome ? [{ id: 'atHome', label: 'training.atHome' } as const] : []),
  { id: 'yourPrograms', label: 'training.yourPrograms' },
  { id: 'warmups', label: 'jump.warmups' },
  { id: 'injuries', label: 'injury.jump' },
  { id: 'trainingData', label: 'jump.trainingData' },
];

import { useState } from 'react';

import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { haptic } from '@/lib/haptics';

/**
 * A ± preset kept as a device setting (`step-presets.ts`): its value, and
 * `keep`, which stores a new one and says so. The button shows the new preset,
 * so the confirmation is spoken, never toasted (docs/ui.md "Editors").
 */
export const useStepPreset = (
  read: () => number,
  write: (step: number) => void,
  /** The preset as the button writes it ("2.5", "45 s"), for the announcement. */
  text: (step: number) => string,
) => {
  const t = useT();
  const [preset, setPreset] = useState(read);
  const keep = (step: number) => {
    write(step);
    setPreset(step);
    haptic('confirm');
    announce(t('training.stepKept', { n: text(step) }));
  };
  return { preset, keep };
};

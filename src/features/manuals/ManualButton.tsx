import { useState } from 'react';

import { HelpIcon } from '@/components/icons';
import { IconButton } from '@/components/ui';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { ManualSheet } from './ManualSheet';
import type { Manual } from './types';

/**
 * The "?" beside a section's title (`SectionLabel`'s `info`) and the manual it
 * opens: a ghost glyph, so a heading keeps its weight, on a 44 dp target. The
 * sheet mounts on the first tap (it rises from a mount that is already open,
 * `Sheet`'s layout effect), so a tab with a "?" on every heading carries no
 * sheets until one is asked for — metrifitness.com's hint does the same.
 * Place it where a sheet can open: never inside another sheet, nor among the
 * session's set rows.
 */
export const ManualButton = ({ manual }: { manual: Manual }) => {
  const t = useT();
  const { muted } = useTheme();
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  return (
    <>
      <IconButton
        tone="ghost"
        icon={<HelpIcon color={muted} size={18} />}
        onPress={() => {
          setAsked(true);
          setOpen(true);
        }}
        accessibilityLabel={t('manual.open', { name: t(manual.title) })}
      />
      {asked ? <ManualSheet manual={manual} visible={open} onClose={() => setOpen(false)} /> : null}
    </>
  );
};

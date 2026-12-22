import { createContext, useContext, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { ChevronRightIcon, DatabaseIcon } from '@/components/icons';
import { PressableScale, ScrollArea, Sheet } from '@/components/ui';
import { useJumpAnchor } from '@/components/ui/SectionJump';
import { ITEM_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { whenNoSheet } from './sheet-job';

type Run = (job: () => void) => void;

const SheetJob = createContext<Run>((job) => job());

/**
 * How an option inside a data sheet runs: the sheet closes and the job starts once it is gone
 * (`whenNoSheet`) — its toast, its file picker, its review and its blocking overlay then show
 * over the tab, never under the sheet. Outside a `DataEntryRow` the job runs at once.
 */
export const useSheetJob = (): Run => useContext(SheetJob);

type Props = {
  /** The module's data, named: "Your training data", "Your food data". The sheet's title too. */
  title: string;
  /** What the sheet offers, under the title: "Export, import, fill it with AI" unless given
   * (Metrics' only exports). */
  line?: string;
  /** The jump-row stop this row is (`TabScreen`'s `jump`), as a `SectionLabel`'s `anchor`. */
  anchor?: string;
  /** Replaces the space above (`mt-9`, a section's, by default). */
  className?: string;
  /** Every option the module's data has — export, import, its "Fill it with AI" prompts —
   * each pressed through `useSheetJob`. */
  children: React.ReactNode;
};

/**
 * A module's data in and out as ONE compact row at the end of its tab (owner's call,
 * 2026-12-03: the cards and prompts it replaced took a screen of room and read as one more
 * section): the module's name, "Export, import, fill it with AI" and a chevron. A tap opens a
 * sheet holding every option. Whatever needs to outlive the sheet — the blocking overlay and
 * the task behind it — stays with the caller, beside this row: the sheet unmounts as it closes.
 */
export const DataEntryRow = ({ title, line, anchor, className, children }: Props) => {
  const t = useT();
  const { muted } = useTheme();
  const attach = useJumpAnchor(anchor);
  const [open, setOpen] = useState(false);
  // One option per open: the sheet stays pressable through its fall, and a second tap would
  // queue a second job behind the first.
  const waiting = useRef(false);

  const run: Run = (job) => {
    if (waiting.current) return;
    waiting.current = true;
    setOpen(false);
    whenNoSheet(() => {
      waiting.current = false;
      job();
    });
  };

  return (
    // An anchor is measured, so its view must never be flattened away.
    <View ref={attach} collapsable={attach ? false : undefined} className={className ?? 'mt-9'}>
      <PressableScale onPress={() => setOpen(true)}>
        <View className="min-h-11 flex-row items-center rounded-field border border-ink-700 bg-ink-850 py-3 pl-4 pr-3">
          <DatabaseIcon color={muted} size={18} />
          <View className="ml-3 min-w-0 flex-1 pr-2">
            <Text className={ITEM_TITLE}>{title}</Text>
            <Text className={`mt-0.5 ${LEAD_TEXT}`}>{line ?? t('dataEntry.line')}</Text>
          </View>
          <ChevronRightIcon color={muted} size={18} />
        </View>
      </PressableScale>
      <Sheet visible={open} onClose={() => setOpen(false)} title={title}>
        <SheetJob.Provider value={run}>
          <ScrollArea inSheet>
            <View className="gap-3 pb-6 pt-2">{children}</View>
          </ScrollArea>
        </SheetJob.Provider>
      </Sheet>
    </View>
  );
};

import { useRef, useState } from 'react';

import type { ImportReview } from './import-review';
import { whenNoSheet } from './sheet-job';

/** Shows a picked file's review, with the write that Import runs. */
export type ShowReview = (review: ImportReview, write: () => void) => void;

/**
 * The review step every import goes through (owner's call, 2026-12-10: nothing is written
 * before the lifter has seen what a file brings): `show` opens `ImportReviewSheet` over the tab
 * with the file's review and keeps its write. Import closes the sheet and, once it is gone
 * (`whenNoSheet`: the blocking overlay is a Modal of its own, and on iOS one presented over
 * another may never show), runs the write through `run` — the card's `useBlockingTask` — once
 * per review: the sheet stays pressable through its fall, and a second tap would write twice.
 * Cancel, the X and back only close it: nothing was written, and nothing is.
 */
export const useImportReview = (run: (work: () => void) => void) => {
  const [shown, setShown] = useState<{ review: ImportReview; write: () => void } | null>(null);
  const [visible, setVisible] = useState(false);
  const taken = useRef(false);

  const show: ShowReview = (review, write) => {
    taken.current = false;
    setShown({ review, write });
    setVisible(true);
  };

  const onImport = () => {
    if (taken.current || !shown) return;
    taken.current = true;
    const { write } = shown;
    setVisible(false);
    whenNoSheet(() => run(write));
  };

  const onClose = () => {
    taken.current = true;
    setVisible(false);
  };

  // The review stays drawn while the sheet falls: it is replaced only by the next file's.
  return { show, sheet: { visible, review: shown?.review ?? null, onImport, onClose } };
};

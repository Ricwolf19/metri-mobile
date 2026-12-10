import { anySheetOpen, subscribeSheetOpen } from '@/components/ui/sheet-open';

/**
 * Runs `job` once no sheet is up: at once when none is, else at the first change that leaves
 * none (a sheet counts itself up until its fall has played and its Modal is gone,
 * `sheet-open.ts`). A data sheet's option runs here after the sheet closes: a toast is drawn in
 * the app's root view, under every Modal, so one told over the open sheet was never seen, and on
 * iOS a Modal presented while another is still up (the blocking overlay, the import's review)
 * may never show — and the overlay's work starts only from its `onShow`. Pure: the sheet count
 * is passed in for the tests.
 */
export const whenNoSheet = (
  job: () => void,
  isOpen: () => boolean = anySheetOpen,
  subscribe: (listener: () => void) => () => void = subscribeSheetOpen,
): void => {
  if (!isOpen()) {
    job();
    return;
  }
  const stop = subscribe(() => {
    if (isOpen()) return;
    stop();
    job();
  });
};

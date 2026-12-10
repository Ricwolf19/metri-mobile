import { useToast } from '@/components/ui';
import { foodNameById } from '@/features/nutrition/food-name';
import { useI18n, useT, type TranslationKey } from '@/i18n';
import { announce } from '@/lib/announce';
import { pickFileText } from '@/lib/file-transfer';
import { captureError } from '@/lib/telemetry';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { importUserData, previewJsonImport, readJsonImport } from './import';
import { reviewCopy, type ImportReview } from './import-review';
import type { ShowReview } from './useImportReview';
import type { ImportTable } from './validate-import';

/**
 * A JSON data card's import (the full backup on /plan, the Train tab's own): pick a .json
 * file, read and validate its `tables` (a file that is none, too new or holds nothing in scope
 * is refused here, by a toast, with nothing to review), then `show` the review — what lands,
 * what stays, what changes — and write nothing until its Import (`useImportReview`). The write
 * is spoken once done: the review already showed what it brings. Validation, the id remap and
 * the transaction live in `import.ts`; the review's plan and words in `import-review.ts`.
 */
export const useJsonImport = (
  userId: string,
  tables: readonly ImportTable[],
  show: ShowReview,
  emptyKey: TranslationKey,
) => {
  const t = useT();
  const { locale } = useI18n();
  const toast = useToast();
  const { dateKey } = useDateFormat();
  const { style } = useNumberFormat();

  return async () => {
    if (!userId) return;
    let text: string | null;
    try {
      text = await pickFileText('application/json');
    } catch (e) {
      // A cancelled picker returns null; a file the device could not read is a surprise.
      captureError(e);
      toast.error(t('plan.importErrInvalid'));
      return;
    }
    if (text === null) return;
    const read = readJsonImport(text, tables);
    if (!read.ok) {
      if (read.reason === 'empty') toast.info(t(emptyKey));
      else {
        toast.error(
          t(read.reason === 'version' ? 'plan.importErrVersion' : 'plan.importErrInvalid'),
        );
      }
      return;
    }
    let review: ImportReview;
    try {
      const plan = previewJsonImport(userId, read.doc, tables, (id) => foodNameById(id, locale));
      review = reviewCopy(plan, { t, dateKey, style });
    } catch (e) {
      captureError(e);
      toast.error(t('plan.importErrFailed'));
      return;
    }
    show(review, () => {
      try {
        importUserData(userId, read.doc, tables);
      } catch (e) {
        captureError(e);
        toast.error(t('plan.importErrFailed'));
        return;
      }
      announce(t('plan.reviewDone'));
    });
  };
};

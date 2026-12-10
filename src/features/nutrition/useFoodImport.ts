import { useToast } from '@/components/ui';
import { reviewCopy } from '@/features/plan/import-review';
import type { ShowReview } from '@/features/plan/useImportReview';
import { localDateKey } from '@/features/training/dates';
import { useI18n, useT, type TranslationKey } from '@/i18n';
import { announce } from '@/lib/announce';
import { pickFileText } from '@/lib/file-transfer';
import { captureError } from '@/lib/telemetry';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';

import { importFoodFile, previewFoodImport } from './food-data.repo';
import { fileHasContent, readFoodFile, type FoodFile, type FoodRead } from './food-import';
import { foodReviewPlan } from './food-import-copy';
import { foodNameById } from './food-name';

/** What the picker offers: CSV under every type a phone files it as, and JSON. */
const FILE_TYPES = ['text/*', 'application/json', 'application/csv', 'application/vnd.ms-excel'];

const READ_ERROR: Record<Extract<FoodRead, { ok: false }>['reason'], TranslationKey> = {
  unreadable: 'foodData.errUnreadable',
  columns: 'foodData.errColumns',
  version: 'plan.importErrVersion',
};

/**
 * The Nutrition tab's food import, as `useJsonImport` is the JSON cards': pick a CSV or JSON
 * file, read it (`food-import.ts`; a file that is none, too new or empty is refused here by a
 * toast), `show` the review every import shows — what lands, what is already logged and stays,
 * the rows that cannot be read (`foodReviewPlan`) — and write nothing until its Import, then
 * through the card's blocking overlay (`useImportReview`). The write is spoken once done: the
 * review already showed what it brings. The writes live in `food-data.repo.ts`.
 */
export const useFoodImport = (userId: string, show: ShowReview) => {
  const t = useT();
  const { locale } = useI18n();
  const toast = useToast();
  const { dateKey } = useDateFormat();
  const { style } = useNumberFormat();

  const write = (file: FoodFile) => {
    try {
      importFoodFile(userId, file);
    } catch (e) {
      captureError(e);
      toast.error(t('plan.importErrFailed'));
      return;
    }
    announce(t('plan.reviewDone'));
  };

  const review = (file: FoodFile) => {
    const plan = foodReviewPlan(previewFoodImport(userId, file), file, (id) =>
      foodNameById(id, locale),
    );
    // A file with nothing to write still shows why — all of it is here already, or nothing in
    // it could be read — and then offers no Import.
    show(reviewCopy(plan, { t, dateKey, style }), () => write(file));
  };

  return async () => {
    let text: string | null;
    try {
      text = await pickFileText(FILE_TYPES);
    } catch (e) {
      // A cancelled picker returns null; a file the device could not read is a surprise.
      captureError(e);
      toast.error(t('foodData.errUnreadable'));
      return;
    }
    if (text === null) return;
    const read = readFoodFile(text, localDateKey());
    if (!read.ok) toast.error(t(READ_ERROR[read.reason]));
    else if (!fileHasContent(read.file)) toast.info(t('foodData.errEmpty'));
    else review(read.file);
  };
};

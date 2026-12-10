import { Text, View } from 'react-native';

import { BlockingOverlay, Button, Card } from '@/components/ui';
import { BODY_TEXT, HINT_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useShareExport } from '@/lib/file-transfer';
import { useBlockingTask } from '@/lib/useBlockingTask';

import { writeExportFile } from './export';
import { ImportReviewSheet } from './ImportReviewSheet';
import { useImportReview } from './useImportReview';
import { useJsonImport } from './useJsonImport';
import { IMPORT_TABLES } from './validate-import';

/**
 * The full backup: the lifter's data in and out of the device as ONE .json file,
 * every table — the Train and Nutrition tabs each move their own share. Export
 * builds it behind the blocking overlay and hands it to the OS share sheet;
 * import picks a file, shows what it brings, module by module, and restores it
 * behind the same overlay only on the review's Import. No pasted text: a real
 * export is far too big for a text field. Validation, id remap and the
 * transaction live in the plain modules.
 */
export const DataCard = ({ userId }: { userId: string }) => {
  const t = useT();
  const blocking = useBlockingTask<'exporting' | 'importing'>();
  const shareExport = useShareExport();
  const review = useImportReview((work) => blocking.start('importing', work));
  const onImport = useJsonImport(userId, IMPORT_TABLES, review.show, 'plan.importEmpty');

  const onExport = () => {
    if (!userId) return;
    blocking.start(
      'exporting',
      shareExport(() => writeExportFile(userId), 'json', t('premium.exportCta')),
    );
  };

  return (
    <Card>
      <Text className={BODY_TEXT}>{t('plan.dataBody')}</Text>
      <View className="mt-4 gap-2">
        <Button label={t('premium.exportCta')} variant="brand" onPress={onExport} />
        <Button label={t('plan.importPick')} variant="secondary" onPress={() => void onImport()} />
      </View>
      <Text className={`mt-3 ${HINT_TEXT}`}>{t('plan.dataModules')}</Text>
      <ImportReviewSheet {...review.sheet} />
      <BlockingOverlay
        visible={blocking.busy !== null}
        label={blocking.busy === 'exporting' ? t('plan.exporting') : t('plan.importing')}
        onShow={blocking.onShow}
      />
    </Card>
  );
};

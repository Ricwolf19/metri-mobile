import { View } from 'react-native';

import { BlockingOverlay, Button, Card, ClampedText } from '@/components/ui';
import { BODY_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useShareExport } from '@/lib/file-transfer';
import { useBlockingTask } from '@/lib/useBlockingTask';

import { AiPromptCard } from './AiPromptCard';
import { DataEntryRow, useSheetJob } from './DataEntryRow';
import { writeExportFile } from './export';
import { ImportReviewSheet } from './ImportReviewSheet';
import { buildTrainingPrompt } from './import-prompt';
import { useImportReview } from './useImportReview';
import { useJsonImport } from './useJsonImport';
import { TRAINING_TABLES } from './validate-import';

type Props = {
  userId: string;
  /** The Train tab's jump-row stop (`trainingData`). */
  anchor?: string;
};

/** The sheet's first card: what the file holds, and its two buttons. */
const TrainingFile = ({ onExport, onImport }: { onExport: () => void; onImport: () => void }) => {
  const t = useT();
  const run = useSheetJob();
  return (
    <Card>
      {/* Two lines, the rest a tap away: the actions stay in reach. */}
      <ClampedText lines={2} className={BODY_TEXT}>
        {t('trainingData.body')}
      </ClampedText>
      <View className="mt-4 gap-2">
        <Button
          label={t('trainingData.export')}
          variant="secondary"
          onPress={() => run(onExport)}
        />
        <Button label={t('plan.importPick')} variant="secondary" onPress={() => run(onImport)} />
      </View>
    </Card>
  );
};

/**
 * The Train tab's own data, its LAST block: one row that opens a sheet with the training share
 * of the lifter's data out as one .json file, the training share of ANY metri file in — one of
 * these, a full backup, an AI-written one — and the "Fill it with AI" prompt (`DataEntryRow`).
 * Only TRAINING_TABLES are read or written, so a full backup picked here never touches body or
 * food. The import is the full backup's: additive, fresh ids, a repeated file duplicates, and
 * nothing is written before its review's Import. The jobs, the review and the overlay live here,
 * beside the row: the sheet is gone before they run.
 */
export const TrainingDataCard = ({ userId, anchor }: Props) => {
  const t = useT();
  const blocking = useBlockingTask<'exporting' | 'importing'>();
  const shareExport = useShareExport();
  const review = useImportReview((work) => blocking.start('importing', work));
  const onImport = useJsonImport(userId, TRAINING_TABLES, review.show, 'trainingData.importEmpty');

  const onExport = () =>
    blocking.start(
      'exporting',
      shareExport(() => writeExportFile(userId, 'training'), 'json', t('trainingData.export')),
    );

  return (
    <>
      <DataEntryRow title={t('trainingData.title')} anchor={anchor}>
        <TrainingFile onExport={onExport} onImport={() => void onImport()} />
        <AiPromptCard
          tell={t('trainingData.aiStepTell')}
          bring={t('trainingData.aiStepImport', { button: t('plan.importPick') })}
          prompt={buildTrainingPrompt}
        />
      </DataEntryRow>
      <ImportReviewSheet {...review.sheet} />
      <BlockingOverlay
        visible={blocking.busy !== null}
        label={blocking.busy === 'exporting' ? t('plan.exporting') : t('plan.importing')}
        onShow={blocking.onShow}
      />
    </>
  );
};

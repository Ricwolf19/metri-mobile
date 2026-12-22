import { Text, View } from 'react-native';

import { BlockingOverlay, Button, Card, ClampedText, SwitchRow } from '@/components/ui';
import {
  BODY_TEXT,
  CARD_TITLE,
  HINT_TEXT,
  ITEM_TITLE,
  LEAD_TEXT,
} from '@/components/ui/typography';
import { AiPromptCard } from '@/features/plan/AiPromptCard';
import { DataEntryRow, useSheetJob } from '@/features/plan/DataEntryRow';
import { exportFileName, writeExportFile } from '@/features/plan/export';
import { ImportReviewSheet } from '@/features/plan/ImportReviewSheet';
import { useImportReview } from '@/features/plan/useImportReview';
import { useT } from '@/i18n';
import { useShareExport, writeCacheFile } from '@/lib/file-transfer';
import { useBlockingTask } from '@/lib/useBlockingTask';

import { useBuiltInFoods } from '../built-in';
import { diaryCsv, foodCsvTemplate } from '../food-csv';
import { diaryRows, foodsFileText, waterRows } from '../food-data.repo';
import { buildFoodPrompt } from '../food-prompt';
import { buildFoodsPrompt } from '../foods-prompt';
import { useFoodImport } from '../useFoodImport';

const TEMPLATE_FILE = 'metri-food-template.csv';
const FOODS_FILE = 'metri-foods.json';

type Jobs = {
  onImport: () => void;
  shareTemplate: () => void;
  exportCsv: () => void;
  exportJson: () => void;
  exportFoods: () => void;
};

/**
 * The sheet's first card: bring a history in, take the diary out, and the CSV's columns for a
 * file filled by hand. Every button runs once the sheet is gone (`useSheetJob`).
 */
const FoodFiles = ({ onImport, shareTemplate, exportCsv, exportJson, exportFoods }: Jobs) => {
  const t = useT();
  const run = useSheetJob();
  return (
    <Card>
      {/* Two jobs, each titled, its line of why and its buttons under it (owner's call,
          2026-12-02: one paragraph over five buttons did not say what the card is for). */}
      <Text className={CARD_TITLE}>{t('foodData.inTitle')}</Text>
      <Text className={`mt-1 ${BODY_TEXT}`}>{t('foodData.body')}</Text>
      <View className="mt-3 gap-2">
        <Button label={t('foodData.import')} variant="secondary" onPress={() => run(onImport)} />
        <Button label={t('foodData.template')} variant="ghost" onPress={() => run(shareTemplate)} />
      </View>

      <View className="my-5 h-px bg-ink-700" />

      <Text className={CARD_TITLE}>{t('foodData.outTitle')}</Text>
      <Text className={`mt-1 ${BODY_TEXT}`}>{t('foodData.outBody')}</Text>
      <View className="mt-3 flex-row gap-2">
        <View className="flex-1">
          <Button
            label={t('foodData.exportCsv')}
            variant="secondary"
            onPress={() => run(exportCsv)}
          />
        </View>
        <View className="flex-1">
          <Button
            label={t('foodData.exportJson')}
            variant="secondary"
            onPress={() => run(exportJson)}
          />
        </View>
      </View>

      <View className="my-5 h-px bg-ink-700" />

      {/* The bulk edit (owner): out as a file, changed anywhere, back in with the same import. */}
      <Text className={CARD_TITLE}>{t('foodsFile.editTitle')}</Text>
      <Text className={`mt-1 ${BODY_TEXT}`}>{t('foodsFile.editBody')}</Text>
      <View className="mt-3">
        <Button
          label={t('foodsFile.export')}
          variant="secondary"
          onPress={() => run(exportFoods)}
        />
      </View>

      <View className="my-5 h-px bg-ink-700" />

      {/* The CSV's shape, for whoever fills one by hand: two lines, the rest a tap away. */}
      <Text className={ITEM_TITLE}>{t('foodData.columnsTitle')}</Text>
      <ClampedText lines={2} className={`mt-1 ${HINT_TEXT}`}>
        {t('foodData.columns')}
      </ClampedText>
    </Card>
  );
};

/**
 * The Nutrition tab's own data, its LAST block: one row that opens a sheet (`DataEntryRow`)
 * with a food history in from a CSV or JSON file (a spreadsheet, another app, an assistant, a
 * metri export — only its food scope is read), the diary and its water out as either, the CSV
 * template to fill, and the two "with AI" prompts — the history, and the lifter's own foods and
 * recipes. What a file holds is shown before anything is written — the review every import
 * shows: the new entries and their days, the water, the lifter's own foods, recipes, saved meals
 * and stars, what is already logged, the rows that cannot be read — then written behind the
 * overlay on its Import (`useFoodImport`). The jobs, the review and the overlay live here,
 * beside the row: the sheet is gone before they run.
 */
export const FoodDataCard = ({ userId, anchor }: { userId: string; anchor?: string }) => {
  const t = useT();
  const blocking = useBlockingTask<'exporting' | 'importing'>();
  const shareExport = useShareExport();
  const builtIn = useBuiltInFoods();
  const review = useImportReview((work) => blocking.start('importing', work));
  const onImport = useFoodImport(userId, review.show);

  const exportCsv = () =>
    blocking.start(
      'exporting',
      shareExport(
        () =>
          writeCacheFile(
            exportFileName('food', 'csv'),
            diaryCsv(diaryRows(userId), waterRows(userId)),
          ),
        'csv',
        t('foodData.exportCsv'),
      ),
    );

  const exportJson = () =>
    blocking.start(
      'exporting',
      shareExport(() => writeExportFile(userId, 'food'), 'json', t('foodData.exportJson')),
    );

  const exportFoods = () =>
    blocking.start(
      'exporting',
      shareExport(
        () => writeCacheFile(FOODS_FILE, foodsFileText(userId)),
        'json',
        t('foodsFile.export'),
      ),
    );

  const shareTemplate = () =>
    blocking.start(
      'exporting',
      shareExport(
        () => writeCacheFile(TEMPLATE_FILE, foodCsvTemplate()),
        'csv',
        t('foodData.template'),
      ),
    );

  return (
    <>
      <DataEntryRow title={t('foodData.title')} anchor={anchor}>
        <Text className={LEAD_TEXT}>{t('foodData.hint')}</Text>
        <Card>
          <SwitchRow
            title={t('foodBase.title')}
            body={t('foodBase.body')}
            value={builtIn.on}
            onValueChange={builtIn.set}
          />
        </Card>
        <FoodFiles
          onImport={() => void onImport()}
          shareTemplate={shareTemplate}
          exportCsv={exportCsv}
          exportJson={exportJson}
          exportFoods={exportFoods}
        />
        <AiPromptCard
          tell={t('foodData.aiStepTell')}
          bring={t('foodData.aiStepImport', { button: t('foodData.import') })}
          prompt={buildFoodPrompt}
        />
        {/* Own foods and recipes from a recipe text or a list of products: the same import. */}
        <AiPromptCard
          title={t('foodsFile.aiTitle')}
          lead={t('foodsFile.aiLead')}
          tell={t('foodsFile.aiStepTell')}
          bring={t('foodsFile.aiStepImport', { button: t('foodData.import') })}
          prompt={buildFoodsPrompt}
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

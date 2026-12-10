import { Text, View } from 'react-native';

import { Card, ScrollArea, Sheet, useSheetHeader } from '@/components/ui';
import {
  BODY_TEXT,
  CONTROL_FONT_SCALE,
  HINT_TEXT,
  LABEL_TEXT,
  LEAD_TEXT,
  META_TEXT,
  VALUE_TEXT,
} from '@/components/ui/typography';
import { useT } from '@/i18n';

import type { ImportReview, ReviewBlock, ReviewLine } from './import-review';

type Props = {
  visible: boolean;
  /** The picked file's review; kept while the sheet falls. */
  review: ImportReview | null;
  onImport: () => void;
  onClose: () => void;
};

/** A line: its name and count on one row, its details and names under them. */
const Line = ({ line, divided }: { line: ReviewLine; divided: boolean }) => (
  <View className={`py-3 ${divided ? 'border-t border-ink-700' : ''}`}>
    <View className="flex-row items-baseline gap-3">
      <Text className={`min-w-0 flex-1 ${LEAD_TEXT}`}>{line.label}</Text>
      <Text className={`text-base ${VALUE_TEXT}`}>{line.value}</Text>
    </View>
    {line.details.map((detail) => (
      <Text key={detail} className={`mt-1 ${HINT_TEXT}`}>
        {detail}
      </Text>
    ))}
    {line.names.map((name, i) => (
      // A name is the lifter's own and may repeat: its place keys it.
      <Text key={`${i}:${name}`} numberOfLines={1} className={`mt-0.5 ${BODY_TEXT}`}>
        {name}
      </Text>
    ))}
    {line.more ? <Text className={`mt-0.5 ${META_TEXT}`}>{line.more}</Text> : null}
  </View>
);

const Block = ({ block }: { block: ReviewBlock }) => (
  <View className="mt-6">
    <Text
      accessibilityRole="header"
      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
      className={`mb-2 ${LABEL_TEXT}`}
    >
      {block.title}
    </Text>
    <Card padded={false} className="px-4 py-1">
      {block.lines.map((line, i) => (
        <Line key={line.label} line={line} divided={i > 0} />
      ))}
    </Card>
  </View>
);

/** Import as the header's ✓, claimed only by a review that writes something. */
const ImportApply = ({ onImport }: { onImport: () => void }) => {
  const t = useT();
  useSheetHeader({ onApply: onImport, applyLabel: t('plan.reviewImport') });
  return null;
};

/**
 * What a picked file brings, before anything is written (owner's call, 2026-12-10): a block per
 * module of what lands — names, counts, days — then what is already here and stays, what
 * changes on the way in, and the rows that cannot be read. A screen of its own at the sheet's
 * full stop, hosted by the card beside its row as the overlay is (`useImportReview`). Import is
 * the header's ✓ and the X is the Cancel, which writes nothing. A file with nothing new says why
 * and offers no ✓: the X closes it.
 */
export const ImportReviewSheet = ({ visible, review, onImport, onClose }: Props) => {
  const t = useT();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('plan.reviewTitle')}
      snapPoints={['100%']}
      fill
    >
      {review ? (
        <View className="flex-1">
          {review.writes ? <ImportApply onImport={onImport} /> : null}
          <ScrollArea inSheet className="flex-1">
            <Text className={LEAD_TEXT}>{review.lead}</Text>
            {review.blocks.map((block) => (
              <Block key={block.key} block={block} />
            ))}
            {review.refused ? (
              <View className="mt-6">
                <Text className={BODY_TEXT}>{review.refused.rows}</Text>
                <Text className={`mt-2 ${HINT_TEXT}`}>{review.refused.hint}</Text>
              </View>
            ) : null}
          </ScrollArea>
        </View>
      ) : null}
    </Sheet>
  );
};

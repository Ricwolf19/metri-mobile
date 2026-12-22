import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { UndoIcon } from '@/components/icons';
import { SHEET_GUTTER } from '@/components/ui';
import { CONTROL_FONT_SCALE, LABEL_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

/**
 * The frame's side padding: the sheet's, so a load form built for the sheet
 * (`BarbellLoadForm` bleeds its strips by `SHEET_GUTTER`) reaches the frame's
 * edges here too. A strip a demo draws bleeds by it too.
 */
const DEMO_GUTTER = SHEET_GUTTER;

/**
 * Room a demo keeps before it lays out: the guide's body is measured before it
 * shows (`DocBody`), and a frame that starts at its final size moves nothing.
 */
const MIN_HEIGHT = 160;

/**
 * A guide's live example: a card that says it is one ("Try it — nothing is
 * saved", a header for a screen reader) with a Reset that remounts the demo on
 * its fixtures. The demo inside keeps only local state (`sandbox.test.ts`).
 */
export const DemoFrame = ({ children }: { children: (key: number) => ReactNode }) => {
  const t = useT();
  const { brand } = useTheme();
  const [round, setRound] = useState(0);
  return (
    <View
      testID="doc-demo"
      style={{ minHeight: MIN_HEIGHT, paddingHorizontal: DEMO_GUTTER }}
      className="mb-4 mt-1 w-full rounded-card border border-brand/30 bg-ink-800 pb-5 pt-2"
    >
      <View className="mb-2 min-h-11 flex-row items-center gap-2">
        <Text accessibilityRole="header" className={`min-w-0 flex-1 ${LABEL_TEXT}`}>
          {t('demo.frameTitle')}
        </Text>
        <Pressable
          onPress={() => setRound((n) => n + 1)}
          accessibilityRole="button"
          accessibilityLabel={t('demo.resetA11y')}
          hitSlop={4}
          className="-mr-2 min-h-11 flex-row items-center gap-1.5 rounded-full px-2 active:bg-ink-700"
        >
          <UndoIcon color={brand} size={16} />
          <Text
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className="text-sm font-sans-semibold text-brand"
          >
            {t('demo.reset')}
          </Text>
        </Pressable>
      </View>
      {children(round)}
    </View>
  );
};

import { Text, View } from 'react-native';

import { BookmarkIcon } from '@/components/icons';
import { CONTROL_FONT_SCALE, META_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import type { ResultSource } from '../food-sources';
import { SOURCE_ICON, SOURCE_WORD } from './source-labels';

/**
 * Where a search result comes from, as its glyph AND its word (never a colour: the tag is the
 * row's meta ink, `food-sources.ts`). A saved meal is the lifter's own and says what it is, with
 * the bookmark it was saved by ("Saved meal": "Mío" would not agree with "comida"). The row's
 * spoken name carries the word, so the tag itself is hidden from a screen reader.
 */
export const SourceTag = ({ source, meal = false }: { source: ResultSource; meal?: boolean }) => {
  const t = useT();
  const { muted } = useTheme();
  const Icon = meal ? BookmarkIcon : SOURCE_ICON[source];
  return (
    <View
      className="flex-row items-center gap-1"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon color={muted} size={12} />
      <Text maxFontSizeMultiplier={CONTROL_FONT_SCALE} numberOfLines={1} className={META_TEXT}>
        {t(meal ? 'foodSource.savedMeal' : SOURCE_WORD[source])}
      </Text>
    </View>
  );
};

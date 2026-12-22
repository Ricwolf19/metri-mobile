import { Text, View } from 'react-native';

import { CheckCircleIcon, ChevronRightIcon } from '@/components/icons';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

/**
 * A guide row's trailing mark: a check over "Read" once the guide was read to
 * its end, a chevron otherwise — a shape, never colour alone. `DocRow` and the
 * "How metri works" card draw it.
 */
export const ReadMark = ({ read }: { read: boolean }) => {
  const t = useT();
  const { brand, muted } = useTheme();
  if (!read) return <ChevronRightIcon color={muted} size={18} />;
  return (
    <View className="items-center">
      <CheckCircleIcon color={brand} size={20} />
      <Text
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className="mt-0.5 font-mono text-xs uppercase text-ink-400"
      >
        {t('docs.read')}
      </Text>
    </View>
  );
};

import { Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { PressableScale } from '@/components/ui';
import { HINT_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { useTheme } from '@/theme/theme-context';

type Props = {
  icon: React.ReactNode;
  title: string;
  sub?: string;
  onPress: () => void;
  className?: string;
};

/** A row of the injuries pages: a glyph in its 44 dp tile, the title, a line under it, a chevron. */
export const InjuryRow = ({ icon, title, sub, onPress, className }: Props) => {
  const { muted } = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityRole="button">
      <View className={['min-h-11 flex-row items-center py-2', className ?? ''].join(' ')}>
        <View className="mr-4 h-11 w-11 items-center justify-center rounded-field bg-ink-800">
          {icon}
        </View>
        <View className="min-w-0 flex-1 pr-2">
          <Text className={ITEM_TITLE}>{title}</Text>
          {sub ? <Text className={`mt-0.5 ${HINT_TEXT}`}>{sub}</Text> : null}
        </View>
        <ChevronRightIcon color={muted} size={18} />
      </View>
    </PressableScale>
  );
};

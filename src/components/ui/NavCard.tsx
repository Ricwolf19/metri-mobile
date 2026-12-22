import { Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { useTheme } from '@/theme/theme-context';

import { Card } from './Card';
import { PressableScale } from './PressableScale';
import { CARD_TITLE, LEAD_TEXT } from './typography';

type Props = {
  /** The glyph, drawn in a 44 dp tile. Its colour is the caller's: `brand` or `muted`. */
  icon: React.ReactNode;
  title: string;
  /** A sentence on what the card opens. */
  line: string;
  /** `brand` is the lime card: the step the screen leads with. */
  tone?: 'default' | 'brand';
  onPress: () => void;
  className?: string;
};

/**
 * `NavRow` as a card of its own, for a way on that stands apart from a list: choose a plan,
 * create one, scan one. A screen reader hears one button: the name, then the line.
 */
export const NavCard = ({ icon, title, line, tone = 'default', onPress, className }: Props) => {
  const { brand, muted } = useTheme();
  const lime = tone === 'brand';
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={`${title}, ${line}`}
      className={className}
    >
      <Card
        className={['flex-row items-center', lime ? 'border-brand/30 bg-brand/10' : ''].join(' ')}
      >
        <View
          className={[
            'mr-4 h-11 w-11 items-center justify-center rounded-field',
            lime ? 'bg-brand/15' : 'bg-ink-800',
          ].join(' ')}
        >
          {icon}
        </View>
        <View className="min-w-0 flex-1 pr-2">
          <Text className={CARD_TITLE}>{title}</Text>
          <Text className={`mt-0.5 ${LEAD_TEXT}`}>{line}</Text>
        </View>
        <ChevronRightIcon color={lime ? brand : muted} />
      </Card>
    </PressableScale>
  );
};

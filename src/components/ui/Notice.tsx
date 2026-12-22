import { Text, View } from 'react-native';

import { InfoCircleIcon, WarningIcon } from '@/components/icons';
import { useT } from '@/i18n';
import { tokenHex } from '@/theme/tokens';

import { HINT_TEXT, withInk } from './typography';

type Props = { tone: 'warn' | 'info'; text: string };

const LOOK = {
  warn: {
    Icon: WarningIcon,
    color: tokenHex('--amber-400'),
    card: 'border-amber-500/30 bg-amber-500/10',
  },
  info: { Icon: InfoCircleIcon, color: tokenHex('--info'), card: 'border-info/30 bg-info/10' },
} as const;

/** The sentence's own ink: light, so it reads as copy rather than as the tint. */
const NOTICE_TEXT = withInk(HINT_TEXT, 'text-ink-200');

/**
 * A sentence the lifter should not miss: a warning ("Don't uninstall first")
 * or a note beside a form. Its glyph carries the tone, never the colour alone
 * (warnings were amber text and nothing else), and a screen reader hears the
 * tone's word before the sentence.
 */
export const Notice = ({ tone, text }: Props) => {
  const t = useT();
  const { Icon, color, card } = LOOK[tone];
  return (
    <View
      accessible
      accessibilityLabel={`${t(tone === 'warn' ? 'notice.warn' : 'notice.info')}. ${text}`}
      className={`flex-row items-start gap-2.5 rounded-card border px-3.5 py-3 ${card}`}
    >
      <View className="mt-px shrink-0">
        <Icon size={18} color={color} />
      </View>
      <Text className={`min-w-0 flex-1 ${NOTICE_TEXT}`}>{text}</Text>
    </View>
  );
};

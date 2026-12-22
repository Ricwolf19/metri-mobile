import { useRouter, type Href } from 'expo-router';
import { memo, type ComponentType } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChevronRightIcon, type IconProps } from '@/components/icons';
import { CARD_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import { useTheme } from '@/theme/theme-context';
import { PRESS_RIPPLE } from '@/theme/tokens';

export type Tool = {
  id: string;
  title: string;
  /** What it works out, in a sentence: the web's tagline for a calculator. */
  body: string;
  href: Href;
  icon: ComponentType<IconProps>;
};

const RIPPLE = { color: PRESS_RIPPLE };

/**
 * One tool on Guides & tools, as metrifitness.com's tools index draws it: its glyph
 * in a square, its name and what it works out. A card a line, full width, so
 * the name and the sentence wrap at any font size and in Spanish instead of
 * clipping in half a row (the two-to-a-row tiles it replaced held a name only).
 * Memoised: the screen re-renders on every keystroke of its search.
 */
export const ToolCard = memo(({ tool }: { tool: Tool }) => {
  const router = useRouter();
  const { accent, muted } = useTheme();
  const Icon = tool.icon;
  return (
    <View className="mb-3 overflow-hidden rounded-card border border-ink-600 bg-ink-800">
      <Pressable
        onPress={() => router.push(tool.href)}
        android_ripple={RIPPLE}
        accessibilityRole="button"
        accessibilityLabel={`${tool.title}. ${tool.body}`}
        className="min-h-11 flex-row items-center gap-3.5 p-4"
      >
        <View className="h-10 w-10 items-center justify-center self-start rounded-field bg-ink-700">
          <Icon color={accent} size={20} />
        </View>
        <View className="flex-1">
          <Text className={CARD_TITLE}>{tool.title}</Text>
          <Text className={`mt-0.5 ${LEAD_TEXT}`}>{tool.body}</Text>
        </View>
        <ChevronRightIcon color={muted} size={18} />
      </Pressable>
    </View>
  );
});
ToolCard.displayName = 'ToolCard';

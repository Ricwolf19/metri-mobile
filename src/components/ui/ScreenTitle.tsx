import { Text, View } from 'react-native';

import { ClampedText } from './ClampedText';
import { LARGE_TITLE, LEAD_TEXT } from './typography';

type Props = {
  title: string;
  subtitle?: string;
};

/**
 * A large title in the CONTENT, for a form that introduces itself (the account
 * screens: the heading under the brand mark, the note on what an account
 * keeps). Full width by design, so long titles and subtitles wrap instead of
 * truncating (a subtitle past three lines clamps with "Read more"). A nested screen's title lives in its `TopBar`, a tab's in its
 * `TabHeader` — never this under a bar that already names the page.
 */
export const ScreenTitle = ({ title, subtitle }: Props) => (
  <View className="mb-5">
    <Text accessibilityRole="header" className={LARGE_TITLE}>
      {title}
    </Text>
    {subtitle ? (
      <View className="mt-1.5">
        <ClampedText lines={3} className={LEAD_TEXT}>
          {subtitle}
        </ClampedText>
      </View>
    ) : null}
  </View>
);

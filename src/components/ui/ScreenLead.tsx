import { Text, View } from 'react-native';

import { ClampedText } from './ClampedText';
import { HINT_TEXT, LEAD_TEXT } from './typography';

type Props = {
  text: string;
  /**
   * A disclaimer or an aside, its own block under the lead ("This isn't a
   * diagnosis…"): run into the lead with a colon, it fused two ideas into one.
   */
  note?: string;
  /** Lines shown before "Read more" (default 3): a long lead must not push the page down. */
  lines?: number;
};

/**
 * A nested screen's lead line: the sentence that says what the page is for or
 * how it works ("Drag to reorder…"), as its first block. The title lives in
 * the top bar (`TopBar`), whose one-line subtitle would cut a sentence off;
 * here it runs full width, wraps, and scrolls away with the content. Past
 * `lines` it clamps with a measured "Read more" that expands in place
 * (owner's call, 2026-12-21: no more than 3–4 lines without one).
 */
export const ScreenLead = ({ text, note, lines = 3 }: Props) => (
  <View className="mb-5">
    <ClampedText lines={lines} className={LEAD_TEXT}>
      {text}
    </ClampedText>
    {note ? <Text className={`mt-2 ${HINT_TEXT}`}>{note}</Text> : null}
  </View>
);

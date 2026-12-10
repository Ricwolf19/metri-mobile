import { useState } from 'react';
import { Text, View } from 'react-native';

import { FIT_MIN_SCALE, fitIndex } from './fit-text';
import { CONTROL_FONT_SCALE } from './typography';

type Props = {
  /** The text, LONGEST FIRST: each a whole form of the same thing, never a cut one. */
  forms: readonly string[];
  /** The text's classes: its size, weight and ink. */
  className: string;
  /** Right after the text on its line (a section's "?"), never pushed off it. */
  after?: React.ReactNode;
  accessibilityRole?: 'header';
};

/** The space between the text and `after`. */
const AFTER_GAP = 8;

/** Where the forms are measured: wide enough for any, unseen, untouchable, unspoken. */
const MEASURE = { position: 'absolute', left: 0, top: 0, width: 4000, opacity: 0 } as const;

/**
 * ONE line that never wraps and never cuts what it says (2026-12-10: a long day's title wrapped
 * under its stepper and pushed the day's content down). It takes the room its row leaves it
 * (`flex-1`), shrinks to fit down to `FIT_MIN_SCALE`, and where even that cannot hold the
 * longest form it steps down to the first shorter one that fits (`fitIndex`) — "Wednesday,
 * November 26, 2026", then "Wed, Nov 26, 2026", then "Nov 26, 2026" — so an ellipsis never makes a
 * date ambiguous. Every form is measured at its natural width in an unseen copy; one form only
 * shrinks.
 */
export const FitText = ({ forms, className, after, accessibilityRole }: Props) => {
  const [box, setBox] = useState(0);
  const [afterWidth, setAfterWidth] = useState(0);
  // The widths belong to one set of forms: stepping to another day measures its own.
  const key = forms.join('\n');
  const [measured, setMeasured] = useState<{ key: string; widths: (number | undefined)[] }>({
    key,
    widths: [],
  });
  const widths = measured.key === key ? measured.widths : [];
  const room = box - (after ? afterWidth + AFTER_GAP : 0);
  const shown = forms[box > 0 && forms.length > 1 ? fitIndex(forms.length, widths, room) : 0];

  const measure = (at: number, width: number) =>
    setMeasured((prev) => {
      const base = prev.key === key ? prev.widths : [];
      if (base[at] === width) return prev;
      const next = [...base];
      next[at] = width;
      return { key, widths: next };
    });

  return (
    <View
      testID="fit-text"
      className="min-w-0 flex-1 flex-row items-center"
      onLayout={(e) => setBox(e.nativeEvent.layout.width)}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={FIT_MIN_SCALE}
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        accessibilityRole={accessibilityRole}
        className={`min-w-0 shrink ${className}`}
      >
        {shown}
      </Text>
      {after ? (
        <View
          className="shrink-0"
          style={{ marginLeft: AFTER_GAP }}
          onLayout={(e) => setAfterWidth(e.nativeEvent.layout.width)}
        >
          {after}
        </View>
      ) : null}
      {forms.length > 1 ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={MEASURE}
        >
          {forms.map((form, at) => (
            <Text
              key={form}
              numberOfLines={1}
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className={`self-start ${className}`}
              onLayout={(e) => measure(at, e.nativeEvent.layout.width)}
            >
              {form}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
};

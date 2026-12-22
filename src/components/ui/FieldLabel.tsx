import { Text } from 'react-native';

import { CONTROL_FONT_SCALE, LABEL_TEXT, withInk } from './typography';

const DISABLED_LABEL = withInk(LABEL_TEXT, 'text-ink-500');

type Props = {
  label: string;
  /** The field it names is inert: the label steps down to the faint ink with it. */
  disabled?: boolean;
  /** Set when a control names itself through `accessibilityLabelledBy`. */
  nativeID?: string;
};

/**
 * A field's name above it: `Input`, `Select`, `SegmentedControl` and the
 * notifications screen's pickers all draw it here (2026-12-21: four hand-rolled
 * copies, one without the font-scale cap). It is read like any text: where
 * the control below speaks the name itself (`Input`, `Select`, a segmented
 * group), that control hides this label, so it is read once, not twice.
 */
export const FieldLabel = ({ label, disabled, nativeID }: Props) => (
  <Text
    nativeID={nativeID}
    maxFontSizeMultiplier={CONTROL_FONT_SCALE}
    className={`mb-1.5 ${disabled ? DISABLED_LABEL : LABEL_TEXT}`}
  >
    {label}
  </Text>
);

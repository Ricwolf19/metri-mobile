import { View, type GestureResponderEvent } from 'react-native';
import { KeyboardController } from 'react-native-keyboard-controller';

import { makeTapAway } from './keyboard-handoff';

/** Built once for the app: one touch at a time reaches the root. */
const tapAway = makeTapAway({
  isVisible: () => KeyboardController.isVisible(),
  dismiss: () => {
    void KeyboardController.dismiss();
  },
});

/**
 * For a field's box and a control that works on the field being typed in
 * (the session's ± bar): spread on its view, the touch keeps the keyboard.
 * Its `onTouchStart` bubbles before the root's.
 */
export const keepsKeyboard = { onTouchStart: tapAway.keep } as const;

const point = (e: GestureResponderEvent) => e.nativeEvent;

/**
 * The app's root: a tap anywhere outside a field dismisses the keyboard while
 * the tapped control still does its job (owner's report 2026-12-21). The
 * scrollers keep taps for their buttons (`keyboardShouldPersistTaps="handled"`),
 * so without this the keyboard stayed up until another field took focus. Touch
 * events reach it through the React tree, a sheet's or a dialog's Modal
 * included; it only listens, never claims a touch. A drag keeps the keyboard.
 */
export const KeyboardTapAway = ({ children }: { children: React.ReactNode }) => (
  <View
    style={{ flex: 1 }}
    onTouchStart={(e) => tapAway.onTouchStart(point(e))}
    onTouchEnd={(e) => tapAway.onTouchEnd(point(e))}
    onTouchCancel={tapAway.onTouchCancel}
  >
    {children}
  </View>
);

import { useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

type Props = {
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** A bar drawn on a card: ink-700, since ink-800 is the card's own fill and would not show. */
  onCard?: boolean;
};

/**
 * Placeholder block with a slow opacity pulse — shown while a live query has not produced its
 * first result. Its resting state is visible (0.45 with nothing running), and under reduced
 * motion it stays there: the pulse is decoration.
 */
export const Skeleton = ({ className, style, onCard }: Props) => {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    pulse.value = withRepeat(
      withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 700 })),
      -1,
    );
    return () => cancelAnimation(pulse);
  }, [pulse, reduced]);
  const anim = useAnimatedStyle(() => ({ opacity: 0.45 + pulse.value * 0.35 }));
  return (
    <Animated.View
      style={[style, anim]}
      className={['rounded-field', onCard ? 'bg-ink-700' : 'bg-ink-800', className ?? ''].join(' ')}
    />
  );
};

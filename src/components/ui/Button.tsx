import { ActivityIndicator, Pressable, Text, View, type PressableProps } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { usePressScale } from '@/lib/usePressScale';
import { useTheme } from '@/theme/theme-context';
import { tokenHex } from '@/theme/tokens';

import { CONTROL_FONT_SCALE } from './typography';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Variant = 'brand' | 'brandSoft' | 'secondary' | 'outline' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg' | 'xl';

type Props = Omit<PressableProps, 'children'> & {
  label: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
};

// One emphasis color: lime `brand` is THE main/continue action of a screen;
// everything else sits on the dark glass surface (secondary, the default).
const CONTAINER: Record<Variant, string> = {
  brand: 'bg-brand active:opacity-90',
  // Lime-tinted glass: an additive action inside a list (add exercise, create a
  // routine) — reads as the brand without competing with the screen's `brand` CTA.
  brandSoft: 'border border-brand/30 bg-brand/10 active:bg-brand/20',
  secondary: 'border border-ink-600/70 bg-ink-800/90 active:bg-ink-700',
  outline: 'border border-ink-600 bg-transparent active:bg-ink-800',
  ghost: 'bg-transparent active:bg-ink-800',
  danger: 'bg-red-500/15 active:bg-red-500/25 border border-red-500/40',
};

const LABEL: Record<Variant, string> = {
  brand: 'text-brandContrast',
  brandSoft: 'text-brand',
  secondary: 'text-ink-50',
  outline: 'text-ink-100',
  ghost: 'text-ink-200',
  danger: 'text-red-400',
};

// min-height + padding, never a fixed height: a two-line label (long ES copy in
// narrow side-by-side buttons) grows the button instead of clipping inside it.
const SIZE_BOX: Record<Size, string> = {
  sm: 'min-h-9 px-3.5 py-1.5',
  md: 'min-h-11 px-5 py-2.5',
  lg: 'min-h-12 px-6 py-3',
  // 49 dp (min-h-14: rem is 14): the one-thumb primary action of a card or a
  // bottom bar (Start on a program, Share on the session summary).
  xl: 'min-h-14 px-6 py-3.5',
};

const TEXT_SIZE: Record<Size, string> = {
  sm: 'text-sm',
  md: 'text-sm',
  lg: 'text-base',
  xl: 'text-base',
};

export const Button = ({
  label,
  variant = 'secondary',
  size = 'md',
  loading = false,
  fullWidth = true,
  leftIcon,
  disabled,
  ...rest
}: Props) => {
  const isDisabled = disabled || loading;
  const { scale, onPressIn, onPressOut } = usePressScale();
  const pressAnim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const { brand, brandContrast } = useTheme();

  // Spinner colour tracks the label colour of each variant.
  const spinnerColor: Record<Variant, string> = {
    brand: brandContrast,
    brandSoft: brand,
    secondary: tokenHex('--ink-50'),
    outline: tokenHex('--ink-100'),
    ghost: tokenHex('--ink-200'),
    danger: tokenHex('--red-400'),
  };

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: loading }}
      disabled={isDisabled}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={pressAnim}
      className={[
        'flex-row items-center justify-center rounded-field',
        SIZE_BOX[size],
        CONTAINER[variant],
        fullWidth ? 'w-full' : 'self-start',
        isDisabled ? 'opacity-50' : '',
      ].join(' ')}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={spinnerColor[variant]} size="small" />
      ) : (
        <>
          {leftIcon ? <View className="mr-2">{leftIcon}</View> : null}
          <Text
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className={[
              'shrink text-center',
              'font-sans-semibold',
              TEXT_SIZE[size],
              LABEL[variant],
            ].join(' ')}
          >
            {label}
          </Text>
        </>
      )}
    </AnimatedPressable>
  );
};

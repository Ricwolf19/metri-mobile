import { View } from 'react-native';

import { PlaySolidIcon } from '@/components/icons';
import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

/** The 31.5 dp button reaches the 44 dp touch floor through its slop. */
const HIT_SLOP = { top: 7, bottom: 7, left: 6, right: 6 };

type Props = {
  onPress: () => void;
  /** What it starts, spoken ("Start Full body A"); the label alone says only "Start". */
  accessibilityLabel?: string;
  disabled?: boolean;
  /** The word on it, "Start" by default; an ended program's says "Continue". */
  label?: string;
};

/**
 * The Train tab's start action: lime, the card's one lime action, but small and
 * inline beside what it starts (the split up next, a program), never a block of
 * its own. Owner's call, 2026-12-01: the 56 dp Play and the full-width Start
 * pulled the eye from the plan they belong to.
 */
export const StartButton = ({ onPress, accessibilityLabel, disabled = false, label }: Props) => {
  const t = useT();
  const { brandContrast } = useTheme();
  return (
    // A box of its own, so the button keeps its size whatever the row aligns.
    <View className="shrink-0">
      <Button
        variant="brand"
        size="sm"
        fullWidth={false}
        label={label ?? t('training.start')}
        leftIcon={<PlaySolidIcon size={14} color={brandContrast} />}
        hitSlop={HIT_SLOP}
        accessibilityLabel={accessibilityLabel}
        disabled={disabled}
        onPress={onPress}
      />
    </View>
  );
};

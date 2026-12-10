import { Text, View } from 'react-native';

import { Input, UnitSuffix } from '@/components/ui';
import { useT } from '@/i18n';
import type { Units } from '@/lib/storage';

import type { JumpText } from '../../load-sheet';
import { LoadSectionLabel } from './LoadSectionLabel';
import { LoadGrid } from './LoadGrid';
import { StepJumpsEditor } from './StepJumpsEditor';

/**
 * The stack mode of the weight sheet: the pins as a grid, every one of them,
 * then the machine they come from — base weight + plate weight, with the loads
 * where its plates get heavier further down — at the bottom, since it changes
 * far less often than the pin (owner's call, 2026-12-10). Presentational — the
 * sheet owns the state and the arithmetic.
 */
export const MachineLoadForm = ({
  unit,
  baseText,
  onBaseText,
  incText,
  onIncText,
  jumps,
  onJumps,
  pins,
  step,
  onPick,
}: {
  unit: Units;
  baseText: string;
  onBaseText: (text: string) => void;
  incText: string;
  onIncText: (text: string) => void;
  jumps: JumpText[];
  onJumps: (next: JumpText[]) => void;
  /** The loads on offer, in the display unit. */
  pins: number[];
  /** The selected pin. */
  step: number | null;
  /** A pin, or null when the one picked was tapped again. */
  onPick: (index: number | null) => void;
}) => {
  const t = useT();
  return (
    <>
      <LoadSectionLabel label={t('load.pickLoad')} />
      {pins.length ? (
        <LoadGrid loads={pins} unit={unit} selected={step} onSelect={onPick} />
      ) : (
        // A stack not described yet: its fields are right under this.
        <Text className="min-h-11 text-xs leading-4 text-ink-300">{t('load.pinsHint')}</Text>
      )}
      <View className="mt-4 flex-row gap-3">
        <View className="flex-1">
          <Input
            label={t('load.machineBase')}
            rightSlot={<UnitSuffix label={unit} />}
            value={baseText}
            onChangeText={onBaseText}
            keyboardType="decimal-pad"
            maxLength={6}
          />
        </View>
        <View className="flex-1">
          <Input
            label={t('load.machineIncrement')}
            rightSlot={<UnitSuffix label={unit} />}
            value={incText}
            onChangeText={onIncText}
            keyboardType="decimal-pad"
            maxLength={6}
          />
        </View>
      </View>
      <StepJumpsEditor
        unit={unit}
        jumps={jumps}
        onChange={onJumps}
        addLabel={t('load.addStackJump')}
      />
    </>
  );
};

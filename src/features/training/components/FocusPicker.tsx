import { Text, View } from 'react-native';

import { SegmentedControl } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { focusVersions, type Focus } from '@/features/training/programs/program-fit';
import { useT } from '@/i18n';

type Props = {
  /** Any version of the plan. */
  programId: string;
  /** The focus chosen; undefined until the lifter picks one: nothing is chosen for them (owner). */
  value: Focus | undefined;
  onChange: (focus: Focus, programId: string) => void;
  /** Without the line that says what it changes and where a newcomer starts: a card is short. */
  bare?: boolean;
  className?: string;
};

/**
 * Which half of the body a plan gives more sets to (owner's call, 2026-12-28): Balanced first,
 * by the muscles and never by sex. Nothing for a plan that comes in one version.
 */
export const FocusPicker = ({ programId, value, onChange, bare = false, className }: Props) => {
  const t = useT();
  const versions = focusVersions(programId);
  if (!versions.length) return null;
  return (
    <View className={className}>
      <SegmentedControl<Focus>
        label={t('focus.label')}
        segments={versions.map(({ focus }) => ({ value: focus, label: t(`focus.${focus}`) }))}
        value={value}
        onChange={(focus) => {
          const version = versions.find((v) => v.focus === focus);
          if (version) onChange(focus, version.programId);
        }}
      />
      {bare ? null : <Text className={`mt-2 ${HINT_TEXT}`}>{t('focus.hint')}</Text>}
    </View>
  );
};

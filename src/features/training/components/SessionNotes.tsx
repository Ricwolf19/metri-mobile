import { Text, View } from 'react-native';

import { LABEL_TEXT } from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import { useT } from '@/i18n';

import { ExerciseNote } from './ExerciseNote';

/**
 * What the lifter wrote down for this exercise, shown on its session card:
 * the routine's note for this slot ("reordered because…", F1) and their own
 * note on the exercise, which follows it into every session (F2).
 */
export const SessionNotes = ({
  slotNote,
  exerciseId,
  editing,
  onEditingChange,
}: {
  slotNote: string | null | undefined;
  exerciseId: string;
  /** The card's pencil opens the lifter's note editor. */
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
}) => {
  const t = useT();
  const { user } = useAuth();

  return (
    <View>
      {slotNote ? (
        <View className="mt-2 rounded-field border border-ink-700 px-3 py-2">
          <Text className={LABEL_TEXT}>{t('editor.notes')}</Text>
          <Text className="mt-0.5 text-[13px] leading-[19px] text-ink-200">{slotNote}</Text>
        </View>
      ) : null}
      {user ? (
        <ExerciseNote
          compact
          userId={user.id}
          exerciseId={exerciseId}
          className="mt-2"
          editing={editing}
          onEditingChange={onEditingChange}
        />
      ) : null}
    </View>
  );
};

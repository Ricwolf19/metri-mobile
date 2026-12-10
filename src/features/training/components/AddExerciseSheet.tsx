import { useState } from 'react';
import { Text, View } from 'react-native';

import { Sheet } from '@/components/ui';
import { LEAD_TEXT } from '@/components/ui/typography';
import type { Exercise } from '@/db/schema';
import { useT } from '@/i18n';

import { ExerciseList } from './ExerciseList';

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  /** Exercises already in the session: offering them again would duplicate a slot. */
  exclude: ReadonlySet<string>;
  onPick: (exercise: Exercise) => void;
};

/**
 * The library, searchable, minus what the session already holds — opened from
 * the phantom chip at the end of the session strip. A `fill` sheet: fixed
 * height, so it does not resize under the finger while the search narrows the
 * list, and the list has room at all — a virtualized list has no height of its
 * own, and in a content-sized sheet it collapsed to nothing under the search.
 * It rises as a screen of its own (`openFull`, owner's call, 2026-12-10: a
 * long list takes the full screen), down to 92 % from its chevron.
 */
export const AddExerciseSheet = ({ visible, onClose, userId, exclude, onPick }: Props) => {
  const t = useT();
  // The library list is long: built on the first open, kept for the next.
  const [opened, setOpened] = useState(false);
  if (visible && !opened) setOpened(true);
  return (
    <Sheet visible={visible} onClose={onClose} snapPoints={['92%']} fill openFull>
      {/* The list virtualizes and scrolls itself; this column fills the sheet
          (and shrinks with it to the keyboard) to give it the room. */}
      <View className="px-5" style={{ flex: 1 }}>
        <Text className="mb-1 text-lg font-sans-bold text-ink-50">{t('training.addExercise')}</Text>
        <Text className={`mb-3 ${LEAD_TEXT}`}>{t('training.addExerciseHint')}</Text>
        {opened ? (
          <ExerciseList
            inSheet
            userId={userId}
            exclude={exclude}
            onPick={(exercise) => {
              onClose();
              onPick(exercise);
            }}
          />
        ) : null}
      </View>
    </Sheet>
  );
};

import { useLiveQuery } from '@/db/useLiveQuery';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ControlledInput, useSaveForm } from '@/components/form';
import { EditIcon, TrashIcon } from '@/components/icons';
import { Button, HoldButton, TextLink } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { useTheme } from '@/theme/theme-context';

import { exerciseNoteQuery, saveExerciseNote } from '../exercise-notes.repo';

/**
 * The lifter's own note on an exercise ("left shoulder nags below parallel").
 * Global to the exercise, so it follows it into every future session; edited
 * in place, deleted by hold. `compact` is the live-session variant: one line
 * of chrome, no call to action until there is something to say — the session
 * card opens the editor from its own pencil (`editing` / `onEditingChange`).
 */
export const ExerciseNote = ({
  userId,
  exerciseId,
  compact = false,
  className = '',
  editing: controlled,
  onEditingChange,
}: {
  userId: string;
  exerciseId: string;
  compact?: boolean;
  /** Spacing for the root — applied only when something renders. */
  className?: string;
  /** Controlled editor state, for a caller that opens it from elsewhere. */
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
}) => {
  const t = useT();
  const { muted } = useTheme();
  const { data } = useLiveQuery(exerciseNoteQuery(userId, exerciseId), [userId, exerciseId]);
  const note = data[0]?.note ?? null;
  const [own, setOwn] = useState(false);
  const editing = controlled ?? own;
  const setEditing = (next: boolean) => {
    setOwn(next);
    onEditingChange?.(next);
  };

  // The editor mounts per opening, so it starts from the saved note each time.
  if (editing) {
    return (
      <NoteEditor
        userId={userId}
        exerciseId={exerciseId}
        note={note}
        compact={compact}
        className={className}
        onDone={() => setEditing(false)}
      />
    );
  }

  const startEdit = () => setEditing(true);

  if (!note) {
    return compact ? null : (
      <TextLink label={t('exNote.add')} onPress={startEdit} className={className} />
    );
  }

  return (
    // The session's page is no card, so its note keeps the inset fill that sets it apart;
    // the exercise page's note already sits in a card, where a box would be one inside
    // another (owner's call, 2026-12-03).
    <Pressable
      onPress={startEdit}
      accessibilityRole="button"
      accessibilityLabel={t('exNote.edit')}
      className={[
        'flex-row gap-2',
        compact
          ? 'items-start rounded-field bg-ink-850 px-3 py-2'
          : 'min-h-11 items-center py-2 active:opacity-80',
        className,
      ].join(' ')}
    >
      <Text className={`flex-1 ${HINT_TEXT}`}>{note}</Text>
      <EditIcon color={muted} size={14} />
    </Pressable>
  );
};

const NoteEditor = ({
  userId,
  exerciseId,
  note,
  compact,
  className,
  onDone,
}: {
  userId: string;
  exerciseId: string;
  note: string | null;
  compact: boolean;
  className: string;
  onDone: () => void;
}) => {
  const t = useT();
  const { danger } = useTheme();
  // Save only a real change: the note is stored trimmed, so spaces alone are none.
  // The note is on screen as the editor closes: spoken, never toasted (docs/ui.md "Editors").
  const form = useSaveForm<{ note: string }>({
    defaultValues: { note: note ?? '' },
    normalize: (v) => ({ note: v.note.trim() }),
    onSave: (v) => {
      saveExerciseNote(userId, exerciseId, v.note);
      onDone();
      announce(t('exNote.saved'));
    },
  });
  const remove = () => {
    saveExerciseNote(userId, exerciseId, '');
    onDone();
    announce(t('exNote.deleted'));
  };

  return (
    <View className={`gap-2 ${className}`}>
      <ControlledInput
        control={form.control}
        name="note"
        // The exercise page titles its card with the same words; the session
        // card has no title, so the field names itself there.
        label={compact ? t('exNote.title') : undefined}
        accessibilityLabel={t('exNote.title')}
        hint={t('exNote.example')}
        multiline
        autoFocus
        maxLength={500}
      />
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <Button label={t('common.cancel')} size="sm" onPress={onDone} />
        </View>
        <View className="flex-1">
          <Button
            label={t('editor.save')}
            size="sm"
            variant="brand"
            disabled={!form.canSave}
            onPress={() => form.submit()}
          />
        </View>
        {note ? (
          <HoldButton
            icon={<TrashIcon color={danger} size={16} />}
            accessibilityLabel={t('exNote.delete')}
            onComplete={remove}
          />
        ) : null}
      </View>
    </View>
  );
};

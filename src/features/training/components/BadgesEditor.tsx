import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { XIcon } from '@/components/icons';
import { Button, Input } from '@/components/ui';
import { MAX_BADGES, MAX_BADGE_LEN } from '@/features/training/badge-limits';
import { useI18n, useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import { badgeLabel } from '../programs/badge-copy';

/** Chip list + add field for a slot's cues ("PAUSA", "MISMO PESO"), capped at
 * MAX_BADGES: the routine's instructions for the exercise, edited in the slot
 * editor only — the exercise's own setup lives in its personal note. */
export const BadgesEditor = ({
  value,
  onChange,
}: {
  value: string[];
  onChange: (badges: string[]) => void;
}) => {
  const t = useT();
  const { muted } = useTheme();
  const { locale } = useI18n();
  const [input, setInput] = useState('');

  const add = () => {
    const v = input.trim().slice(0, MAX_BADGE_LEN);
    if (!v || value.length >= MAX_BADGES) return;
    onChange([...value, v]);
    setInput('');
  };

  return (
    <View>
      {value.length ? (
        <View className="mb-3 flex-row flex-wrap gap-2">
          {value.map((b, i) => (
            <View
              key={`${b}-${i}`}
              className="max-w-full flex-row items-center gap-1.5 rounded-full bg-ink-800 px-3 py-1.5"
            >
              <Text
                numberOfLines={1}
                className="shrink font-mono-medium text-xs tracking-wide text-ink-200"
              >
                {badgeLabel(b, locale)}
              </Text>
              <Pressable
                onPress={() => onChange(value.filter((_, j) => j !== i))}
                hitSlop={16}
                accessibilityRole="button"
                accessibilityLabel={t('common.removeNamed', { name: badgeLabel(b, locale) })}
              >
                <XIcon color={muted} size={13} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {value.length < MAX_BADGES ? (
        <View>
          <View className="flex-row items-end gap-2">
            <View className="flex-1">
              <Input
                label={t('editor.newBadge')}
                value={input}
                onChangeText={setInput}
                maxLength={MAX_BADGE_LEN}
                autoCapitalize="characters"
                onSubmitEditing={add}
                returnKeyType="done"
              />
            </View>
            <Button label={t('editor.addBadge')} fullWidth={false} onPress={add} />
          </View>
          {/* Under the row, not the field's own hint: the button lines up with the box. */}
          <Text className="mt-1.5 text-xs text-ink-300">{t('editor.badgeExample')}</Text>
        </View>
      ) : null}
    </View>
  );
};

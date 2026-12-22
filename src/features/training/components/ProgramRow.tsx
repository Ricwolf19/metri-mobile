import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { ITEM_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import type { Program } from '@/db/schema';
import { useT } from '@/i18n';

import { StartButton } from './StartButton';

type Props = { program: Program; className?: string };

/**
 * One of the lifter's own programs as a compact row of the catalogue's card
 * (`/training/programs`, owner's request 2026-12-21: a card each made a long
 * scroll of a long list): the name, the description on one line and its Start.
 * The row opens the program's page, where the rest of it waits.
 */
export const ProgramRow = ({ program, className = '' }: Props) => {
  const router = useRouter();
  const t = useT();
  return (
    <View className={`min-h-11 flex-row items-center gap-3 py-2.5 ${className}`}>
      <Pressable
        onPress={() =>
          router.push({ pathname: '/training/program/[id]', params: { id: program.id } })
        }
        accessibilityRole="button"
        className="min-w-0 flex-1 active:opacity-80"
      >
        <Text className={ITEM_TITLE} numberOfLines={2}>
          {program.name}
        </Text>
        <Text className={`mt-0.5 ${LEAD_TEXT}`} numberOfLines={1}>
          {program.description || t('training.noDescription')}
        </Text>
      </Pressable>
      <StartButton
        accessibilityLabel={t('training.startProgram', { name: program.name })}
        onPress={() =>
          router.push({ pathname: '/training/start/[id]', params: { id: program.id } })
        }
      />
    </View>
  );
};

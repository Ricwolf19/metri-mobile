import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import {
  BadgeRow,
  Card,
  CARD_GUTTER,
  ClampedText,
  PressableScale,
  ReadMoreButton,
} from '@/components/ui';
import { CARD_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import type { Program } from '@/db/schema';
import { presetProgramAbout, presetProgramCopy } from '@/features/training/programs';
import { useI18n, useT } from '@/i18n';

import { StartButton } from './StartButton';

type Props = { program: Program };

/**
 * Program tile: the name with its Start inline beside it (to validation +
 * schedule), then what the program is. A preset (owner's call, 2026-12-02: its
 * description was too long for a card) says it in a short lead, its key facts
 * as badges and "Read more", which opens the detail, where the rest waits; a
 * program of the lifter's own clamps its description to two lines, whose
 * "Read more" opens the detail too, as the body does (edit/delete live there).
 */
export const ProgramCard = ({ program }: Props) => {
  const router = useRouter();
  const t = useT();
  const { locale } = useI18n();
  const preset = presetProgramCopy(program.id, locale);
  const about = presetProgramAbout(program.id, locale);
  const name = preset?.name ?? program.name;
  const openDetail = () =>
    router.push({ pathname: '/training/program/[id]', params: { id: program.id } });

  return (
    <PressableScale onPress={openDetail}>
      <Card>
        <View className="flex-row items-center gap-3">
          <Text className={`min-w-0 flex-1 ${CARD_TITLE}`} numberOfLines={2}>
            {name}
          </Text>
          <StartButton
            accessibilityLabel={t('training.startProgram', { name })}
            onPress={() =>
              router.push({ pathname: '/training/start/[id]', params: { id: program.id } })
            }
          />
        </View>
        {preset && about ? (
          <>
            <Text numberOfLines={3} className={`mt-1.5 ${LEAD_TEXT}`}>
              {preset.description}
            </Text>
            <View className="mt-3">
              <BadgeRow items={about.facts.map((value) => ({ value }))} bleed={CARD_GUTTER} />
            </View>
            {/* One "Read more" per card: its spoken name says which program it opens. */}
            <ReadMoreButton
              className="mt-2"
              accessibilityLabel={t('program.readMoreNamed', { name })}
              onPress={openDetail}
            />
          </>
        ) : program.description ? (
          // No description draws nothing: a sentence saying so was noise on every card.
          <ClampedText lines={2} onReadMore={openDetail} className={`mt-1.5 ${LEAD_TEXT}`}>
            {program.description}
          </ClampedText>
        ) : null}
      </Card>
    </PressableScale>
  );
};

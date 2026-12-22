import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { BadgeRow, ClampedText, ReadMoreButton, SCREEN_GUTTER } from '@/components/ui';
import { BODY_TEXT, ITEM_TITLE, LEAD_TEXT } from '@/components/ui/typography';
import { presetProgramAbout, type PresetMore } from '@/features/training/programs';
import { useI18n, useT } from '@/i18n';

type Props = {
  programId: string;
  /** The lead: a preset's short description, a program's own, or the "no description" line. */
  lead: string;
  /** The lead is that stand-in line: muted. */
  empty?: boolean;
};

/** One part of what the lead leaves out: a small heading over its text. */
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <View className="gap-1">
    <Text accessibilityRole="header" className={ITEM_TITLE}>
      {title}
    </Text>
    {children}
  </View>
);

/** The parts, each read on its own: who, the kit, how it runs (one line each), plainly. */
const MoreParts = ({ more }: { more: PresetMore }) => {
  const t = useT();
  return (
    <View testID="program-more" className="gap-4">
      <Part title={t('program.aboutWho')}>
        <Text className={BODY_TEXT}>{more.who}</Text>
      </Part>
      <Part title={t('program.aboutNeeds')}>
        <Text className={BODY_TEXT}>{more.needs}</Text>
      </Part>
      <Part title={t('program.aboutRuns')}>
        <View className="gap-1.5">
          {more.runs.map((line) => (
            <View key={line} className="flex-row gap-2">
              {/* The bullet is drawn, not read: each line is its own sentence. Centred on the
                  first line (leading-6, 21 dp: a 3.5 dp dot from 8.75). */}
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                className="mt-2.5 h-1 w-1 rounded-full bg-ink-400"
              />
              <Text className={`min-w-0 flex-1 ${BODY_TEXT}`}>{line}</Text>
            </View>
          ))}
        </View>
      </Part>
      {more.plainly ? (
        <Part title={t('program.aboutPlainly')}>
          <Text className={BODY_TEXT}>{more.plainly}</Text>
        </Part>
      ) : null}
    </View>
  );
};

/**
 * What a program is, atop its screen (owner's call, 2026-12-02: the presets'
 * descriptions were too long to read). A preset says it in a short lead, its
 * key facts as badges (level, days a week, length, where, a session's length),
 * and the rest — who it is for, what it needs, how it runs, what it cannot do —
 * behind "Read more", in short parts that expand in place. A program of the
 * lifter's own shows its description whole: it is theirs, and has no parts.
 */
export const ProgramAbout = ({ programId, lead, empty = false }: Props) => {
  const { locale } = useI18n();
  const about = presetProgramAbout(programId, locale);
  const [open, setOpen] = useState(false);

  return (
    <View className="mb-5 gap-3">
      {/* A lifter's own description can run long: four lines, then "Read more". */}
      {about || empty ? (
        <Text className={LEAD_TEXT}>{lead}</Text>
      ) : (
        <ClampedText lines={4} className={LEAD_TEXT}>
          {lead}
        </ClampedText>
      )}
      {about ? (
        <>
          <BadgeRow items={about.facts.map((value) => ({ value }))} bleed={SCREEN_GUTTER} />
          {open ? <MoreParts more={about.more} /> : null}
          {/* A toggle, not a link: the guide's link under it on a home preset stays the
              only underlined line (owner's call, 2026-12-03). */}
          <ReadMoreButton size="base" expanded={open} onPress={() => setOpen((v) => !v)} />
        </>
      ) : null}
    </View>
  );
};

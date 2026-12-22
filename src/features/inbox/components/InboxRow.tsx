import { Pressable, Text, View } from 'react-native';

import { ExternalLinkIcon, type ActivityIcon } from '@/components/icons';
import { Button, ClampedText, IconButton } from '@/components/ui';
import { CONTROL_FONT_SCALE, LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { PRESS_RIPPLE, tokenHex } from '@/theme/tokens';

const RIPPLE = { color: PRESS_RIPPLE };

/** A small button's 31.5 dp (`min-h-9`, rem 14) reaches 44 dp with this above and below. */
export const ACTION_SLOP = { top: 7, bottom: 7 };

/** An unread row's glyph and its icon buttons: as quiet as the header's book (ink-300). */
const GLYPH = tokenHex('--ink-300');
/** A read row's glyph: the done state's faint ink, no accent. */
const GLYPH_READ = tokenHex('--ink-500');
/** The "Opens metrifitness.com" glyph beside its meta-ink words. */
const WEB_GLYPH = tokenHex('--ink-400');

export type InboxGlyph = typeof ActivityIcon;

/** A text button under the row: what can be done with it ("Do it", "Open", "Restore"). */
export type RowAction = {
  label: string;
  /** Its spoken name, which names the row too: 'Do it: …'. */
  accessibilityLabel: string;
  onPress: () => void;
  /** The row's main action: drawn as a button, the rest as quiet text buttons. */
  primary?: boolean;
};

/** An icon button at the end of the row's actions: mark read ⇄ unread, delete. */
export type RowIcon = {
  key: string;
  icon: InboxGlyph;
  /** Its spoken name, which names the row too: 'Mark "…" as read'. */
  accessibilityLabel: string;
  onPress: () => void;
};

type Props = {
  /** The kind's glyph, drawn at 17 in the row's ink. */
  glyph: InboxGlyph;
  /** Overrides the glyph's ink (a done step's lime check). */
  glyphColor?: string;
  /** What the row is and when: "Insight · 2 Dec 2026", "Step 2 · Done". */
  meta: string;
  title: string;
  body: string;
  /**
   * Not read yet: a dot AND the word (`unreadLabel`) AND a bold title — never
   * the dot alone. Read (or done, or deleted), the row is drawn as read.
   */
  unread: boolean;
  /** The word an unread row carries: "Unread" for a note, "New" for news. */
  unreadLabel: string;
  /** The tap opens a web page in the browser. */
  external?: boolean;
  /** Absent: the row only reads (news with nowhere to go, a deleted note). */
  onOpen?: () => void;
  /** Text buttons under the text, each one reachable on its own by a screen reader. */
  actions?: readonly RowAction[];
  /** Icon buttons at the end of that line: the double check or the envelope, the bin. */
  icons?: readonly RowIcon[];
};

/**
 * One line of the inbox, a note, a first step or a piece of news: its glyph,
 * what it is and when, the title, two lines of body ("Read more" opens the
 * rest in place), for a page on metrifitness.com that it opens there, and the row's
 * actions under it — its text buttons, then its icon buttons at the end. A
 * screen reader hears the text as one button, the body in full, then each
 * action on its own — never nested in it.
 *
 * A row already read is told by WEIGHT, never by fading its copy (owner's
 * decision, 2026-12-21, after the root text-role rule: no sentence below
 * ink-300): the title drops from bold to medium and stays ink-50, the body
 * stays `LEAD_TEXT` (ink-300), the meta and the "Opens metrifitness.com" line
 * `META_TEXT` (ink-400) read or not; only the glyphs — decoration — go to
 * ink-500, and the unread dot and word leave. Its buttons keep their own
 * palette: a read note is still worth opening.
 */
export const InboxRow = ({
  glyph: Glyph,
  glyphColor,
  meta,
  title,
  body,
  unread,
  unreadLabel,
  external = false,
  onOpen,
  actions = [],
  icons = [],
}: Props) => {
  const t = useT();
  const spoken = [unread ? unreadLabel : '', meta, title, body, external ? t('inbox.opensWeb') : '']
    .filter(Boolean)
    .join('. ');

  const content = (
    <>
      <View className="mt-0.5 h-9 w-9 items-center justify-center rounded-full bg-ink-750">
        <Glyph color={glyphColor ?? (unread ? GLYPH : GLYPH_READ)} size={17} />
      </View>
      <View className="min-w-0 flex-1">
        <View className="flex-row flex-wrap items-center gap-x-1.5">
          {unread ? <View className="h-2 w-2 rounded-full bg-brand" /> : null}
          <Text
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className={[
              // META's size and ink whether read or not: a date is data, and
              // ink-500 is for state, never copy (the read state is the weight below).
              `shrink font-sans-medium ${META_TEXT}`,
            ].join(' ')}
          >
            {unread ? `${meta} · ${unreadLabel}` : meta}
          </Text>
        </View>
        <Text
          className={[
            // Read or not, the title stays a title (ink-50): a read note drops a
            // weight, not below the ink a sentence needs.
            'mt-1 text-base leading-6 text-ink-50',
            unread ? 'font-sans-bold' : 'font-sans-medium',
          ].join(' ')}
        >
          {title}
        </Text>
        <ClampedText lines={2} className={`mt-1 ${LEAD_TEXT}`}>
          {body}
        </ClampedText>
        {external ? (
          <View className="mt-1.5 flex-row items-center gap-1.5">
            <ExternalLinkIcon color={unread ? WEB_GLYPH : GLYPH_READ} size={13} />
            <Text className={META_TEXT}>{t('inbox.opensWeb')}</Text>
          </View>
        ) : null}
      </View>
    </>
  );

  return (
    <View className="py-3">
      {onOpen ? (
        <Pressable
          onPress={onOpen}
          android_ripple={RIPPLE}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          className="min-h-11 flex-row gap-3"
        >
          {content}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={spoken} className="flex-row gap-3">
          {content}
        </View>
      )}
      {actions.length || icons.length ? (
        // Under the text, past the glyph's column: the text buttons, then the icons at the end.
        <View className="mt-2 flex-row items-center gap-3">
          <View className="w-9" />
          <View className="min-w-0 flex-1 flex-row flex-wrap gap-2">
            {actions.map((action) => (
              <Button
                key={action.label}
                label={action.label}
                accessibilityLabel={action.accessibilityLabel}
                onPress={action.onPress}
                variant={action.primary ? 'secondary' : 'ghost'}
                size="sm"
                fullWidth={false}
                hitSlop={ACTION_SLOP}
              />
            ))}
          </View>
          {icons.length ? (
            // `gap-5` (17.5 dp): two 8 dp slops never overlap, so a tap between is never a toss-up.
            <View className="flex-row gap-5">
              {icons.map(({ key, icon: Icon, accessibilityLabel, onPress }) => (
                <IconButton
                  key={key}
                  icon={<Icon color={GLYPH} size={17} />}
                  accessibilityLabel={accessibilityLabel}
                  onPress={onPress}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

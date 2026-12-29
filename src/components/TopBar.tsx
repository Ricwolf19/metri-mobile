import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { ActiveSessionBar } from '@/features/training/components/ActiveSessionBar';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';
import { tokenHex } from '@/theme/tokens';

import { BookIcon, ChevronLeftIcon } from './icons';
import { IconButton } from './ui/IconButton';
import { ScrollRow } from './ui/ScrollRow';
import { CONTROL_FONT_SCALE } from './ui/typography';

/** The back chevron: ink-100, the bar's strongest glyph after the title. */
const BACK_GLYPH = tokenHex('--ink-100');

type Props = {
  showBack?: boolean;
  /** Replaces `router.back()` for a screen whose way out is not the stack (e.g. an onboarding step). */
  onBack?: () => void;
  /** The page's title: up to two lines, then an ellipsis. */
  title?: string;
  /** Keep the title on ONE line that scrolls sideways when it overflows, its
   * edge fading where more is hidden, instead of growing the bar with a second
   * line: for a title read at a glance on a screen whose height is the work
   * area (the session's split name). */
  titleScroll?: boolean;
  /** One line under the title (a split's week, the meal, the day). A sentence
   * that explains the page belongs in the content (`ScreenLead`), where it wraps. */
  subtitle?: string;
  /** The screen's own actions, at the trailing end: `IconButton`s, or one short labelled
   * 44 dp pill (the session summary's Reopen). */
  right?: React.ReactNode;
  /** When set, shows a "how to use" book button linking to that doc section. */
  docId?: string;
};

/**
 * A nested screen's top app bar — Material's small top app bar, iOS's
 * navigation bar: back, the page's title (+ subtitle) and its actions. It
 * lives in `Screen`'s `header` slot, which holds it FIXED above the content
 * (`TopBarFrame`): it never hides, so back and the screen's actions stay where
 * the thumb left them. The title is the page's only title — no `ScreenTitle`
 * under it. Tab screens have no top bar at all (`TabHeader`).
 *
 * Its content keeps `py-2` (7 dp, `TOP_BAR_GAP`'s room) from the status bar
 * above and the hairline below, whatever it holds — a two-line title, a 44 dp
 * pill — so a scrolled page never runs into it (owner's report, 2026-12-03,
 * on the session summary). The back target stays 44 dp and gives back, in
 * negative margin, what it takes beyond that line, so a one-line bar is 48 dp.
 * While a session runs, its bar sits under this one (`ActiveSessionBar`).
 * @see docs/ui.md "Screens"
 */
export const TopBar = ({
  showBack,
  onBack,
  title,
  titleScroll = false,
  subtitle,
  right,
  docId,
}: Props) => {
  const router = useRouter();
  const t = useT();
  const { brand } = useTheme();

  const titleClass = [
    'font-sans-semibold text-ink-50',
    subtitle ? 'text-[15px] leading-[19px]' : 'text-[17px] leading-[22px]',
  ].join(' ');
  const titleText = (lines: 1 | 2) => (
    <Text
      numberOfLines={lines}
      maxFontSizeMultiplier={CONTROL_FONT_SCALE}
      accessibilityRole="header"
      className={titleClass}
    >
      {title}
    </Text>
  );

  return (
    <>
      <View className="min-h-12 flex-row items-center px-5 py-2">
        {showBack ? (
          <Pressable
            onPress={onBack ?? (() => router.back())}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            // A 44 dp target, pulled into the gutter so the glyph keeps its place,
            // its margins giving back what it takes beyond the bar's 34 dp line.
            className="-my-1.5 -ml-3 mr-1 h-11 w-11 items-center justify-center rounded-full active:bg-ink-800"
          >
            <ChevronLeftIcon color={BACK_GLYPH} size={26} />
          </Pressable>
        ) : null}

        <View className="min-w-0 flex-1 justify-center">
          {title ? (
            titleScroll ? (
              <ScrollRow className="items-center">{titleText(1)}</ScrollRow>
            ) : (
              titleText(2)
            )
          ) : null}
          {subtitle ? (
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className="text-[12px] leading-[15px] text-ink-300"
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {docId || right ? (
          <View className="ml-3 shrink-0 flex-row items-center gap-3">
            {docId ? (
              <IconButton
                icon={<BookIcon color={brand} size={18} />}
                onPress={() => router.push({ pathname: '/docs/[id]', params: { id: docId } })}
                accessibilityLabel={t('topbar.howTo')}
              />
            ) : null}
            {right}
          </View>
        ) : null}
      </View>
      <ActiveSessionBar />
    </>
  );
};

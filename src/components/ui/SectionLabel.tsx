import { Text, View } from 'react-native';

import { ClampedText } from './ClampedText';
import { FitText } from './FitText';
import { SECTION_RULE, sectionRoom } from './section-room';
import { useJumpAnchor } from './SectionJump';
import { CONTROL_FONT_SCALE, LEAD_TEXT, SECTION_TITLE } from './typography';

type Props = {
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  /** A small control right after the title (the "?" that opens the section's manual). */
  info?: React.ReactNode;
  /** Trailing control on the label's own line (e.g. a screen's Customize link). */
  right?: React.ReactNode;
  /** The tab's jump-row stop this heading marks (`TabScreen`'s `jump`): a tap
   * on that chip scrolls here. Inert outside a tab. */
  anchor?: string;
  /** Replaces the space above (`mt-9` by default); the space below stays. */
  className?: string;
  /**
   * Hold the title on ONE line beside its controls (`FitText`): it shrinks to fit, and when
   * even that cannot hold it, steps down to the first of these shorter forms that fits (`true`:
   * none). For a title that is a value, a day or a week, which wrapping pushed under its stepper.
   */
  fit?: true | readonly string[];
  /**
   * A hairline above the title, splitting the room above it evenly (owner's request,
   * 2026-12-21: a run of titles over one row each read as a wall). For a section that follows
   * one ending on the bare page (a lone row, a control, a button, paragraphs). Never the first,
   * never under a card's own edge, between a title and its own content, in a sheet's short list,
   * or where groups already carry a mark (the timeline's months). A component that heads a section
   * takes `rule` from its screen, the only one that knows what is above.
   */
  rule?: boolean;
};

/**
 * A section's heading: the title in `SECTION_TITLE` (20 dp bold, ink-50) with
 * room above it, so a section reads as one rather than as another line of the
 * card before it (owner's call, 2026-12-01: the 10.5 dp mono label was too small
 * to read or to tell sections apart). The optional hint always stacks BELOW the
 * label, in the lead's 14 dp ink-300 — never beside it, so long ES copy cannot
 * push it off-screen — and clamps at three lines with a measured "Read more". The title wraps rather than clips — or, with `fit`, holds one
 * line beside its controls, shrinking and then stepping down to a shorter form;
 * like the page title it is capped against the OS font size, while the hint is
 * body copy and never is.
 */
export const SectionLabel = ({
  label,
  hint,
  icon,
  info,
  right,
  anchor,
  className,
  fit,
  rule = false,
}: Props) => {
  const attach = useJumpAnchor(anchor);
  return (
    // An anchor is measured, so its view must never be flattened away.
    <View
      ref={attach}
      collapsable={attach ? false : undefined}
      // Ruled, `mt-9`'s room is split around the line (`section-room.ts`).
      className={['mb-3', sectionRoom(rule, className)].join(' ')}
    >
      {rule ? (
        // Decoration: the heading under it already says a section starts.
        <View
          testID="section-rule"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className={SECTION_RULE}
        />
      ) : null}
      <View className="flex-row items-center gap-2">
        {icon}
        {fit ? (
          <FitText
            forms={fit === true ? [label] : [label, ...fit]}
            className={SECTION_TITLE}
            accessibilityRole="header"
            after={info}
          />
        ) : (
          <>
            <Text
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              accessibilityRole="header"
              className={`min-w-0 shrink ${SECTION_TITLE}`}
            >
              {label}
            </Text>
            {info ? <View className="shrink-0">{info}</View> : null}
          </>
        )}
        {right ? <View className="ml-auto shrink-0">{right}</View> : null}
      </View>
      {hint ? (
        <View className="mt-1.5">
          <ClampedText lines={3} className={LEAD_TEXT}>
            {hint}
          </ClampedText>
        </View>
      ) : null}
    </View>
  );
};

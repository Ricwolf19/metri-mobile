import { Text, View } from 'react-native';

import { FitText } from './FitText';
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
};

/**
 * A section's heading: the title in `SECTION_TITLE` (20 dp bold, ink-50) with
 * room above it, so a section reads as one rather than as another line of the
 * card before it (owner's call, 2026-12-01: the 10.5 dp mono label was too small
 * to read or to tell sections apart). The optional hint always stacks BELOW the
 * label, in the lead's 12.25 dp ink-300 — never beside it, so long ES copy cannot
 * push it off-screen. The title wraps rather than clips — or, with `fit`, holds one
 * line beside its controls, shrinking and then stepping down to a shorter form;
 * like the page title it is capped against the OS font size, while the hint is
 * body copy and never is.
 */
export const SectionLabel = ({ label, hint, icon, info, right, anchor, className, fit }: Props) => {
  const attach = useJumpAnchor(anchor);
  return (
    // An anchor is measured, so its view must never be flattened away.
    <View
      ref={attach}
      collapsable={attach ? false : undefined}
      className={['mb-3', className ?? 'mt-9'].join(' ')}
    >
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
      {hint ? <Text className={`mt-1 ${LEAD_TEXT}`}>{hint}</Text> : null}
    </View>
  );
};

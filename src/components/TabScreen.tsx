import { useSpotlight } from '@/features/spotlight/context';
import { ActiveSessionTabFrame } from '@/features/training/components/ActiveSessionBar';

import { TabHeader } from './TabHeader';
import { Screen } from './ui/Screen';
import type { JumpItem } from './ui/section-jump';
import { JumpScope, useSectionJump } from './ui/SectionJump';

type Props = {
  /** The tab's name, in its title row. */
  title: string;
  /** What the tab is for, under the title row; it wraps. */
  subtitle?: string;
  /** The tab's sections, in page order, as a jump row under the title: each id
   * is the `anchor` of its `SectionLabel`. Omitted, the tab has no row. */
  jump?: readonly JumpItem[];
  children: React.ReactNode;
};

/**
 * The frame every tab screen shares, so the four never drift apart: a scroll
 * `Screen` that pads the status bar only (the docked `TabBar` under it holds
 * the bottom inset), the screen gutter and the room after the last block, the
 * pull at the top that opens the spotlight (only tabs opt in, src/components/AGENTS.md "Spotlight"),
 * and its `TabHeader` title row as the first block. A tab that names its
 * sections (`jump`) gets the jump row under the title, and its pinned copy over
 * the page once the title has scrolled away (`SectionJump.tsx`).
 */
export const TabScreen = ({ title, subtitle, jump, children }: Props) => {
  const spotlight = useSpotlight();
  const sections = useSectionJump(jump);
  return (
    // While a session runs, its bar sits fixed above the scroll content and the
    // frame pads the status bar in the screen's place (`ActiveSessionTabFrame`).
    <ActiveSessionTabFrame>
      {(edges) => (
        <Screen
          scroll
          edges={edges}
          contentClassName="px-5 pb-12"
          onPullHold={spotlight?.open}
          {...sections.screen}
        >
          <TabHeader title={title} subtitle={subtitle} />
          {sections.row}
          <JumpScope jump={sections.jump}>{children}</JumpScope>
        </Screen>
      )}
    </ActiveSessionTabFrame>
  );
};

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, isHiddenFromAccessibility, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { haptic } from '@/lib/haptics';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { JumpItem, SectionJump } from './section-jump';
import { JumpRow, useSectionJump } from './SectionJump';

jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
// The gesture handler's native module is not registered under Jest (Sheet.test.tsx).
jest.mock('react-native-gesture-handler/lib/commonjs/RNGestureHandlerModule', () =>
  jest.requireActual('react-native-gesture-handler/lib/commonjs/mocks/mocks'),
);
// The controller, each jump it is asked for recorded (its bookkeeping is
// section-jump.test.ts's).
const mockJumpTo = jest.fn<(id: string) => void>();
jest.mock('./section-jump', () => {
  const actual = jest.requireActual<typeof import('./section-jump')>('./section-jump');
  return {
    ...actual,
    makeSectionJump: () => {
      const jump = actual.makeSectionJump();
      return {
        ...jump,
        jumpTo: (id: string) => {
          mockJumpTo(id);
          jump.jumpTo(id);
        },
      };
    },
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, right: 0, bottom: 34, left: 0 },
};

const ITEMS: JumpItem[] = [
  {
    id: 'today',
    label: 'diary.today',
    subsections: [
      { id: 'water', label: 'water.title' },
      { id: 'meals', label: 'jump.meals' },
    ],
  },
  { id: 'phase', label: 'nutrition.phaseSection' },
  { id: 'reports', label: 'reports.title' },
];

const STRIP = { attach: () => {}, onScrollX: () => {} };

const row = (active: string | null, onJump = jest.fn(), onList = jest.fn()) =>
  renderWithProviders(
    <JumpRow items={ITEMS} active={active} leads onJump={onJump} onList={onList} strip={STRIP} />,
  );

/** A tab's frame in miniature: the row under the title, then the overlay over the page. */
const Tab = ({ onReady }: { onReady: (jump: SectionJump) => void }) => {
  const sections = useSectionJump(ITEMS);
  onReady(sections.jump);
  return (
    <>
      {sections.row}
      {sections.screen.overlay}
    </>
  );
};

const tab = async () => {
  let jump: SectionJump | null = null;
  await renderWithProviders(
    <SafeAreaProvider initialMetrics={METRICS}>
      <Tab onReady={(j) => (jump = j)} />
    </SafeAreaProvider>,
  );
  return () => jump!;
};

/** Whether each copy of a chip — in place, then pinned — is out of a screen reader's reach. */
const hidden = (name: string) =>
  screen
    .getAllByText(name, { includeHiddenElements: true })
    .map((node) => isHiddenFromAccessibility(node));

describe('JumpRow', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  it('lists the sections by name, in page order, and never their subsections', async () => {
    await row(null);
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityHint)).toEqual([
      'Scrolls to this section',
      'Scrolls to this section',
      'Scrolls to this section',
    ]);
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('Phase & targets')).toBeTruthy();
    expect(screen.getByText('Reports')).toBeTruthy();
    expect(screen.queryByText('Water')).toBeNull();
  });

  it('jumps from a chip of another section, and lists them all from the lit one', async () => {
    const onJump = jest.fn();
    const onList = jest.fn();
    await row('phase', onJump, onList);
    await fireEvent.press(screen.getByText('Reports'));
    expect(onJump.mock.calls).toEqual([['reports']]);

    const badge = screen.getByRole('button', { name: 'Section: Phase & targets' });
    expect(badge.props.accessibilityHint).toBe('Lists every section');
    // 44 dp: a 33.5 dp pill and its slop.
    expect(badge.props.hitSlop).toEqual({ top: 6, bottom: 6 });
    await fireEvent.press(badge);
    expect(onList).toHaveBeenCalledTimes(1);
    expect(onJump).toHaveBeenCalledTimes(1);
  });

  it('marks the section being read, and only that one', async () => {
    await row('reports');
    const selected = screen
      .getAllByRole('button')
      .map((b) => b.props.accessibilityState?.selected ?? false);
    expect(selected).toEqual([false, false, true]);
  });
});

describe('useSectionJump', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  // Owner's report, 2026-12-10: the pinned row lives outside the scroll view,
  // so it is drawn twice. Exactly one copy may ever be reached: the other is
  // out of a screen reader's reach, and the pinned one takes no touch at rest
  // (the UI thread shows it and lets it be touched by one rule, `isPinned`).
  it('keeps exactly one copy of the row within reach, the pinned one once pinned', async () => {
    const jump = await tab();
    expect(hidden('Today')).toEqual([false, true]);
    // At rest the copy over the page draws nothing and takes no touch.
    expect(screen.getByTestId('jump-pinned', { includeHiddenElements: true })).toHaveStyle({
      opacity: 0,
      pointerEvents: 'none',
    });

    await act(() => {
      jump().onRowLayout({
        nativeEvent: { layout: { x: 0, y: 100, width: 390, height: 52 } },
      } as never);
      jump().onScroll({
        nativeEvent: {
          contentOffset: { x: 0, y: 400 },
          layoutMeasurement: { width: 390, height: 700 },
          contentSize: { width: 390, height: 3000 },
        },
      } as never);
    });
    expect(hidden('Today')).toEqual([true, false]);
  });

  // Owner's call, 2026-12-03: the badge of the section being read lists every
  // section. 2026-12-10: a section's subsections sit indented under it there
  // (never as chips), and one goes straight to its place; the shown one is
  // checked, picking it again is no jump, and a jump is never a haptic.
  it('lists every section and its subsections from the lit chip', async () => {
    await tab();
    await fireEvent.press(screen.getByRole('button', { name: 'Today' }));
    expect(mockJumpTo.mock.calls).toEqual([['today']]);

    await fireEvent.press(screen.getByRole('button', { name: 'Section: Today' }));
    expect(screen.getByRole('header', { name: 'Sections' })).toBeTruthy();
    // The sheet's entries: the section shown checked, its subsections named with it.
    expect(screen.getByRole('button', { name: 'Today', selected: true })).toBeTruthy();
    const water = screen.getByRole('button', { name: 'Water, in Today', selected: false });
    expect(screen.getByRole('button', { name: 'Meals, in Today' })).toBeTruthy();

    await fireEvent.press(water);
    expect(mockJumpTo.mock.calls).toEqual([['today'], ['water']]);
    // The row lights the section the subsection sits in.
    const badge = screen.getByRole('button', { name: 'Section: Today' });

    await fireEvent.press(badge);
    expect(screen.getByRole('button', { name: 'Water, in Today', selected: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Today', selected: false })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Water, in Today' }));
    expect(mockJumpTo).toHaveBeenCalledTimes(2);

    await fireEvent.press(badge);
    // The row's own chip, then the sheet's entry.
    const reports = screen.getAllByRole('button', { name: 'Reports' });
    await fireEvent.press(reports[reports.length - 1]!);
    expect(mockJumpTo).toHaveBeenLastCalledWith('reports');
    expect(haptic).not.toHaveBeenCalled();
  });
});

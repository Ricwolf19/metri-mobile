import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { TabHeader } from './TabHeader';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily (inside the returned functions).
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useRouter: () => ({ push: mockPush, replace: jest.fn() }),
}));
jest.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({ tier: 'free', isLocalOnly: false, signOut: jest.fn() }),
}));
let mockOffline = false;
jest.mock('@/lib/useIsOffline', () => ({ useIsOffline: () => mockOffline }));
// The menu's sync panel is a sheet of its own, tested there.
jest.mock('@/features/sync/SyncPanel', () => ({ SyncPanel: () => null }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);

describe('TabHeader', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockOffline = false;
    jest.clearAllMocks();
  });

  // A tab has no top bar: its title row carries what the floating pill held.
  // The sync avatar and the beta flask went to the menu (owner's call,
  // 2026-12-02): the row keeps the inbox, the guides and the menu, last.
  it('puts the tab’s title beside the inbox, the guides and the menu, and nothing else', async () => {
    await renderWithProviders(<TabHeader title="Nutrition" subtitle="What you ate today." />);
    expect(screen.getByRole('header').props.children).toBe('Nutrition');
    expect(screen.getByText('What you ate today.')).toBeTruthy();
    const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(names).toEqual([expect.stringMatching(/^Inbox/), 'Guides & tools', 'More options']);
  });

  // The controls leave a narrow phone little room for the title: a long
  // Spanish name, or a larger font, shrinks rather than wrapping under them.
  it('keeps the title to one line that shrinks to fit beside the controls', async () => {
    await renderWithProviders(<TabHeader title="Nutrición" />);
    const title = screen.getByRole('header');
    expect(title.props.numberOfLines).toBe(1);
    expect(title.props.adjustsFontSizeToFit).toBe(true);
  });

  // The knowledge base left the tab bar (2026-12-01): every tab's book opens it, and the
  // quick answers that glyph used to open are its first entry.
  it('opens the knowledge base', async () => {
    await renderWithProviders(<TabHeader title="Home" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Guides & tools' }));
    expect(mockPush.mock.calls).toEqual([['/explore']]);
  });

  // Offline shows only while offline, over the row (owner's call, 2026-12-10): a glyph with its
  // words, the same buttons in the same order, and nothing at all online.
  it('says when the phone is offline without adding or moving a control', async () => {
    const { rerender } = await renderWithProviders(<TabHeader title="Home" />);
    const offline = 'Offline. Everything you log is still saved on this phone.';
    expect(screen.queryByLabelText(offline)).toBeNull();

    mockOffline = true;
    await rerender(<TabHeader title="Home" />);
    const badge = screen.getByLabelText(offline);
    expect(badge.props.pointerEvents).toBe('none');
    expect(badge.props.className).toContain('absolute');
    const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(names).toEqual([expect.stringMatching(/^Inbox/), 'Guides & tools', 'More options']);
  });
});

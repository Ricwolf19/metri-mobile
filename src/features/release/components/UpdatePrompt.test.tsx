import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { DialogProvider, useDialog } from '@/components/ui';
import { holdSheetOpen } from '@/components/ui/sheet-open';
import { ANNOUNCEMENTS } from '@/features/announcements/data';
import { settings, storage } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { UpdatePrompt } from './UpdatePrompt';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily (inside the returned functions).
type MockUpdates = {
  isUpdatePending: boolean;
  downloadedUpdate?: { updateId?: string; createdAt: Date };
};
let mockUpdates: MockUpdates = { isUpdatePending: false };
const mockReload = jest.fn<() => Promise<void>>();
// expo-updates is native: the state `useUpdates()` reads is what the test sets.
jest.mock('expo-updates', () => ({
  isEnabled: true,
  runtimeVersion: 'rt-1',
  useUpdates: () => mockUpdates,
  reloadAsync: () => mockReload(),
}));
jest.mock('@/lib/telemetry', () => ({ captureError: () => {} }));
// Home in front unless a test says otherwise: the focus effect runs as a plain
// effect while `mockFocused`, and its cleanup is the blur.
let mockFocused = true;
jest.mock('expo-router', () => {
  const { useEffect: useMockEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router'),
    useFocusEffect: (effect: () => void | (() => void)) =>
      useMockEffect(() => (mockFocused ? effect() : undefined), [effect, mockFocused]),
  };
});
// The query builders run against a database that answers every chain with itself;
// the open logs are what the test sets.
jest.mock('@/db/client', () => {
  const chain: object = new Proxy(() => chain, {
    get: (_target, key) => (key === 'then' ? undefined : chain),
    apply: () => chain,
  });
  return { db: chain, sqlite: {} };
});
let mockOpenSessions: object[] = [];
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: () => ({ data: mockOpenSessions, updatedAt: 1 }),
}));
let mockAuth = { user: { id: 'u1' }, hasServerAccount: false, isPremium: false };
jest.mock('@/features/auth/auth-context', () => ({ useAuth: () => mockAuth }));
const mockOpen = jest.fn<(url: string) => void>();
jest.mock('@/lib/open-external', () => ({ openExternal: (url: string) => mockOpen(url) }));
// The overlay's frame never comes under Jest: the work runs on the press, and
// the kind it was started with says it went behind the overlay.
const mockStart = jest.fn<(kind: string) => void>();
jest.mock('@/lib/useBlockingTask', () => ({
  useBlockingTask: () => ({
    busy: null,
    start: (kind: string, work: () => unknown) => {
      mockStart(kind);
      return work();
    },
    onShow: () => {},
  }),
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => mockToast,
}));

// Kept for the whole file: React Native's jest setup already makes this a mock, and
// restoring a spy on a mock would strip the subscription it returns.
const appListener = jest.spyOn(AppState, 'addEventListener');
const moveApp = async (state: AppStateStatus) => {
  const calls = appListener.mock.calls.filter(([type]) => type === 'change');
  const listener = calls[calls.length - 1]?.[1] as ((s: AppStateStatus) => void) | undefined;
  await act(async () => listener?.(state));
};

const downloaded = (updateId: string): MockUpdates => ({
  isUpdatePending: true,
  downloadedUpdate: { updateId, createdAt: new Date('2026-12-02T10:00:00Z') },
});

const renderPrompt = (props: { apkVersion?: string | null } = {}, before?: React.ReactNode) =>
  renderWithProviders(
    <DialogProvider>
      {before}
      <UpdatePrompt userId="u1" apkVersion={props.apkVersion ?? null} />
    </DialogProvider>,
  );

/** A dialog the lifter opened first (a confirm on Home), as `useDialog` callers do. */
const OpenDialog = () => {
  const dialog = useDialog();
  useEffect(() => {
    dialog.show({ title: 'Delete this day?', actions: [{ label: 'Keep', style: 'cancel' }] });
  }, [dialog]);
  return null;
};

const updateReady = () => screen.queryByRole('header', { name: 'Update ready' });

describe('UpdatePrompt — a downloaded update', () => {
  beforeEach(() => {
    storage.clearAll();
    settings.setLocale('en');
    jest.clearAllMocks();
    mockUpdates = { isUpdatePending: false };
    mockOpenSessions = [];
    mockFocused = true;
    mockAuth = { user: { id: 'u1' }, hasServerAccount: false, isPremium: false };
    mockReload.mockResolvedValue();
  });

  // Every install, a local one included: the launch check downloads for everyone.
  it('offers a restart as a dialog, for a local user too', async () => {
    mockUpdates = downloaded('u-2');
    await renderPrompt();
    expect(updateReady()).toBeTruthy();
    expect(
      screen.getByText('The new version is downloaded. metri restarts once to apply it.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restart now' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Later' })).toBeTruthy();
  });

  it('offers nothing while nothing is downloaded', async () => {
    await renderPrompt();
    expect(updateReady()).toBeNull();
  });

  it('restarts into the update behind the blocking overlay', async () => {
    mockUpdates = downloaded('u-2');
    await renderPrompt();
    await fireEvent.press(screen.getByRole('button', { name: 'Restart now' }));
    expect(mockStart).toHaveBeenCalledWith('restart');
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(updateReady()).toBeNull();
  });

  it('says so when the restart could not start', async () => {
    mockUpdates = downloaded('u-2');
    mockReload.mockRejectedValue(new Error('no runtime'));
    await renderPrompt();
    await fireEvent.press(screen.getByRole('button', { name: 'Restart now' }));
    await waitFor(() =>
      expect(mockToast.error).toHaveBeenCalledWith(
        "metri couldn't restart. The update applies the next time you open it.",
      ),
    );
  });

  it('closes on Later without restarting', async () => {
    mockUpdates = downloaded('u-2');
    await renderPrompt();
    await fireEvent.press(screen.getByRole('button', { name: 'Later' }));
    expect(updateReady()).toBeNull();
    expect(mockReload).not.toHaveBeenCalled();
  });

  // Owner: a tap beside it, or back, made the popup vanish unread.
  it('closes only on its own buttons, and an unanswered one is offered again', async () => {
    mockUpdates = downloaded('u-2');
    const first = await renderPrompt();
    // Nothing but the two answers takes a press, and back is swallowed.
    expect(screen.getAllByRole('button')).toHaveLength(2);
    const modal = screen.container.queryAll((n) => n.props.onRequestClose != null)[0];
    await act(async () => (modal.props.onRequestClose as () => void)());
    expect(updateReady()).toBeTruthy();
    expect(settings.getUpdatePrompted()).toBeNull();

    // The app closed under it: not an answer.
    await first.unmount();
    await renderPrompt();
    expect(updateReady()).toBeTruthy();
  });

  it('is shown once per update id', async () => {
    mockUpdates = downloaded('u-2');
    const first = await renderPrompt();
    await fireEvent.press(screen.getByRole('button', { name: 'Later' }));
    await first.unmount();

    await renderPrompt();
    expect(updateReady()).toBeNull();
    expect(settings.getUpdatePrompted()).toBe('u-2');
  });

  it('offers a newer download after an earlier one was answered', async () => {
    settings.setUpdatePrompted('u-2');
    mockUpdates = downloaded('u-3');
    await renderPrompt();
    expect(updateReady()).toBeTruthy();
  });

  // Every word wraps at any font size: nothing clips or scrolls (no marquee).
  it('is a titled dialog whose words follow the system font size', async () => {
    mockUpdates = downloaded('u-2');
    await renderPrompt();
    const title = screen.getByRole('header', { name: 'Update ready' });
    const body = screen.getByText(
      'The new version is downloaded. metri restarts once to apply it.',
    );
    for (const text of [title, body]) {
      expect(text.props.numberOfLines).toBeUndefined();
      expect(text.props.maxFontSizeMultiplier).toBeUndefined();
      expect(text.props.ellipsizeMode).toBeUndefined();
    }
  });
});

describe('UpdatePrompt — never an interruption', () => {
  beforeEach(() => {
    storage.clearAll();
    settings.setLocale('en');
    jest.clearAllMocks();
    mockUpdates = downloaded('u-2');
    mockOpenSessions = [];
    mockFocused = true;
    mockAuth = { user: { id: 'u1' }, hasServerAccount: false, isPremium: false };
  });

  it('waits while a workout is open, then offers it once the session closes', async () => {
    mockOpenSessions = [{ id: 'log-1', status: 'in_progress' }];
    const view = await renderPrompt();
    expect(updateReady()).toBeNull();
    expect(settings.getUpdatePrompted()).toBeNull();

    mockOpenSessions = [];
    await view.rerender(
      <DialogProvider>
        <UpdatePrompt userId="u1" apkVersion={null} />
      </DialogProvider>,
    );
    expect(updateReady()).toBeTruthy();
  });

  it('waits while Home is not in front, then offers it on the next Home focus', async () => {
    mockFocused = false;
    const view = await renderPrompt();
    expect(updateReady()).toBeNull();

    mockFocused = true;
    await view.rerender(
      <DialogProvider>
        <UpdatePrompt userId="u1" apkVersion={null} />
      </DialogProvider>,
    );
    expect(updateReady()).toBeTruthy();
  });

  it('waits in the background, then offers it on the next foreground', async () => {
    const sheet = holdSheetOpen();
    await renderPrompt();
    expect(updateReady()).toBeNull();
    sheet();

    await moveApp('background');
    expect(updateReady()).toBeNull();
    await moveApp('active');
    expect(updateReady()).toBeTruthy();
  });

  it('waits while a sheet is up', async () => {
    const sheet = holdSheetOpen();
    await renderPrompt();
    expect(updateReady()).toBeNull();
    sheet();
  });

  it('never replaces a dialog the lifter is answering', async () => {
    await renderPrompt({}, <OpenDialog />);
    expect(screen.getByRole('header', { name: 'Delete this day?' })).toBeTruthy();
    expect(updateReady()).toBeNull();
    expect(settings.getUpdatePrompted()).toBeNull();
  });

  it('waits while the Premium intro is up', async () => {
    mockAuth = { user: { id: 'u1' }, hasServerAccount: true, isPremium: false };
    await renderPrompt();
    expect(updateReady()).toBeNull();

    settings.setPremiumIntroSeen(true);
    await moveApp('background');
    await moveApp('active');
    expect(updateReady()).toBeTruthy();
  });

  it('waits while an announcement is up', async () => {
    ANNOUNCEMENTS.push({
      id: 'test-note',
      kind: 'info',
      titleKey: 'release.readyTitle',
      bodyKey: 'release.readyTitle',
    });
    try {
      await renderPrompt();
      expect(updateReady()).toBeNull();
    } finally {
      ANNOUNCEMENTS.pop();
    }
  });
});

describe('UpdatePrompt — a release that needs a new APK', () => {
  beforeEach(() => {
    storage.clearAll();
    settings.setLocale('en');
    jest.clearAllMocks();
    mockUpdates = { isUpdatePending: false };
    mockOpenSessions = [];
    mockFocused = true;
    mockAuth = { user: { id: 'u1' }, hasServerAccount: true, isPremium: true };
  });

  it('offers the download as a dialog that says the data stays', async () => {
    await renderPrompt({ apkVersion: '1.31.0' });
    expect(screen.getByRole('header', { name: 'metri 1.31.0 is ready' })).toBeTruthy();
    expect(
      screen.getByText('This version needs a new install. Download it, then open the file.'),
    ).toBeTruthy();
    expect(screen.getByText("Install it over this one. Don't uninstall first.")).toBeTruthy();
    expect(screen.getByText('Everything you logged stays on the phone')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Later' })).toBeTruthy();
  });

  it("opens the download page in the app's language", async () => {
    settings.setLocale('es');
    await renderPrompt({ apkVersion: '1.31.0' });
    expect(screen.getByRole('header', { name: 'metri 1.31.0 ya está lista' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Descargar' }));
    expect(mockOpen).toHaveBeenCalledWith(expect.stringMatching(/\/es\/descargar$/));
  });

  it('is shown once per version', async () => {
    const first = await renderPrompt({ apkVersion: '1.31.0' });
    await fireEvent.press(screen.getByRole('button', { name: 'Later' }));
    await first.unmount();

    await renderPrompt({ apkVersion: '1.31.0' });
    expect(screen.queryByRole('header', { name: 'metri 1.31.0 is ready' })).toBeNull();
    expect(mockOpen).not.toHaveBeenCalled();
  });

  it('comes after the restart when both are waiting', async () => {
    mockUpdates = downloaded('u-2');
    const first = await renderPrompt({ apkVersion: '1.31.0' });
    expect(updateReady()).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Later' }));
    await first.unmount();

    await renderPrompt({ apkVersion: '1.31.0' });
    expect(screen.getByRole('header', { name: 'metri 1.31.0 is ready' })).toBeTruthy();
  });
});

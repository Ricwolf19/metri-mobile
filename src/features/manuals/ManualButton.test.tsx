import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { ManualButton } from './ManualButton';
import type { Manual } from './types';

// Jest hoists `jest.mock` above the imports: only `mock`-prefixed names may be
// captured by a factory, and only read lazily.
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useRouter: () => ({ push: mockPush }),
}));
// The sheet's surface (a Modal driven by gestures) is not under test, only what it holds.
jest.mock('@/components/ui/Sheet', () => ({
  PICKER_STOPS: [],
  Sheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));

const WEEK_SETS: Manual = {
  title: 'metrics.weekSets',
  what: 'manual.metrics.weekSets.what',
  read: [
    'manual.metrics.weekSets.read1',
    { term: 'manual.metrics.weekSets.read2Term', text: 'manual.metrics.weekSets.read2' },
  ],
  act: 'manual.metrics.weekSets.act',
  docId: 'volume-frequency',
};

describe('ManualButton', () => {
  beforeEach(() => {
    settings.setLocale('en');
    jest.clearAllMocks();
  });

  it('names the section it explains, and opens its manual on a tap', async () => {
    await renderWithProviders(<ManualButton manual={WEEK_SETS} />);
    expect(screen.queryByText('What it shows')).toBeNull();
    await fireEvent.press(screen.getByLabelText('How to read this: Sets per muscle this week'));

    expect(screen.getByText('Sets per muscle this week')).toBeTruthy();
    expect(screen.getByText('What it shows')).toBeTruthy();
    expect(screen.getByText('How to read it')).toBeTruthy();
    // A term and its meaning: the term is the bullet's title, never run in with a colon.
    expect(screen.getByText('Under 10')).toBeTruthy();
    expect(screen.getByText('Maintenance, or a deload.')).toBeTruthy();
    expect(screen.getByText('What to do with it')).toBeTruthy();
    // No `how` given: that part is left out rather than drawn empty.
    expect(screen.queryByText('How it is worked out')).toBeNull();
  });

  // A Modal stays drawn over a pushed screen: the sheet closes before the guide opens.
  it('closes, then opens the guide behind it', async () => {
    await renderWithProviders(<ManualButton manual={WEEK_SETS} />);
    await fireEvent.press(screen.getByLabelText('How to read this: Sets per muscle this week'));
    await fireEvent.press(screen.getByText('Read the guide'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/docs/[id]',
      params: { id: 'volume-frequency' },
    });
    expect(screen.queryByText('What it shows')).toBeNull();
  });

  // A section named by its English slug opens the same section in the reader's language.
  it("opens the guide at its section, in the reader's language", async () => {
    settings.setLocale('es');
    const manual: Manual = { ...WEEK_SETS, docId: 'how-the-session#logging-a-set' };
    await renderWithProviders(<ManualButton manual={manual} />);
    await fireEvent.press(screen.getByLabelText('Cómo leer esto: Series por músculo esta semana'));
    await fireEvent.press(screen.getByText('Leer la guía'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/docs/[id]',
      params: { id: 'how-the-session', section: 'registrar-una-serie' },
    });
  });

  it('reads in Spanish too', async () => {
    settings.setLocale('es');
    await renderWithProviders(<ManualButton manual={WEEK_SETS} />);
    await fireEvent.press(screen.getByLabelText('Cómo leer esto: Series por músculo esta semana'));
    expect(screen.getByText('Qué muestra')).toBeTruthy();
    expect(screen.getByText('Leer la guía')).toBeTruthy();
  });
});

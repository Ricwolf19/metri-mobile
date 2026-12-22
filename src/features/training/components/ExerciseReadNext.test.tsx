import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { CALC_CONTENT } from '@/features/calculators/content';
import { getDocById } from '@/features/docs';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { ExerciseReadNext } from './ExerciseReadNext';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useRouter: () => ({ push: mockPush }),
}));

const SQUAT = {
  id: 'barbell-back-squat',
  category: 'legs' as const,
  primaryMuscles: ['quads', 'glutes'],
  secondaryMuscles: ['hamstrings', 'abs', 'adductors', 'lower_back'],
  equipment: 'barbell' as const,
};

describe('ExerciseReadNext', () => {
  beforeEach(() => {
    settings.setLocale('es');
    mockPush.mockClear();
  });

  it('lists similar exercises and opens one on its own page', async () => {
    await renderWithProviders(<ExerciseReadNext exercise={SQUAT} />);
    expect(screen.getByText('Ejercicios similares')).toBeTruthy();
    const rows = screen.getAllByRole('button');
    // Four similar exercises, two guides, the 1RM and the plates.
    expect(rows).toHaveLength(8);
    await fireEvent.press(rows[0]);
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/exercise/[id]',
      params: { id: expect.any(String) },
    });
  });

  it("sends a barbell lift on to the guides and calculators, in the lifter's language", async () => {
    await renderWithProviders(<ExerciseReadNext exercise={SQUAT} />);
    expect(screen.getByText('Para seguir')).toBeTruthy();
    expect(screen.getByText(getDocById('es', 'lifting-technique')?.title ?? '-')).toBeTruthy();
    expect(screen.getByText(CALC_CONTENT.plates.es.h1)).toBeTruthy();
    await fireEvent.press(screen.getByText(CALC_CONTENT.onerm.es.h1));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/calculators/[id]',
      params: { id: 'onerm' },
    });
  });
});

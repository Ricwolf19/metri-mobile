import { describe, expect, it } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { weekObjective } from '../week-objective';
import { WeekObjectiveLine } from './WeekObjectiveLine';

const now = [{ sets: 4, reps: 6, rirMin: 2, rirMax: 3 }];
const last = { groups: [{ sets: 4, reps: 6, rirMin: 3, rirMax: 4 }], otherPhase: null };

describe('WeekObjectiveLine', () => {
  it('reads what the plan changed, in either language', async () => {
    const objective = weekObjective({ now, last })!;
    settings.setLocale('en');
    const view = await renderWithProviders(<WeekObjectiveLine objective={objective} />);
    expect(screen.getByText('This week RIR 2-3 (last week RIR 3-4)')).toBeTruthy();
    await view.unmount();
    settings.setLocale('es');
    await renderWithProviders(<WeekObjectiveLine objective={objective} />);
    expect(screen.getByText('Esta semana RIR 2-3 (la semana pasada RIR 3-4)')).toBeTruthy();
  });
});

import { beforeEach, describe, expect, it } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import type { EffortAnomaly } from '../effort-anomalies';
import { EffortCheckList } from './EffortCheckList';

const DAY = 86_400_000;

const finding = (over: Partial<EffortAnomaly> = {}): EffortAnomaly => ({
  exerciseId: 'bench',
  kind: 'underestimated',
  severity: 'medium',
  sessions: [
    { logId: 'a', at: 0, top: { weightKg: 100, reps: 8, rir: 2 } },
    { logId: 'b', at: 7 * DAY, top: { weightKg: 102.5, reps: 8, rir: 2 } },
    { logId: 'c', at: 14 * DAY, top: { weightKg: 105, reps: 8, rir: 2 } },
  ],
  ...over,
});

describe('EffortCheckList', () => {
  beforeEach(() => {
    settings.setLocale('en');
    settings.setNumberFormat('system');
  });

  it('says what was seen, on which exercise, and what to do', async () => {
    await renderWithProviders(
      <EffortCheckList anomalies={[finding()]} nameOf={() => 'Bench press'} unit="kg" mode="rir" />,
    );
    expect(screen.getByText('Your reserve may be called low')).toBeTruthy();
    expect(screen.getByText('Bench press · Seen often')).toBeTruthy();
    expect(
      screen.getByText(/^From 100 kg × 8 @ RIR 2 to 105 kg × 8 @ RIR 2, over 3 sessions/),
    ).toBeTruthy();
    expect(screen.getByText('What to do')).toBeTruthy();
    expect(screen.getByText(/^You may be able to add weight faster/)).toBeTruthy();
  });

  it("writes the effort in the session's own words, and in Spanish", async () => {
    settings.setLocale('es');
    settings.setNumberFormat('point-comma');
    await renderWithProviders(
      <EffortCheckList
        anomalies={[finding({ kind: 'tooLight', severity: 'low' })]}
        nameOf={() => 'Press de banca'}
        unit="kg"
        mode="simple"
      />,
    );
    expect(screen.getByText('Las series podrían ser muy ligeras')).toBeTruthy();
    expect(screen.getByText('Press de banca · Se ha visto algunas veces')).toBeTruthy();
    // Simple mode reads a reserve of 2 as its band.
    expect(screen.getByText(/de 100 kg × 8 @ Dura a 105 kg × 8 @ Dura/)).toBeTruthy();
  });
});

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import type { Program } from '@/db/schema';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { ProgramCard } from './ProgramCard';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useRouter: () => ({ push: mockPush }),
}));

const program = (id: string, name: string): Program => ({
  id,
  name,
  description: null,
  durationWeeks: 12,
  difficulty: null,
  goal: null,
  isCustom: false,
  userId: null,
  userProgramId: null,
  createdAt: new Date(2026, 0, 1),
  updatedAt: new Date(2026, 0, 1),
});

describe('ProgramCard', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockPush.mockClear();
  });
  afterEach(async () => {
    await cleanup();
  });

  // The Train tab lists every preset as a card: a list of identical "Read more" links told a
  // screen reader nothing about where each one goes.
  it("names the program in each card's Read more", async () => {
    await renderWithProviders(
      <>
        <ProgramCard program={program('metri-foundations', 'Metri Foundations')} />
        <ProgramCard program={program('metri-home-3', 'Metri Home 3')} />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Read more about Metri Foundations' })).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Read more about Metri Home · 3 days' }),
    );
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/training/program/[id]',
      params: { id: 'metri-home-3' },
    });
  });

  // Owner, 2026-12-28: one card for the three versions, with nothing chosen for the lifter.
  it('offers a plan’s focus on its one card and opens the version picked', async () => {
    await renderWithProviders(
      <ProgramCard program={program('metri-foundations', 'Metri Foundations')} />,
    );
    const options = screen.getAllByRole('radio');
    expect(options.map((o) => o.props.accessibilityLabel)).toEqual([
      'Balanced',
      'Lower body',
      'Upper body',
    ]);
    for (const option of options) expect(option).not.toBeChecked();
    await fireEvent.press(screen.getByRole('button', { name: 'Start Metri Foundations' }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/training/start/[id]',
      params: { id: 'metri-foundations' },
    });

    await fireEvent.press(screen.getByRole('radio', { name: 'Lower body' }));
    expect(screen.getByText('Metri Foundations: Lower body')).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Read more about Metri Foundations: Lower body' }),
    );
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/training/program/[id]',
      params: { id: 'metri-foundations-lower', focus: 'lower' },
    });

    // Balanced has the plan's own id: the pick travels, or the start would ask again.
    await fireEvent.press(screen.getByRole('radio', { name: 'Balanced' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start Metri Foundations' }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/training/start/[id]',
      params: { id: 'metri-foundations', focus: 'balanced' },
    });
  });

  it('asks for no focus on a plan that comes in one version', async () => {
    await renderWithProviders(
      <ProgramCard program={program('metri-progression', 'Metri Progression')} />,
    );
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('speaks Spanish', async () => {
    settings.setLocale('es');
    await renderWithProviders(
      <ProgramCard program={program('metri-progression', 'Metri Progression')} />,
    );
    expect(screen.getByRole('button', { name: /^Leer más sobre / })).toBeTruthy();
  });
});

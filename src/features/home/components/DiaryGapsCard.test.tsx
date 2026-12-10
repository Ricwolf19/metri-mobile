import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { DiaryGapsCard } from './DiaryGapsCard';

const TODAY = '2026-12-10';

// Owner's call, 2026-12-10: the recent days whose food or water still wants filling in.
describe('Days to fill in', () => {
  beforeEach(() => settings.setLocale('en'));

  it('lists each day with what it lacks in words, and opens that day', async () => {
    const onOpen = jest.fn();
    await renderWithProviders(
      <DiaryGapsCard
        today={TODAY}
        onOpen={onOpen}
        days={[
          { date: TODAY, food: 'open', water: null },
          { date: '2026-12-09', food: 'unknown', water: 'unlogged' },
        ]}
      />,
    );
    expect(screen.getByRole('header', { name: 'Days to fill in' })).toBeTruthy();
    expect(screen.getByText('Food not logged yet')).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Yesterday. Food marked unknown. Water not logged',
      }),
    );
    expect(onOpen).toHaveBeenCalledWith('2026-12-09');
  });

  it('draws nothing while every day is filled in', async () => {
    await renderWithProviders(<DiaryGapsCard today={TODAY} onOpen={() => {}} days={[]} />);
    expect(screen.queryByText('Days to fill in')).toBeNull();
  });
});

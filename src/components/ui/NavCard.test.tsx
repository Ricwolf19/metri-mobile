import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { cleanup, fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/test/render';

import { NavCard } from './NavCard';

describe('NavCard', () => {
  afterEach(async () => {
    await cleanup();
  });

  it('is one button that speaks the name and the line', async () => {
    const onPress = jest.fn();
    await renderWithProviders(
      <NavCard icon={null} title="Find your plan" line="Six questions." onPress={onPress} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Find your plan, Six questions.' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, it } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { renderWithProviders } from '@/test/render';

import { FitText } from './FitText';

const FORMS = ['Wednesday, November 26, 2026', 'Wed, Nov 26, 2026', 'Nov 26, 2026'];

const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 28 } } });

/** Each form's natural width, as its unseen copy lays out. */
const measure = async (widths: readonly number[]) => {
  for (const [at, form] of FORMS.entries()) {
    const copies = screen.getAllByText(form, { includeHiddenElements: true });
    await fireEvent(copies[copies.length - 1], 'layout', layout(widths[at]));
  }
};

const shown = () => screen.getByRole('header').props.children as string;

describe('FitText', () => {
  // 2026-12-10: a long day's title wrapped under its stepper and pushed the day down.
  it('keeps the longest form while it fits, shrunk, and steps down when it cannot', async () => {
    await renderWithProviders(
      <FitText
        forms={FORMS}
        className="text-xl"
        accessibilityRole="header"
        after={<Text>?</Text>}
      />,
    );
    expect(shown()).toBe(FORMS[0]);
    await measure([300, 180, 120]);
    await fireEvent(screen.getByText('?').parent!, 'layout', layout(30));

    // 400 − 30 − 8 leaves 362: the whole day fits.
    await fireEvent(screen.getByTestId('fit-text'), 'layout', layout(400));
    expect(shown()).toBe(FORMS[0]);
    // 270 leaves 232: 300 shrunk to 0.8 is 240, too wide; the short weekday fits.
    await fireEvent(screen.getByTestId('fit-text'), 'layout', layout(270));
    expect(shown()).toBe(FORMS[1]);
    // 150 leaves 112: only the day and month, shrunk, and never an ellipsis's guess.
    await fireEvent(screen.getByTestId('fit-text'), 'layout', layout(150));
    expect(shown()).toBe(FORMS[2]);
    // Room again (a rotation, a smaller font): back to the whole day.
    await fireEvent(screen.getByTestId('fit-text'), 'layout', layout(400));
    expect(shown()).toBe(FORMS[0]);
  });

  it('shows a lone form on one line with nothing to measure', async () => {
    await renderWithProviders(
      <FitText forms={['Today']} className="text-xl" accessibilityRole="header" />,
    );
    expect(shown()).toBe('Today');
    expect(screen.getAllByText('Today', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.getByRole('header').props.numberOfLines).toBe(1);
  });

  it('keeps the measuring copies from a screen reader', async () => {
    await renderWithProviders(
      <FitText forms={FORMS} className="text-xl" accessibilityRole="header" />,
    );
    expect(screen.queryByText(FORMS[1])).toBeNull();
    expect(screen.getAllByRole('header')).toHaveLength(1);
  });
});

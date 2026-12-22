import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { DocMarkdown } from './DocMarkdown';

type Labels = Record<string, Record<string, string>>;
type MarkdownMock = {
  EnrichedMarkdownText: (props: { accessibilityLabels?: object }) => unknown;
  resolveAccessibilityLabels: (labels: object | undefined) => Labels;
  DEFAULT_ACCESSIBILITY_LABELS: Labels;
};

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useRouter: () => ({ push: mockPush }),
}));
// The shipped mock (jest.setup.ts), recording what each block is told to speak.
const mockSpoken: (object | undefined)[] = [];
jest.mock('react-native-enriched-markdown', () => {
  const actual = jest.requireActual<MarkdownMock>('react-native-enriched-markdown/jest');
  return {
    ...actual,
    EnrichedMarkdownText: (props: { accessibilityLabels?: object }) => {
      mockSpoken.push(props.accessibilityLabels);
      return actual.EnrichedMarkdownText(props);
    },
  };
});
const markdown = jest.requireActual<MarkdownMock>('react-native-enriched-markdown/jest');

const BODY = [
  'Read [the guide](/docs/progressive-overload) first.',
  '',
  '| Food | kcal | Protein | Carbs | Fat |',
  '| --- | --- | --- | --- | --- |',
  '| [Oats](/food/oats) | 379 | 13 g | 68 g | 6.5 g |',
  '',
  'Values: USDA.',
].join('\n');

describe('DocMarkdown', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockPush.mockClear();
  });

  it('hands a prose link and a table link to the same handler', async () => {
    const onLinkPress = jest.fn(() => false);
    await renderWithProviders(<DocMarkdown onLinkPress={onLinkPress}>{BODY}</DocMarkdown>);

    await fireEvent.press(screen.getByText('the guide'));
    await fireEvent.press(screen.getByText('Oats'));

    expect(onLinkPress.mock.calls).toEqual([['/docs/progressive-overload'], ['/food/oats']]);
  });

  it('draws the table as cards, never as its source pipes', async () => {
    await renderWithProviders(<DocMarkdown>{BODY}</DocMarkdown>);

    expect(screen.getByText('379')).toBeTruthy();
    expect(screen.getByText('Protein')).toBeTruthy();
    expect(screen.queryByText(/\|/)).toBeNull();
  });

  // A label left out is spoken in the library's English: a Spanish screen reader read
  // "Row 1: …" over a table the lift missed, and "Images" in the iOS rotor.
  it('speaks every label the docs can reach in the app language', async () => {
    settings.setLocale('es');
    mockSpoken.length = 0;
    await renderWithProviders(<DocMarkdown>{BODY}</DocMarkdown>);

    const spoken = markdown.resolveAccessibilityLabels(mockSpoken[0]);
    const english = ['list', 'blockquote', 'table', 'rotor'].flatMap((group) =>
      Object.entries(markdown.DEFAULT_ACCESSIBILITY_LABELS[group])
        .filter(([key, words]) => spoken[group][key] === words)
        .map(([key]) => `${group}.${key}`),
    );
    expect(english).toEqual([]);
  });

  it('routes a link through openContentLink when the screen passes no handler', async () => {
    await renderWithProviders(<DocMarkdown>{BODY}</DocMarkdown>);

    await fireEvent.press(screen.getByText('the guide'));
    await fireEvent.press(screen.getByText('Oats'));

    expect(mockPush.mock.calls).toEqual([
      [{ pathname: '/docs/[id]', params: { id: 'progressive-overload' } }],
      [{ pathname: '/food/[id]', params: { id: 'oats' } }],
    ]);
  });

  // A guide's live example (`demos/`): drawn in its frame, never as the fence's code.
  it('draws a metri-demo block as its demo, and nothing for an id it does not know', async () => {
    await renderWithProviders(
      <DocMarkdown>{'Load it.\n\n```metri-demo\nplates\n```\n\nThen lift.'}</DocMarkdown>,
    );
    expect(screen.getAllByTestId('doc-demo')).toHaveLength(1);
    expect(screen.queryByText(/metri-demo/)).toBeNull();

    await renderWithProviders(
      <DocMarkdown>{'Soon.\n\n```metri-demo\nnext-year\n```\n\nDone.'}</DocMarkdown>,
    );
    expect(screen.queryByTestId('doc-demo')).toBeNull();
    expect(screen.queryByText(/metri-demo|next-year/)).toBeNull();
    expect(screen.getByText(/Done\./)).toBeTruthy();
  });
});

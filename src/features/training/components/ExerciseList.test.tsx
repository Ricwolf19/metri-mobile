import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { ExerciseList } from './ExerciseList';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@/db/client', () => ({ db: {}, sqlite: {} }));
jest.mock('@/db/useLiveQuery', () => ({
  useLiveQuery: (query: string) => ({ data: query === 'exercises' ? mockExercises : [] }),
}));
jest.mock('@/features/training/exercises.repo', () => ({ exercisesQuery: () => 'exercises' }));
jest.mock('@/features/training/injuries/useInjuryLocks', () => ({
  useInjuryLocks: () => ({ lockOf: () => null }),
}));

const EX = (id: string, name: string, equipment = 'barbell') => ({
  id,
  name,
  category: 'chest',
  primaryMuscles: ['chest'],
  secondaryMuscles: [],
  equipment,
  isCustom: true,
});
let mockExercises: ReturnType<typeof EX>[] = [];

// The list's own props, and the reset to the top it is asked for.
const mockScrollToOffset = jest.fn();
const mockListProps = jest.fn<(props: Record<string, unknown>) => void>();
jest.mock('@shopify/flash-list', () => {
  const actual = jest.requireActual<typeof import('@shopify/flash-list')>('@shopify/flash-list');
  const { createElement, useImperativeHandle } =
    jest.requireActual<typeof import('react')>('react');
  const FlashList = ({ ref, ...props }: { ref?: React.Ref<unknown> }) => {
    useImperativeHandle(ref, () => ({ scrollToOffset: mockScrollToOffset }));
    mockListProps(props);
    return createElement(actual.FlashList as React.ComponentType<object>, props);
  };
  return { ...actual, FlashList };
});

describe('ExerciseList', () => {
  beforeEach(() => {
    settings.setLocale('en');
    mockScrollToOffset.mockClear();
    mockListProps.mockClear();
    mockExercises = [
      EX('x-1', 'Bench press'),
      EX('x-2', 'Incline bench'),
      EX('x-3', 'Fly', 'dumbbell'),
    ];
  });

  const render = () => renderWithProviders(<ExerciseList userId="u-1" onPick={() => {}} />);

  // The food search's bug (owner's report, 2026-12-21) in the exercise picker: FlashList v2
  // anchors to the row that topped the viewport (`maintainVisibleContentPosition`, on by
  // default), and a narrower search keeps that row, so a new query opened mid-list.
  it('keeps the list from anchoring to the row it showed before', async () => {
    await render();
    await fireEvent.changeText(screen.getByLabelText('Search exercises'), 'bench');
    expect(mockListProps.mock.lastCall?.[0].maintainVisibleContentPosition).toEqual({
      disabled: true,
    });
  });

  it('starts a new search at the top of its list', async () => {
    await render();
    const before = mockScrollToOffset.mock.calls.length;
    await fireEvent.changeText(screen.getByLabelText('Search exercises'), 'bench');
    expect(mockScrollToOffset.mock.calls.length).toBeGreaterThan(before);
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({ offset: 0, animated: false });
    expect(screen.queryByText('Fly')).toBeNull();
  });

  // A home lifter sees only what their kit can do, and a new kit is a new list from its top.
  it('narrows the list to the kit picked, from the top', async () => {
    await render();
    const before = mockScrollToOffset.mock.calls.length;
    await fireEvent.press(screen.getByText('Dumbbell'));
    expect(screen.getByText('Fly')).toBeTruthy();
    expect(screen.queryByText('Bench press')).toBeNull();
    expect(mockScrollToOffset.mock.calls.length).toBeGreaterThan(before);
    expect(mockScrollToOffset).toHaveBeenLastCalledWith({ offset: 0, animated: false });
    await fireEvent.press(screen.getAllByText('All')[1]);
    expect(screen.getByText('Bench press')).toBeTruthy();
  });
});

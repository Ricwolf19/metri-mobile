import { useRef, useState } from 'react';
import { View } from 'react-native';

import { Button, EmptyState } from '@/components/ui';

import type { FoodUnits } from '../amounts';
import { draftFromLine, withAmount, withUnit, type LineDraft } from '../food-lines';
import { FoodLinesCard } from './FoodLinesCard';
import { FoodSearchSheet } from './FoodSearchSheet';

type Props = {
  userId: string;
  lines: readonly LineDraft[];
  /** The lines after a change: an amount, a unit, one dropped, one added. */
  onChange: (next: LineDraft[]) => void;
  /** What each line's food is counted in (`useFoodUnits`). */
  unitsOf: (foodId: string | null) => FoodUnits | null;
  /** Said in place of the list while it is empty. */
  empty: string;
  /** The button that adds one, and its sheet's title. */
  addLabel: string;
  /** Most lines it holds: the button leaves at the limit. */
  limit: number;
  /** Under the amount in the sheet: what it means here (raw, for a recipe). */
  gramsHint?: string;
  /** A food not to offer: a recipe's own food, which cannot be its own ingredient. */
  exclude?: string | null;
};

/**
 * The foods a form edits, whole: the list, the button that adds one and its search. ONE editor
 * for a recipe, a saved meal and a recipe eaten differently, so an amount, a unit and a new food
 * behave the same in all three. It holds no draft: the lines are the form's.
 */
export const FoodLinesEditor = ({
  userId,
  lines,
  onChange,
  unitsOf,
  empty,
  addLabel,
  limit,
  gramsHint,
  exclude,
}: Props) => {
  const [picking, setPicking] = useState(false);
  // Keys for the lines added here, apart from the stored ones' (`i0`, `i1`…).
  const added = useRef(0);
  const change = (index: number, next: (line: LineDraft) => LineDraft) =>
    onChange(lines.map((line, i) => (i === index ? next(line) : line)));

  return (
    <>
      {lines.length ? (
        <FoodLinesCard
          lines={lines}
          unitsOf={unitsOf}
          onAmount={(i, text) => change(i, (line) => withAmount(line, text))}
          onUnit={(i, unitG) => change(i, (line) => withUnit(line, unitG))}
          onRemove={(i) => onChange(lines.filter((_, j) => j !== i))}
        />
      ) : (
        <EmptyState hint={empty} />
      )}
      {lines.length < limit ? (
        <View className="mt-3">
          <Button label={addLabel} variant="secondary" onPress={() => setPicking(true)} />
        </View>
      ) : null}
      <FoodSearchSheet
        visible={picking}
        onClose={() => setPicking(false)}
        userId={userId}
        title={addLabel}
        gramsHint={gramsHint}
        exclude={exclude}
        onAdd={(line) => {
          added.current += 1;
          onChange([...lines, draftFromLine(line, `a${added.current}`, unitsOf(line.foodId))]);
        }}
      />
    </>
  );
};

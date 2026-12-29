import { Text } from 'react-native';

import { useT } from '@/i18n';

import { objectiveText, type WeekObjective } from '../week-objective';

/**
 * The week objective under "Last training": what the plan asks this week
 * against last week, in one neutral line — "This week RIR 2-3 (last week RIR
 * 3-4)". Body copy, so it wraps; no glyph, no colour, no arrow: it compares
 * the plan, never the lifter.
 */
export const WeekObjectiveLine = ({ objective }: { objective: WeekObjective }) => {
  const t = useT();
  return <Text className="mt-2 text-xs leading-4 text-ink-300">{objectiveText(objective, t)}</Text>;
};

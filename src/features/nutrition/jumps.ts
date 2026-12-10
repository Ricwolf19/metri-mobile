import type { JumpItem } from '@/components/ui/section-jump';

/**
 * The Nutrition tab's jump row, in page order: the day, what sets its
 * targets, the week's reports, and the diary in and out last (its one row,
 * owner's call 2026-12-03). Each id is the `anchor` of its section's heading
 * (the data row carries its own). The blocks headed inside a section are its
 * subsections, listed under it in the sheet of every section (owner's call,
 * 2026-12-10): the day's water, its totals and its meals; the phase's week and
 * the energy it starts from; each of the week's reports. Each is the `anchor`
 * of a `JumpAnchor` around its block, and every one is on the page whenever its
 * section is.
 */
export const NUTRITION_JUMPS: readonly JumpItem[] = [
  {
    id: 'today',
    label: 'diary.today',
    subsections: [
      { id: 'water', label: 'water.title' },
      { id: 'dayTotals', label: 'jump.dayTotals' },
      { id: 'meals', label: 'jump.meals' },
    ],
  },
  {
    id: 'phase',
    label: 'nutrition.phaseSection',
    subsections: [
      { id: 'phaseWeek', label: 'goal.thisWeek' },
      { id: 'energy', label: 'energy.title' },
    ],
  },
  {
    id: 'reports',
    label: 'reports.title',
    subsections: [
      { id: 'reportCalories', label: 'reports.calories' },
      { id: 'reportMeals', label: 'reports.byMeal' },
      { id: 'reportMacros', label: 'reports.macros' },
      { id: 'reportNutrients', label: 'reports.nutrients' },
    ],
  },
  { id: 'foodData', label: 'jump.foodData' },
];

/** With no phase running the start card leads the tab and the phase's section is not drawn. */
export const NUTRITION_JUMPS_NO_PHASE: readonly JumpItem[] = NUTRITION_JUMPS.filter(
  (j) => j.id !== 'phase',
);

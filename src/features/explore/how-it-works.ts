import type { TranslationKey } from '@/i18n';

/**
 * "How metri works" (docs/guides.md "Links into a guide"): the twelve getting-started
 * guides that walk through each module, grouped as the app is — Training,
 * Nutrition, Body & metrics, Your data. `HowItWorksCard` draws them on Guides &
 * tools; `topics.test.ts` holds the list to the guides in both languages.
 */
export const HOW_IT_WORKS: readonly { label: TranslationKey; ids: readonly string[] }[] = [
  {
    label: 'explore.howTraining',
    ids: [
      'how-training-programs',
      'how-the-session',
      'how-sets-load-effort',
      'how-progression',
      'how-free-session',
      'how-swaps-warmups',
    ],
  },
  {
    label: 'explore.howNutrition',
    ids: ['how-food-diary', 'how-logging-food', 'how-recipes-meals-water'],
  },
  { label: 'explore.howBody', ids: ['how-body-photos', 'how-metrics-reports'] },
  { label: 'explore.howData', ids: ['how-your-data'] },
];

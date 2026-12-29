import { SYNC_PAUSED } from '@/features/sync/paused';

import type { DocSection, GlossaryTerm } from '../../types';

/**
 * The sync line's row follows the kill switch (`features/sync/paused.ts`), as the
 * legal page's does: while sync is paused for maintenance no guide says it
 * runs, nor reads the line's colours, which cannot show meanwhile.
 */
const SYNC = SYNC_PAUSED
  ? {
      lineRow:
        'Cloud sync, with Premium. Sync is paused for maintenance, so for now no line shows and Account & sync in the menu says it is paused.',
      lineColours:
        'Nothing is wrong while it is paused: everything you log stays on this phone, and you can export it anytime.',
    }
  : {
      lineRow:
        'Cloud sync, with Premium: it shows only when it is worth a look. Account & sync in the menu always says where it stands.',
      lineColours:
        'A **blue** line sweeping over the tabs means syncing right now; a still **red** one means the last sync failed. No line means everything is backed up, or you are offline with your changes waiting. Tap Account & sync in the menu, then Sync, for the details and recent activity.',
    };

/**
 * What only the app carries, written here and never generated: the guide to its
 * own icons and signals, in metrifitness.com's "getting-started" after the web's
 * guides. Everything else, the app's manual included (`metri-app`, `app-guide`,
 * `body-and-nutrition`, `app-faq`, `records-and-suggestions`,
 * `training-at-home`), is generated from metrifitness.com by `scripts/sync-docs.ts`,
 * which refuses a web guide under an id written here. `es/app-only.ts` keeps the
 * same ids in the same order. The voice is metri's own: no coach, course or brand
 * names. @see docs/guides.md "The knowledge base"
 */
export const appOnly: DocSection[] = [
  {
    id: 'app-conventions',
    category: 'getting-started',
    order: 101,
    title: 'What the icons and links mean',
    description: 'The buttons, bars, colours and motion the app uses, so no tap surprises you.',
    tags: ['app', 'icons', 'ui', 'conventions', 'colors'],
    body: `The app uses a small set of visual signals and sticks to them everywhere. Once you
know them, you never have to guess what a tap will do.

## Buttons and links

| Signal | Meaning |
| --- | --- |
| **Lime button** | The one primary action on this screen. There is never more than one. |
| **Lime underlined text** | A link: "Read the guide", a source, a page. Opens it. |
| **Red press-and-hold button** | Irreversible. Hold until the fill completes; release early to cancel. |
| **Outlined or gray button** | A secondary action: cancel, skip, edit. |
| **+ Read more** | Long text is clamped. Lime, with a plus and no underline: tap to expand it in place (− Read less folds it back). |

## The top bar

| Icon | Meaning |
| --- | --- |
| **Bell** | Your inbox: notes worked out on your phone from what you log (a training gap, a muscle past 20 sets this week, calories off target, getting-started steps) and What's new in the app. A number on it counts what you have not read. |
| **Book** | On a tab: Guides & tools (the quick answers, Send feedback, every guide and calculator). On any other screen: the guide for that screen. |
| **Gear** | The menu: Settings; Account & sync (where sync stands, your Plan, the Beta program with what is new in the beta build, and creating a free account if you have none); Notifications; and Terms & Privacy. |
| **Line over the tabs** | ${SYNC.lineRow} |
| **Pull down at the top of a tab** | Search: quick actions, screens, exercises, guides and calculators. Let go once it says "Release to search". With a screen reader, Search is an action on the gear. |

${SYNC.lineColours}

## Calendar and week strip

| Colour | Meaning |
| --- | --- |
| **Lime** | You trained that day. |
| **Red** | A planned training day you did not log. |
| **Gray** | Rest day, planned or marked by you. |
| **Empty** | Nothing recorded. Unplanned days never count against you. |

Tap any day to open its detail sheet.

## Layout signals

| Element | Meaning |
| --- | --- |
| **Large bold title, a line of hint under it** | A section header. Groups the cards below it. |
| **Chips** | Filters or tags: weekdays, muscle groups, equipment. Tap to toggle. |
| **Drag handle on a bottom sheet** | Drag down to close; tap to expand. |
| **Drag handle on a list row** | Long-press the row, then drag to reorder. |
| **Fade at the edge of a list or strip** | There is more; scroll to see it. |
| **Toast at the top** | News the screen cannot show: an error, or something done out of sight. It leaves on its own, or swipe it up. |

## Motion

Nothing bounces. Dialogs fade, sheets rise briefly, press feedback is instant. If something
animates for longer than a blink, it is telling you to wait (for example, while a workout
is being saved).

Related: [Using the app: modules and tips](/docs/app-guide), [FAQ](/docs/app-faq).`,
  },
];

/**
 * Terms the app's guides and screens use that metrifitness.com's glossary does not
 * define (a term both define takes the web's words). `glossaryDoc` sorts them
 * in among the web's.
 */
export const appGlossaryTerms: GlossaryTerm[] = [
  {
    term: 'Bulk',
    meaning: 'Phase in a caloric surplus to gain weight, ideally 0.5–1% of bodyweight per month',
  },
  {
    term: 'Concentric',
    meaning: 'The lifting phase, where the muscle shortens; move it fast',
  },
  {
    term: 'Cut',
    meaning: 'Phase in a caloric deficit to lose fat, typically 300–500 g per week',
  },
  {
    term: 'Deload',
    meaning: 'A planned lighter week to shed fatigue and reveal progress',
  },
  {
    term: 'Density',
    meaning: 'Work done per unit of time; shorter rests raise it',
  },
  {
    term: 'Descending sets',
    meaning: 'Same weight on every set, reps fall with fatigue (e.g. 8-6-4)',
  },
  {
    term: 'Diet break',
    meaning: '1–2 weeks at maintenance inside a long cut; an adherence tool, not a metabolic reset',
  },
  {
    term: 'Dirty bulk',
    meaning: 'Surplus from processed food: more fat, worse insulin sensitivity, not more muscle',
  },
  {
    term: 'Eccentric',
    meaning: 'The lowering phase (~3 s)',
  },
  {
    term: 'High-biological-value protein',
    meaning:
      'Protein with a complete amino-acid profile the body uses easily: eggs, dairy, meat, fish',
  },
  {
    term: 'Mechanical tension',
    meaning: 'The main driver of muscle growth',
  },
  {
    term: 'NEAT',
    meaning: 'Non-exercise activity: steps, stairs, chores. First lever when a cut stalls',
  },
  {
    term: 'Per hand',
    meaning:
      'The weight of **one** dumbbell (the sheet\'s "weight per dumbbell"): what you log on a dumbbell exercise. With one in each hand, the weight moved (weight × reps) counts it twice',
  },
  {
    term: 'Ramp-up sets',
    meaning: "Light warm-up sets that don't count (~RIR 10), climbing toward the working weight",
  },
  {
    term: 'Recomposition',
    meaning: 'Losing fat and gaining muscle at the same bodyweight, usually at maintenance',
  },
  {
    term: 'Rep test',
    meaning:
      'A top set of every clean rep at a weight you can repeat; next block, more reps at that weight is progress. The week-4 test of the Metri Home programs',
  },
  {
    term: 'RIR ramp',
    meaning: 'Reducing RIR week by week across a block until the last week reaches failure',
  },
  {
    term: 'Straight sets',
    meaning: 'Same reps on every set (e.g. 3×8); trim the weight ~5% per set to keep them',
  },
  {
    term: 'Technical failure',
    meaning: 'The point where the next rep would break form; the stop signal for working sets',
  },
];

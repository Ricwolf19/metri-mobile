import type { EffortMode } from '@/db/schema';
import type { Units } from '@/lib/storage';
import type { TFunction } from '@/i18n';
import type { TranslationKey } from '@/i18n/en';
import type { NumberStyle } from '@/lib/number-format';

import type {
  AnomalySet,
  EffortAnomaly,
  EffortAnomalyKind,
  LiveEffortNote,
} from './effort-anomalies';
import { effortWords } from './labels';
import { setText } from './summary-copy';

/**
 * The words of an effort finding (`effort-anomalies.ts`), written at render so
 * the language, the unit, the number format and the effort mode follow the
 * app: what was seen (the first and last session's top set with its effort),
 * what it may mean, and one thing to try. Never a diagnosis, never red.
 */

export type AnomalyCopyContext = {
  t: TFunction;
  unit: Units;
  style: NumberStyle;
  mode: EffortMode;
};

const COPY: Record<
  EffortAnomalyKind,
  { title: TranslationKey; body: TranslationKey; action: TranslationKey }
> = {
  underestimated: {
    title: 'effortCheck.underTitle',
    body: 'effortCheck.underBody',
    action: 'effortCheck.underAction',
  },
  harder: {
    title: 'effortCheck.harderTitle',
    body: 'effortCheck.harderBody',
    action: 'effortCheck.harderAction',
  },
  tooLight: {
    title: 'effortCheck.lightTitle',
    body: 'effortCheck.lightBody',
    action: 'effortCheck.lightAction',
  },
  heavyFailure: {
    title: 'effortCheck.heavyTitle',
    body: 'effortCheck.heavyBody',
    action: 'effortCheck.heavyAction',
  },
  alwaysFailure: {
    title: 'effortCheck.failureTitle',
    body: 'effortCheck.failureBody',
    action: 'effortCheck.failureAction',
  },
};

/** "100 kg × 8 @ RIR 2" — the set and its effort as the session's rows read them. */
const setWithEffort = (set: AnomalySet, ctx: AnomalyCopyContext): string => {
  const effort = effortWords({ rir: set.rir, isFailure: set.rir === 0 }, ctx.t, ctx.mode);
  const text = setText(set, ctx.unit, ctx.style);
  return effort ? `${text} @ ${effort}` : text;
};

export type AnomalyText = { title: string; body: string; action: string };

export const anomalyCopy = (a: EffortAnomaly, ctx: AnomalyCopyContext): AnomalyText => {
  const keys = COPY[a.kind];
  const first = a.sessions[0];
  const last = a.sessions[a.sessions.length - 1];
  const days = Math.max(1, Math.round((last.at - first.at) / 86_400_000));
  return {
    title: ctx.t(keys.title),
    body: ctx.t(keys.body, {
      from: setWithEffort(first.top, ctx),
      to: setWithEffort(last.top, ctx),
      sessions: a.sessions.length,
      weeks: Math.max(1, Math.round(days / 7)),
    }),
    action: ctx.t(keys.action),
  };
};

/** The in-session line, one sentence and its suggestion, spoken as written. */
export const liveNoteCopy = (note: LiveEffortNote, ctx: AnomalyCopyContext): string =>
  note.kind === 'underestimated'
    ? ctx.t('effortCheck.liveUnder', {
        n: note.setNumber,
        from: setWithEffort(note.before, ctx),
        to: setWithEffort(note.now, ctx),
      })
    : ctx.t('effortCheck.liveHarder', { sets: note.sets });

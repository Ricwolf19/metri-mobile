import { useState } from 'react';

import type { Exercise } from '@/db/schema';
import { useI18n, useT } from '@/i18n';

import { SwapSheet, swapOptionFor, type SwapOption } from '../../components/SwapSheet';
import { exercisesQuery } from '../../exercises.repo';
import { sparingAlternatives, type LockIndex } from '../locks';

/** What a swap for a problem starts from: the exercise in the plan, and what its slots offer. */
export type SwapTarget = {
  /** Listed first and checked: the exercise in the plan now. */
  current: Exercise;
  /** Whose alternatives and muscles the options come from (the planned exercise before any swap). */
  basis: Exercise;
  alternativeIds: readonly string[];
};

type Props = {
  target: SwapTarget | null;
  userId: string;
  locks: LockIndex;
  onClose: () => void;
  onPick: (exerciseId: string) => void;
};

/**
 * The swap sheet for adapting a program around a problem: the session's own
 * `SwapSheet`, listing only what spares every active problem (owner's call,
 * 2026-12-10: never an alternative that loads the same region). The options are
 * read once per opening.
 */
export const InjurySwapSheet = ({ target, userId, locks, onClose, onPick }: Props) => {
  const t = useT();
  const { locale } = useI18n();
  const [shown, setShown] = useState<{
    key: SwapTarget;
    current: SwapOption;
    variants: SwapOption[];
    others: SwapOption[];
  } | null>(null);
  // Derived on the opening (a new target), never in an effect: the sheet keeps
  // the last options while its close plays.
  if (target && shown?.key !== target) {
    const { variants, others } = sparingAlternatives(
      target.basis,
      target.alternativeIds,
      exercisesQuery(userId).all(),
      locks,
      new Set([target.current.id]),
    );
    setShown({
      key: target,
      current: swapOptionFor(target.current, locale, t),
      variants: variants.map((e) => swapOptionFor(e, locale, t)),
      others: others.map((e) => swapOptionFor(e, locale, t)),
    });
  }
  if (!shown) return null;
  return (
    <SwapSheet
      visible={!!target}
      onClose={onClose}
      current={shown.current}
      variants={shown.variants}
      others={shown.others}
      onPick={onPick}
    />
  );
};

import { useState } from 'react';

import { useToast } from '@/components/ui';
import { useI18n } from '@/i18n';
import { captureError } from '@/lib/telemetry';

import { phoneFood } from './built-in';
import { fromCustom, type Food } from './foods';
import { saveOnlineFood } from './online-foods.repo';
import { isQuietFailure, pickedDetail } from './online/client';
import type { OnlineFood } from './online/types';

/**
 * An online result picked, handed to `onFood` as a food the phone can log offline from then on. One
 * it already knows (the library shares the app's ids) opens as it is; any other becomes one of the
 * lifter's own foods first, a USDA food's per 100 g read on the way. One pick at a time.
 */
export const usePickOnlineFood = (userId: string, onFood: (food: Food) => void) => {
  const { t, locale } = useI18n();
  const toast = useToast();
  /** The result being saved (`source:ref`). */
  const [saving, setSaving] = useState<string | null>(null);

  const pick = async (food: OnlineFood) => {
    if (saving) return;
    const known = food.phoneId ? phoneFood(food.phoneId, locale) : null;
    if (known) {
      onFood(known);
      return;
    }
    setSaving(`${food.source}:${food.ref}`);
    try {
      const per = await pickedDetail(food);
      if (!per) {
        toast.info(t('foodOnline.noWeight'));
        return;
      }
      onFood(fromCustom(saveOnlineFood(userId, food, per)));
      // News the list cannot show under what opens: it is the lifter's own now, offline too.
      toast.success(t('foodOnline.saved'));
    } catch (error) {
      // No signal, a refusal or a timeout is an answer, not a defect (root AGENTS.md).
      if (!isQuietFailure(error)) captureError(error);
      toast.error(t('foodOnline.saveFailed'));
    } finally {
      setSaving(null);
    }
  };
  return { pick: (food: OnlineFood) => void pick(food), saving };
};

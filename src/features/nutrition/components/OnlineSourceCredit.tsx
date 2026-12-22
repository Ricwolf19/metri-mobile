import { useLiveQuery } from '@/db/useLiveQuery';

import { foodSourceQuery } from '../online-foods.repo';
import { FatSecretCredit } from './FatSecretCredit';
import { OffCredit } from './OffCredit';
import { UsdaCredit } from './UsdaCredit';

/**
 * The credit an own food carries when the online food search saved it — its source's, as under
 * the search's results — read from its link (`food_sources`, local only). Nothing for a food the
 * lifter made. A food saved from FatSecret before 2026-12-21, when the search moved to USDA,
 * keeps FatSecret's credit: its row is stored text, never rewritten.
 */
export const OnlineSourceCredit = ({ userId, foodId }: { userId: string; foodId: string }) => {
  const { data } = useLiveQuery(foodSourceQuery(userId, foodId), [userId, foodId]);
  const source = data[0]?.source;
  if (source === 'off') return <OffCredit className="mt-6" />;
  if (source === 'usda') return <UsdaCredit className="mt-6" />;
  if (source === 'fatsecret') return <FatSecretCredit className="mt-6" />;
  return null;
};

import { useMMKVBoolean } from 'react-native-mmkv';

import type { LocaleCode } from '@/lib/storage';
import { SettingKeys, storage } from '@/lib/storage';

import { catalogFood } from './catalog';
import { fromCatalog, type Food } from './foods';
import { packagedFoodById } from './packaged';

/**
 * The foods metri ships (`catalog.ts`) and its meal ideas, in the diary's lists: OFF until the
 * lifter turns them on (owner: a clean base, the lifter's own foods, with the rest searched online
 * or imported). Off only means not LISTED. The data stays on the phone, because what it names
 * outlives the switch: logged entries, stars, a scanned barcode, a described meal and a file's
 * ingredients all still resolve through it (`phoneFood`).
 */
export const useBuiltInFoods = () => {
  const [on, setOn] = useMMKVBoolean(SettingKeys.builtInFoods, storage);
  return { on: on === true, set: (next: boolean) => setOn(next) };
};

/** A food this phone can read by its id, listed or not: a catalogue food or a bundled product. */
export const phoneFood = (id: string, locale: LocaleCode): Food | null => {
  const food = catalogFood(id);
  return food ? fromCatalog(food, locale) : packagedFoodById(id);
};

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useOpenKey } from '@/components/form';
import { Sheet } from '@/components/ui';
import type { Meal } from '@/db/schema';

import { FoodLogger } from './FoodLogger';

/** Full first (`openFull`); the chevron's lower stop leaves the diary in sight above it. */
const ADD_FOOD_STOPS = ['80%', '100%'];

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  date: string;
  /** The meal whose + opened it. */
  meal: Meal;
};

/**
 * A meal's + on the Nutrition tab: the food search over the diary, not a screen away (owner's
 * call, 2026-12-02, after FatSecret). A `fill` sheet that RISES AT THE FULL STOP, the whole
 * screen with every option in it (owner's call, 2026-12-10), its chevron taking it down to a
 * tall stop: it holds its height while the search narrows the list (a virtualized list has none
 * of its own), and the keyboard shrinks it. Leaving for another screen closes it first — a Modal
 * stays over whatever is pushed under it.
 */
export const AddFoodSheet = ({ visible, onClose, userId, date, meal }: Props) => {
  const router = useRouter();
  // A fresh search, tab and meal on every opening.
  const openKey = useOpenKey(visible);
  return (
    <Sheet visible={visible} onClose={onClose} snapPoints={ADD_FOOD_STOPS} fill openFull>
      <View className="px-5" style={{ flex: 1 }}>
        <FoodLogger
          key={openKey}
          inSheet
          userId={userId}
          date={date}
          initialMeal={meal}
          onDone={onClose}
          onLeave={(href) => {
            onClose();
            router.push(href);
          }}
        />
      </View>
    </Sheet>
  );
};

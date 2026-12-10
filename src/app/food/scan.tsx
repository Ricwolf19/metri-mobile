import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { TopBar } from '@/components/TopBar';
import { Button, Screen } from '@/components/ui';
import { BODY_TEXT, CARD_TITLE, LEAD_TEXT, META_TEXT } from '@/components/ui/typography';
import type { Meal } from '@/db/schema';
import { useLiveQuery } from '@/db/useLiveQuery';
import { keepUnlockedWhile } from '@/features/app-lock/lock';
import { useAuth } from '@/features/auth/auth-context';
import { lookupCodes, packagedId } from '@/features/nutrition/barcode';
import { ownFoodByCodesQuery } from '@/features/nutrition/barcode.repo';
import {
  FoodDetailSheet,
  type DetailTarget,
} from '@/features/nutrition/components/FoodDetailSheet';
import { OffCredit } from '@/features/nutrition/components/OffCredit';
import { MEALS } from '@/features/nutrition/diary';
import { loggedText } from '@/features/nutrition/food-log';
import { logFood } from '@/features/nutrition/food-log.repo';
import type { Food } from '@/features/nutrition/foods';
import { findPackaged } from '@/features/nutrition/packaged';
import { scanResult } from '@/features/nutrition/scan';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { haptic } from '@/lib/haptics';
import { useTodayKey } from '@/lib/useTodayKey';

/** What a package carries; QR and the rest are never food. */
const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e'] as const;

/**
 * Logging a packaged food by its barcode, OFFLINE: the add sheet's "Scan barcode" tile opens this
 * camera for the meal and day the sheet was on. One scan (a haptic) is looked up on the phone —
 * the lifter's own foods carrying the code first, then the bundled Open Food Facts extract — and
 * opens the food's detail to log it; a code nowhere, or a label only partly known, offers a new
 * food made from the package (`/food/new`), which then carries the code, so coming back here
 * finds it. Frames are read on the device and never kept or sent; nothing is fetched.
 */
const ScanFood = () => {
  const t = useT();
  const router = useRouter();
  const { user } = useAuth();
  const today = useTodayKey();
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const meal: Meal = MEALS.includes(params.meal as Meal) ? (params.meal as Meal) : 'snack';
  const date = typeof params.date === 'string' ? params.date : today;
  const userId = user?.id ?? '';
  const [permission, requestPermission] = useCameraPermissions();

  // The scan's canonical readings, likeliest first; null while the camera is looking.
  const [codes, setCodes] = useState<readonly string[] | null>(null);
  // The camera reports a code many times a second: the first one decides, the rest are ignored.
  const settled = useRef(false);
  // A screen opened from here is in front: the sheet closes first (a Modal stays over whatever
  // is pushed under it), and opens again on the way back — on the food just made, if one was.
  const [away, setAway] = useState(false);
  useFocusEffect(useCallback(() => setAway(false), []));

  // Live, so a food made from this package (`/food/new` carries the code) is found on return.
  const { data: own } = useLiveQuery(ownFoodByCodesQuery(userId, codes ?? []), [userId, codes]);
  const ownFood = own[0]?.food ?? null;
  const packaged = useMemo(() => (codes ? findPackaged(codes) : null), [codes]);
  const result = useMemo(
    () => (codes ? scanResult(codes, ownFood, packaged) : null),
    [codes, ownFood, packaged],
  );
  const target = useMemo<DetailTarget | null>(
    () =>
      result?.kind === 'found' && !away
        ? { kind: 'food', food: result.food, grams: result.food.servingG }
        : null,
    [result, away],
  );

  // A scan is spoken once its result is in: the lookup the screen shows, never a second one run
  // just to say it. Coming back with a food made from the package says nothing again.
  const toAnnounce = useRef(false);
  useEffect(() => {
    if (!result || !toAnnounce.current) return;
    toAnnounce.current = false;
    announce(
      result.kind === 'found'
        ? t('barcode.found', { name: result.food.name })
        : t(result.kind === 'partial' ? 'barcode.partialTitle' : 'barcode.notFoundTitle'),
    );
  }, [result, t]);

  // Ask for the camera on arrival, once; a refusal leaves the card's button.
  const asked = useRef(false);
  useEffect(() => {
    if (!permission || permission.granted || !permission.canAskAgain || asked.current) return;
    asked.current = true;
    void keepUnlockedWhile(requestPermission);
  }, [permission, requestPermission]);

  if (!user) return null;

  const onScanned = ({ data, type }: BarcodeScanningResult) => {
    if (settled.current) return;
    const keys = lookupCodes(data, type);
    if (!keys.length) return;
    settled.current = true;
    haptic('confirm');
    toAnnounce.current = true;
    setCodes(keys);
  };

  const scanAgain = () => {
    settled.current = false;
    setCodes(null);
    setAway(false);
  };

  const open = (href: Href) => {
    setAway(true);
    router.push(href);
  };

  const log = (food: Food, grams: number, unitG: number) => {
    const { joined } = logFood(user.id, { date, meal }, food, grams, unitG);
    haptic('confirm');
    // Back on the diary or the search, which may not show the meal it went to.
    announce(loggedText(t, joined, food.name, t(`diary.meal.${meal}`)));
    router.back();
  };

  const below = (() => {
    if (result?.kind === 'missing' || result?.kind === 'partial') {
      const code = result.code;
      // Under the camera on the page itself: the screen is the scan's container.
      return (
        <View>
          <Text className={CARD_TITLE}>
            {t(result.kind === 'partial' ? 'barcode.partialTitle' : 'barcode.notFoundTitle')}
          </Text>
          <Text className={`mt-1 ${BODY_TEXT}`}>
            {result.kind === 'partial'
              ? t('barcode.partialBody', { name: result.row.name })
              : t('barcode.notFoundBody')}
          </Text>
          <Text className={`mt-2 font-mono-medium ${META_TEXT}`}>
            {t('barcode.code', { code })}
          </Text>
          <View className="mt-4 gap-2">
            <Button
              label={t('barcode.create')}
              variant="brand"
              onPress={() =>
                open(
                  result.kind === 'partial'
                    ? { pathname: '/food/new', params: { from: packagedId(code) } }
                    : { pathname: '/food/new', params: { code } },
                )
              }
            />
            <Button label={t('barcode.scanAgain')} variant="ghost" onPress={scanAgain} />
          </View>
        </View>
      );
    }
    return <Text className={LEAD_TEXT}>{t('barcode.hint')}</Text>;
  })();

  const camera = (() => {
    if (!permission) return null;
    if (!permission.granted) {
      const canAsk = permission.canAskAgain;
      return (
        <View>
          <Text className={CARD_TITLE}>{t('barcode.permTitle')}</Text>
          <Text className={`mt-1 ${BODY_TEXT}`}>{t('barcode.permBody')}</Text>
          <View className="mt-4">
            <Button
              label={t(canAsk ? 'capture.permAllow' : 'capture.permSettings')}
              variant="brand"
              onPress={() =>
                void (canAsk ? keepUnlockedWhile(requestPermission) : Linking.openSettings())
              }
            />
          </View>
        </View>
      );
    }
    return (
      <View
        className="min-h-48 flex-1 overflow-hidden rounded-card bg-ink-900"
        accessible
        accessibilityLabel={t('barcode.camera')}
      >
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
          onBarcodeScanned={codes ? undefined : onScanned}
        />
        {/* Where to hold the code: decoration, the whole frame reads. */}
        <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
          <View className="h-28 w-4/5 rounded-xl border-2 border-ink-50/70" />
        </View>
      </View>
    );
  })();

  return (
    <Screen contentClassName="px-5 pb-4" header={<TopBar showBack title={t('barcode.title')} />}>
      <View className="flex-1 pt-2">
        {camera}
        <View className="mt-4">{below}</View>
        <OffCredit className="mt-2" />
      </View>
      <FoodDetailSheet
        userId={user.id}
        target={target}
        meal={meal}
        onClose={scanAgain}
        onLog={log}
        onLeave={open}
      />
    </Screen>
  );
};

export default ScanFood;

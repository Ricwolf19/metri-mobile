import { TextLink } from '@/components/ui';
import { useT } from '@/i18n';
import { openExternal } from '@/lib/open-external';

/** Where the credit points: FoodData Central itself, USDA's database. */
const USDA_URL = 'https://fdc.nal.usda.gov';

/**
 * USDA FoodData Central's credit wherever one of its online results shows: under the online
 * search's USDA results and on a food saved from them (owner's decision, 2026-12-21). A link out,
 * never a request from the app.
 */
export const UsdaCredit = ({ className }: { className?: string }) => {
  const t = useT();
  return (
    <TextLink
      label={t('foodOnline.usdaCredit')}
      onPress={() => openExternal(USDA_URL)}
      center
      className={`min-h-11 justify-center ${className ?? ''}`}
    />
  );
};

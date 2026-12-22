import type { Control } from 'react-hook-form';
import { Pressable, Text, View } from 'react-native';

import { ControlledInput } from '@/components/form';
import { HelpIcon } from '@/components/icons';
import { UnitSuffix } from '@/components/ui';
import { CARD_TITLE, CONTROL_FONT_SCALE, LEAD_TEXT } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

import type { CheckinDraft } from '../checkin-draft';
import { isRetiredSite, siteHintKey, siteLabelKey, type SiteId } from '../sites';
import { SiteMarker } from './SiteMarker';

type Props = {
  site: SiteId;
  control: Control<CheckinDraft>;
  /** 'cm' or 'in', beside the number. */
  unit: string;
  onHow: (site: SiteId) => void;
};

/**
 * One tape site on the check-in: its marker (where the band goes, in its region's colour), its
 * name, where the tape goes in words the lifter can read, the field with its unit, and "How to
 * measure" for the rest (`SiteHowSheet`). A site the check-in no longer asks for shows only on a
 * day that holds a reading for it, and says so.
 */
export const SiteField = ({ site, control, unit, onHow }: Props) => {
  const t = useT();
  const { accent } = useTheme();
  const name = t(siteLabelKey(site));
  return (
    <View className="flex-row gap-3">
      <View className="pt-1">
        <SiteMarker site={site} />
      </View>
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-2">
          <Text className={`min-w-0 flex-1 ${CARD_TITLE}`}>{name}</Text>
          <Pressable
            onPress={() => onHow(site)}
            accessibilityRole="button"
            accessibilityLabel={t('body.howToMeasureSite', { site: name })}
            hitSlop={4}
            className="-my-1.5 min-h-11 shrink-0 flex-row items-center gap-1.5 pl-2"
          >
            <HelpIcon size={16} color={accent} />
            <Text
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className="font-sans-medium text-sm text-accent"
            >
              {t('body.howToMeasure')}
            </Text>
          </Pressable>
        </View>
        <Text className={`mt-0.5 ${LEAD_TEXT}`}>
          {isRetiredSite(site) ? t('body.siteRetired') : t(siteHintKey(site))}
        </Text>
        <View className="mt-2">
          <ControlledInput
            control={control}
            name={`sites.${site}`}
            // The name above is its visible label; the unit rides inside the box.
            accessibilityLabel={`${name} (${unit})`}
            rightSlot={<UnitSuffix label={unit} />}
            keyboardType="decimal-pad"
            maxLength={6}
          />
        </View>
      </View>
    </View>
  );
};

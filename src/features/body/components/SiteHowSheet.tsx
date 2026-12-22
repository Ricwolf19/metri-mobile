import { Text, View } from 'react-native';

import { ScrollArea, Sheet } from '@/components/ui';
import { BODY_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { useT } from '@/i18n';

import { siteHintKey, siteLabelKey, sitePoseKey, siteTipKey, type SiteId } from '../sites';
import { SiteMarker } from './SiteMarker';

type Props = {
  /** The site last opened; kept while the sheet falls so its words do not vanish mid-close. */
  site: SiteId | null;
  visible: boolean;
  onClose: () => void;
};

const Part = ({ heading, body }: { heading: string; body: string }) => (
  <View>
    <Text accessibilityRole="header" className={ITEM_TITLE}>
      {heading}
    </Text>
    <Text className={`mt-1 ${BODY_TEXT}`}>{body}</Text>
  </View>
);

/**
 * How to measure one site, large enough to read with a tape in hand: the figure with the band
 * where the tape goes, then where, how to stand and the usual mistake (owner's request,
 * 2026-12-21: the hint under each field was small grey text nobody read).
 */
export const SiteHowSheet = ({ site, visible, onClose }: Props) => {
  const t = useT();
  return (
    <Sheet
      visible={visible && site != null}
      onClose={onClose}
      title={site ? t(siteLabelKey(site)) : ''}
    >
      {site ? (
        <ScrollArea inSheet>
          <View className="flex-row gap-5 pb-6">
            <SiteMarker site={site} width={72} />
            <View className="min-w-0 flex-1 gap-4">
              <Part heading={t('body.howWhere')} body={t(siteHintKey(site))} />
              <Part heading={t('body.howPose')} body={t(sitePoseKey(site))} />
              <Part heading={t('body.howTip')} body={t(siteTipKey(site))} />
            </View>
          </View>
        </ScrollArea>
      ) : null}
    </Sheet>
  );
};

import { useState } from 'react';
import { View } from 'react-native';

import { Card, SectionLabel, SwitchRow, TextLink } from '@/components/ui';
import { useT } from '@/i18n';

import { ONLINE_FEATURES, useOnlineFeature, type OnlineFeature } from './features';
import { OnlineConsentSheet } from './OnlineConsentSheet';

const FeatureRow = ({ feature }: { feature: OnlineFeature }) => {
  const t = useT();
  const copy = ONLINE_FEATURES[feature];
  const { on, set } = useOnlineFeature(feature);
  const [details, setDetails] = useState(false);
  return (
    <View>
      <SwitchRow title={t(copy.title)} body={t(copy.hint)} value={on} onValueChange={set} />
      <TextLink
        label={t('online.details')}
        onPress={() => setDetails(true)}
        className="mt-1 min-h-11 justify-center"
      />
      <OnlineConsentSheet feature={feature} visible={details} onClose={() => setDetails(false)} />
    </View>
  );
};

/**
 * Settings' card for the opt-in online features: one switch each, off until turned on, and what
 * each reaches and sends one tap away (its consent sheet). Off means nothing of it leaves the
 * phone.
 */
export const OnlineFeaturesCard = () => {
  const t = useT();
  return (
    <>
      <SectionLabel label={t('online.sectionTitle')} hint={t('online.sectionHint')} />
      <Card>
        {(Object.keys(ONLINE_FEATURES) as OnlineFeature[]).map((feature) => (
          <FeatureRow key={feature} feature={feature} />
        ))}
      </Card>
    </>
  );
};

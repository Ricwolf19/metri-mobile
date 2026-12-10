import { Text, View } from 'react-native';

import { ScrollArea, Sheet, SwitchRow } from '@/components/ui';
import { BODY_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { useT } from '@/i18n';

import { ONLINE_FEATURES, useOnlineFeature, type OnlineFeature } from './features';

type Props = {
  feature: OnlineFeature;
  visible: boolean;
  onClose: () => void;
};

/**
 * What an online feature does before it does it (owner's call, 2026-12-10): why metri recommends
 * it, its switch, each service it reaches by name and how, everything it sends, and what stays on
 * the phone. Opened from the feature's invite the first time it is met, and from Settings.
 * Closing it without turning the feature on is a decision too: the invite stops showing, and
 * Settings keeps the switch.
 */
export const OnlineConsentSheet = ({ feature, visible, onClose }: Props) => {
  const t = useT();
  const copy = ONLINE_FEATURES[feature];
  const { on, decided, set } = useOnlineFeature(feature);

  const close = () => {
    if (!decided) set(false);
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={close} title={t(copy.title)}>
      <ScrollArea inSheet>
        <View className="gap-5 pb-6 pt-2">
          <Text className={BODY_TEXT}>{t(copy.lead)}</Text>
          <View className="border-y border-ink-700 py-3">
            <SwitchRow
              title={t(copy.switchLabel)}
              body={t('online.offMeans')}
              value={on}
              onValueChange={set}
            />
          </View>
          <View className="gap-2">
            <Text className={ITEM_TITLE}>{t('online.reaches')}</Text>
            {copy.reaches.map(({ name, line }) => (
              <Text key={name} className={BODY_TEXT}>
                <Text className="font-sans-semibold text-ink-50">{name}. </Text>
                {t(line)}
              </Text>
            ))}
          </View>
          <View className="gap-2">
            <Text className={ITEM_TITLE}>{t('online.sends')}</Text>
            {copy.sends.map((line) => (
              <Text key={line} className={BODY_TEXT}>
                {t(line)}
              </Text>
            ))}
          </View>
          {copy.keeps ? <Text className={BODY_TEXT}>{t(copy.keeps)}</Text> : null}
        </View>
      </ScrollArea>
    </Sheet>
  );
};

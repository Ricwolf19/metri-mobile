import { View } from 'react-native';

import { TabScreen } from '@/components/TabScreen';
import { Deferred, FadeInUp } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { METRICS_JUMPS } from '@/features/metrics/jumps';
import { METRICS_SECTIONS } from '@/features/metrics/sections';
import { useT } from '@/i18n';

/**
 * Metrics — everything about *over time*, in one fixed order.
 *
 * The screen owns no content: it renders the sections from the registry, the
 * calendar and the way into the timeline first. Home stays about *today*.
 */
const Metrics = () => {
  const t = useT();
  const { user } = useAuth();

  if (!user) return null;

  return (
    <TabScreen title={t('tab.metrics')} jump={METRICS_JUMPS}>
      {/* Every section mounts once the transition is over, a frame apart: the
          calendar first, then the body map, the heaviest block on the tab. Each
          heading sits `SectionLabel`'s own room (mt-9) under the block before it,
          as the week's sets inside the body map's section already did. */}
      {METRICS_SECTIONS.map(({ id, Component, Skeleton }, i) => (
        <Deferred
          key={id}
          id={`metrics.${id}`}
          order={i}
          fallback={
            <View className={i > 0 ? 'mt-9' : ''}>
              <Skeleton />
            </View>
          }
        >
          <FadeInUp delay={Math.min(i * 50, 150)}>
            <View className={i > 0 ? 'mt-9' : ''}>
              <Component />
            </View>
          </FadeInUp>
        </Deferred>
      ))}
    </TabScreen>
  );
};

export default Metrics;

import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { BODY_TEXT, HINT_TEXT } from '@/components/ui/typography';
import { RestTimer } from '@/features/training/components/RestTimer';
import { shiftRestEnd } from '@/features/training/rest-state';
import { useT } from '@/i18n';

import type { DemoProps } from './registry';

/** A short rest, so the demo reaches "Rest over" while it is read. */
const DEMO_REST_SECONDS = 30;

type Rest = { startedAt: number; endsAt: number };

const startRest = (): Rest => {
  const now = Date.now();
  return { startedAt: now, endsAt: now + DEMO_REST_SECONDS * 1000 };
};

/**
 * The session's rest timer on its own clock: no rest is stored, no
 * notification posted and no alarm rung. ± extends or shortens it, Skip ends
 * it, and once it runs out it counts the time over, as the session does.
 *
 * @public Required lazily by `registry.ts`, which knip cannot follow.
 */
export const RestDemo = (_: DemoProps) => {
  const t = useT();
  const [rest, setRest] = useState<Rest | null>(startRest);

  return (
    <>
      <Text className={`mb-3 ${HINT_TEXT}`}>{t('demo.rest.lead')}</Text>
      <View className="min-h-24 justify-center rounded-field bg-ink-900 px-2 py-2">
        {rest ? (
          <RestTimer
            startedAt={rest.startedAt}
            endsAt={rest.endsAt}
            onExtend={(seconds) => {
              // The session's own rule: a shift past the end ends the rest, the cap holds.
              const endsAt = shiftRestEnd(rest.endsAt, Date.now(), seconds);
              setRest(endsAt == null ? null : { ...rest, endsAt });
            }}
            onDone={() => setRest(null)}
          />
        ) : (
          <View className="items-center gap-3 py-2">
            <Text className={`text-center ${BODY_TEXT}`}>{t('demo.rest.ended')}</Text>
            <Button
              size="sm"
              variant="brandSoft"
              label={t('demo.rest.again')}
              onPress={() => setRest(startRest())}
            />
          </View>
        )}
      </View>
    </>
  );
};

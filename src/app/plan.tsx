import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { CheckIcon, StarIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import { Button, Card, Screen, SectionLabel } from '@/components/ui';
import {
  BODY_TEXT,
  CARD_TITLE,
  CONTROL_FONT_SCALE,
  HINT_TEXT,
  LEAD_TEXT,
} from '@/components/ui/typography';
import { useAuth } from '@/features/auth/auth-context';
import type { Tier } from '@/features/auth/entitlements';
import { DataCard } from '@/features/plan/DataCard';
import { BodyReportCard } from '@/features/print/BodyReportCard';
import { SyncPausedNote } from '@/features/sync/SyncPausedNote';
import { useT, type TranslationKey } from '@/i18n';
import { useTheme } from '@/theme/theme-context';

const TIER_BULLETS: Record<Tier, TranslationKey[]> = {
  local: [
    'plan.bulletAllFree',
    'plan.bulletExportImport',
    'plan.bulletDeviceOnly',
    'plan.bulletNoBackup',
  ],
  free: ['plan.bulletSecurity', 'plan.bulletWebPerks'],
  premium: ['plan.bulletSync', 'plan.bulletDevices', 'plan.bulletFuture'],
};

const TIER_LABEL: Record<Tier, TranslationKey> = {
  local: 'plan.tier.local',
  free: 'plan.tier.free',
  premium: 'plan.tier.premium',
};

const TierCard = ({ cardTier, current }: { cardTier: Tier; current: boolean }) => {
  const t = useT();
  const { brand } = useTheme();
  return (
    <Card className={current ? 'border-brand/40 bg-brand/10' : undefined}>
      <View className="flex-row items-center justify-between">
        <Text className={`min-w-0 flex-1 pr-3 ${CARD_TITLE}`}>{t(TIER_LABEL[cardTier])}</Text>
        {current ? (
          <View className="shrink-0 rounded-full bg-brand/15 px-2.5 py-1">
            <Text
              maxFontSizeMultiplier={CONTROL_FONT_SCALE}
              className="font-mono-medium text-xs uppercase tracking-wider text-brand"
            >
              {t('plan.currentBadge')}
            </Text>
          </View>
        ) : null}
      </View>
      <View className="mt-3 gap-2">
        {TIER_BULLETS[cardTier].map((key) => (
          <View key={key} className="flex-row items-start gap-2">
            <CheckIcon color={brand} size={14} />
            <Text className={`flex-1 ${LEAD_TEXT}`}>{t(key)}</Text>
          </View>
        ))}
      </View>
      {/* The plan stays on offer; its sync is paused for maintenance (`paused.ts`). */}
      {cardTier === 'premium' ? <SyncPausedNote className="mt-3" /> : null}
    </Card>
  );
};

/** Plan hub: current tier, what each tier adds, the full backup and the body report.
 * Export and import are unconditional — no account, no tier. The user's data is never held
 * hostage; sync is the only paid capability (@see entitlements.ts). Training and food each
 * carry their own import, export and AI prompt at the end of their tabs. */
const Plan = () => {
  const t = useT();
  const { brand } = useTheme();
  const router = useRouter();
  const { user, tier, isPremium } = useAuth();

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-12"
      header={
        <TopBar
          showBack
          title={t('plan.title')}
          subtitle={t('plan.currentTier', { tier: t(TIER_LABEL[tier]) })}
        />
      }
      footer={
        <Button
          label={t('common.continue')}
          variant="brand"
          fullWidth
          onPress={() => router.back()}
        />
      }
    >
      {/* Tiers, current first-class */}
      <View className="gap-3">
        <TierCard cardTier="local" current={tier === 'local'} />
        <TierCard cardTier="free" current={tier === 'free'} />
        <TierCard cardTier="premium" current={tier === 'premium'} />
      </View>

      {/* The full backup — the "your data is never held hostage" tool — and the body report */}
      <SectionLabel label={t('plan.dataTitle')} />
      <View className="gap-3">
        <DataCard userId={user?.id ?? ''} />
        {user ? <BodyReportCard userId={user.id} sex={user.sex ?? null} /> : null}
      </View>

      {/* Premium is a work in progress (owner's call, 2026-12-01): nothing to request
          yet — its first test phase will open requests here. */}
      {isPremium ? null : (
        <>
          {/* The heading's lone companion, a name and a paragraph: on the surface, no card. */}
          <SectionLabel label={t('premium.howTitle')} />
          <View className="mb-3 flex-row items-center gap-2">
            <StarIcon color={brand} size={16} />
            <Text className={`shrink ${CARD_TITLE}`}>{t('premium.title')}</Text>
          </View>
          <Text className={BODY_TEXT}>{t('premium.howBody')}</Text>
        </>
      )}

      <Text className={`mt-6 text-center ${HINT_TEXT}`}>{t('premium.betaBody')}</Text>
    </Screen>
  );
};

export default Plan;

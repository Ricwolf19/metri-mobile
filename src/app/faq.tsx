import { Text, View } from 'react-native';

import { ExternalLinkIcon } from '@/components/icons';
import { TopBar } from '@/components/TopBar';
import { Button, Card, Screen, SectionLabel, TextLink } from '@/components/ui';
import { BODY_TEXT, ITEM_TITLE } from '@/components/ui/typography';
import { betaLinks, downloadPageUrl } from '@/features/beta/links';
import { SYNC_PAUSED } from '@/features/sync/paused';
import { SyncPausedNote } from '@/features/sync/SyncPausedNote';
import { SyncLineSwatch } from '@/features/sync/SyncLine';
import { SYNC_LEGEND } from '@/features/sync/sync-signal';
import { useRouter } from 'expo-router';
import { useI18n, useT } from '@/i18n';
import { WEB_URL } from '@/lib/env';
import { openExternal } from '@/lib/open-external';
import { useTheme } from '@/theme/theme-context';

const QA = ({ q, a }: { q: string; a: string }) => (
  <View>
    <Text className={ITEM_TITLE}>{q}</Text>
    <Text className={`mt-1 ${BODY_TEXT}`}>{a}</Text>
  </View>
);

/**
 * Quick answers: what the sync line over the tabs means, what each plan includes, what
 * lives on the web vs in the app, and the useful links — the "how does Metri
 * fit together" screen for testers and new users.
 */
const Faq = () => {
  const t = useT();
  const { locale } = useI18n();
  const router = useRouter();
  const { brand } = useTheme();

  return (
    <Screen
      scroll
      contentClassName="px-5 pb-12"
      header={<TopBar showBack title={t('faq.title')} />}
      footer={
        <Button
          label={t('common.continue')}
          variant="brand"
          fullWidth
          onPress={() => router.back()}
        />
      }
    >
      {/* The sync line — while sync is paused for maintenance (`paused.ts`) it never
          draws, so a line says why instead. */}
      <SectionLabel label={t('faq.syncTitle')} />
      {SYNC_PAUSED ? (
        // One line, the heading's lone companion: no card around it.
        <SyncPausedNote textKey="sync.pausedLine" />
      ) : (
        <Card className="gap-2.5">
          <Text className={BODY_TEXT}>{t('faq.syncBody')}</Text>
          {SYNC_LEGEND.map(({ tone, key }) => (
            <View key={key} className="flex-row items-center gap-2.5">
              <SyncLineSwatch tone={tone} />
              <Text className={`min-w-0 flex-1 ${BODY_TEXT}`}>{t(key)}</Text>
            </View>
          ))}
        </Card>
      )}

      {/* Plans */}
      <SectionLabel label={t('faq.plansTitle')} />
      <Card className="gap-4">
        <QA q={t('faq.planFreeQ')} a={t('faq.planFreeA')} />
        <QA q={t('faq.planPremiumQ')} a={t('faq.planPremiumA')} />
        <SyncPausedNote />
      </Card>

      {/* Web vs mobile */}
      <SectionLabel label={t('faq.platformsTitle')} />
      <Card className="gap-4">
        <QA q={t('faq.webQ')} a={t('faq.webA')} />
        <QA q={t('faq.mobileQ')} a={t('faq.mobileA')} />
        <TextLink
          size="base"
          label={t('faq.fullFaq')}
          onPress={() => router.push({ pathname: '/docs/[id]', params: { id: 'app-faq' } })}
        />
      </Card>

      {/* Feedback: a sentence and its one button, the heading's lone companion — no card. */}
      <SectionLabel label={t('faq.feedbackTitle')} />
      <Text className={BODY_TEXT}>{t('faq.feedbackBody')}</Text>
      <View className="mt-4">
        <Button
          label={t('faq.feedbackCta')}
          variant="secondary"
          onPress={() => openExternal(betaLinks.feedback)}
        />
      </View>

      {/* Links */}
      <SectionLabel label={t('faq.linksTitle')} rule />
      <View className="gap-2">
        <Button
          label={t('faq.linkWeb')}
          variant="secondary"
          leftIcon={<ExternalLinkIcon color={brand} size={18} />}
          onPress={() => openExternal(WEB_URL)}
        />
        <Button
          label={t('beta.releasesCta')}
          variant="secondary"
          leftIcon={<ExternalLinkIcon color={brand} size={18} />}
          onPress={() => openExternal(betaLinks.releases)}
        />
        <Button
          label={t('beta.webCta')}
          variant="secondary"
          leftIcon={<ExternalLinkIcon color={brand} size={18} />}
          onPress={() => openExternal(downloadPageUrl(locale))}
        />
      </View>
    </Screen>
  );
};

export default Faq;

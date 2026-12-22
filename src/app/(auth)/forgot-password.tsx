import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { ControlledInput, useSaveForm } from '@/components/form';
import { TopBar } from '@/components/TopBar';
import { Button, Screen, ScreenTitle } from '@/components/ui';
import { BODY_TEXT } from '@/components/ui/typography';
import {
  AuthRejectedError,
  authErrorProblem,
  isExpectedRefusal,
} from '@/features/auth/auth-errors';
import { clock, RESEND_COOLDOWN_S } from '@/features/auth/cooldown';
import { EMAIL_MAX, isEmail } from '@/features/auth/credentials';
import { RESET_COOLDOWN, sendResetLink } from '@/features/auth/email-links';
import { useCooldown } from '@/features/auth/useCooldown';
import { useI18n } from '@/i18n';
import { announce } from '@/lib/announce';
import { captureError } from '@/lib/telemetry';
import { LocaleToggle } from '@/i18n/LocaleToggle';

/**
 * Ask metrifitness.com for a password-reset link. The link opens the website's reset
 * page in the app's language, where the new password is chosen; the person
 * then signs in here with it. The confirmation reads the same whether or not
 * the address has an account (so does the server's answer), and the button
 * waits `RESEND_COOLDOWN_S` before it sends again.
 */
const ForgotPassword = () => {
  const { t, locale } = useI18n();
  // Sign-in hands over what was typed there, so it isn't typed twice.
  const params = useLocalSearchParams<{ email?: string }>();
  const { left, start } = useCooldown(RESET_COOLDOWN);
  const [sent, setSent] = useState(false);
  // The one field carries every refusal; a sent link reads under the button.
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  // `create` + always `false`: one request per press (a double tap sent two
  // emails), and the form stays open, so a new link can be asked for once the
  // wait is over.
  const form = useSaveForm<{ email: string }>({
    kind: 'create',
    defaultValues: { email: params.email ?? '' },
    onSave: async ({ email }): Promise<false> => {
      if (!isEmail(email)) {
        const text = t('auth.errEmail');
        setStatus({ ok: false, text });
        announce(text);
        return false;
      }
      setStatus(null);
      try {
        await sendResetLink(email, locale);
        start(RESEND_COOLDOWN_S);
        setSent(true);
        const text = t('auth.forgotSent');
        setStatus({ ok: true, text });
        announce(text);
      } catch (e) {
        if (!isExpectedRefusal(e)) captureError(e);
        if (e instanceof AuthRejectedError && e.status === 429) {
          start(e.retryAfter ?? RESEND_COOLDOWN_S);
        }
        const failed = authErrorProblem(e, 'auth.errGeneric');
        const text = t(failed.key, failed.vars);
        setStatus({ ok: false, text });
        announce(text);
      }
      return false;
    },
  });
  const onSubmit = () => {
    if (left > 0) return;
    form.submit();
  };

  const label =
    left > 0
      ? t('auth.sendNewLinkIn', { time: clock(left) })
      : sent
        ? t('auth.sendNewLink')
        : t('auth.forgotSubmit');

  return (
    <Screen
      scroll
      contentClassName="grow px-5 pb-10"
      header={<TopBar showBack right={<LocaleToggle />} />}
    >
      <ScreenTitle title={t('auth.forgotTitle')} subtitle={t('auth.forgotSubtitle')} />

      <View className="gap-4">
        <ControlledInput
          control={form.control}
          name="email"
          label={t('auth.email')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          maxLength={EMAIL_MAX}
          returnKeyType="send"
          onSubmitEditing={onSubmit}
          error={status && !status.ok ? status.text : undefined}
        />

        <Button
          variant="brand"
          label={label}
          onPress={onSubmit}
          loading={form.saving}
          disabled={left > 0}
        />

        {status?.ok ? <Text className={BODY_TEXT}>{status.text}</Text> : null}
      </View>
    </Screen>
  );
};

export default ForgotPassword;

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ControlledInput, useSaveForm } from '@/components/form';
import { BrandMark, Button, Screen, TextLink, useToast } from '@/components/ui';
import { HINT_TEXT } from '@/components/ui/typography';
import { TopBar } from '@/components/TopBar';
import { useAuth } from '@/features/auth/auth-context';
import {
  AuthRejectedError,
  authErrorProblem,
  isExpectedRefusal,
  type AuthField,
} from '@/features/auth/auth-errors';
import { VerifyEmailNotice } from '@/features/auth/components/VerifyEmailNotice';
import {
  EMAIL_MAX,
  normalizeEmail,
  PASSWORD_MAX,
  signInProblem,
} from '@/features/auth/credentials';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { captureError } from '@/lib/telemetry';
import { LocaleToggle } from '@/i18n/LocaleToggle';

type Notice = { email: string; reason: 'signedUp' | 'unverified' };

const SignIn = () => {
  const { signInRemote, isLocalOnly } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const t = useT();
  // Sign-up lands here with the address it used and `verify` set: the
  // confirmation link is on its way, and this is where to ask for another.
  const params = useLocalSearchParams<{ email?: string; verify?: string }>();

  const [problem, setProblem] = useState<{ field: AuthField; text: string } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(() =>
    params.verify && params.email ? { email: params.email, reason: 'signedUp' } : null,
  );

  // A refusal is drawn under its field and spoken once (`Input` never speaks on its own).
  const refuse = (next: NonNullable<typeof problem>) => {
    setProblem(next);
    announce(next.text);
    return false as const;
  };

  // `create`: one request per attempt — the keyboard's "go" and the button used
  // to race each other into two sign-ins. A refusal reopens the form.
  const form = useSaveForm<{ email: string; password: string }>({
    kind: 'create',
    defaultValues: { email: params.email ?? '', password: '' },
    onSave: async ({ email, password }) => {
      const invalid = signInProblem({ email, password });
      if (invalid) return refuse({ field: invalid.field, text: t(invalid.key) });
      setProblem(null);
      try {
        const { restored } = await signInRemote(email, password);
        // A restored profile brings back settings and language out of sight; a plain
        // sign-in shows for itself.
        if (restored) toast.success(t('auth.profileRestored'));
        else announce(t('auth.welcomeToast'));
        router.replace('/(tabs)');
        router.push('/beta');
      } catch (e) {
        // A refusal is the expected answer, not a defect — only a surprise (a
        // 5xx, a crash after the server said yes) is worth reporting, and never
        // in the server's own words.
        if (!isExpectedRefusal(e)) captureError(e);
        // The right password on an unconfirmed address: the server sends no new
        // link on sign-in, so the notice offers one.
        if (e instanceof AuthRejectedError && e.code === 'EMAIL_NOT_VERIFIED') {
          setNotice({ email: normalizeEmail(email), reason: 'unverified' });
          announce(t('auth.errEmailNotVerified'));
          return false;
        }
        const failed = authErrorProblem(e, 'auth.errGeneric');
        return refuse({ field: failed.field, text: t(failed.key, failed.vars) });
      }
    },
  });
  const onSubmit = () => form.submit();
  const errorFor = (field: AuthField) => (problem?.field === field ? problem.text : undefined);

  return (
    <Screen
      scroll
      contentClassName="grow justify-center px-6 py-10"
      // Local users come here to link an account and must be able to leave;
      // iOS has no system back, so show the chevron.
      header={isLocalOnly ? <TopBar showBack right={<LocaleToggle />} /> : undefined}
    >
      {isLocalOnly ? null : (
        <View className="absolute right-6 top-3 z-10">
          <LocaleToggle />
        </View>
      )}

      <View className="items-center">
        <BrandMark size={96} />
      </View>

      <Text className="mt-6 text-center text-2xl font-sans-bold text-ink-50">
        {t('auth.welcomeBack')}
      </Text>
      <Text className="mb-6 mt-1 text-center text-sm text-ink-300">{t('auth.signInSubtitle')}</Text>

      {notice ? <VerifyEmailNotice key={`${notice.reason}:${notice.email}`} {...notice} /> : null}

      <View className="gap-4">
        <ControlledInput
          control={form.control}
          name="email"
          label={t('auth.email')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          // `username`: what iOS pairs with the password to offer the saved login.
          textContentType="username"
          autoComplete="email"
          maxLength={EMAIL_MAX}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => form.setFocus('password')}
          error={errorFor('email')}
        />
        <ControlledInput
          control={form.control}
          name="password"
          label={t('auth.password')}
          secureTextEntry
          textContentType="password"
          autoComplete="current-password"
          maxLength={PASSWORD_MAX}
          returnKeyType="go"
          onSubmitEditing={onSubmit}
          error={errorFor('password') ?? errorFor('form')}
        />
        <TextLink
          label={t('auth.forgotLink')}
          size="base"
          // The row is the 44 dp target: the words alone stood ~30 dp tall.
          className="min-h-11 justify-center"
          onPress={() =>
            router.push({
              pathname: '/(auth)/forgot-password',
              params: { email: form.getValues('email').trim() },
            })
          }
        />

        <Text className={HINT_TEXT}>{t('auth.cloudNote')}</Text>

        <Button variant="brand" label={t('auth.signIn')} onPress={onSubmit} loading={form.saving} />
      </View>

      <Pressable
        onPress={() => router.push('/(auth)/sign-up')}
        // The row is the 44 dp target: the words alone stood ~20 dp tall.
        className="mt-8 min-h-11 flex-row items-center justify-center"
        accessibilityRole="button"
      >
        {/* One Text with a nested run, so the pair wraps as a sentence instead of
            two side-by-side boxes running past the edge at a large font scale. */}
        <Text className="shrink text-center text-sm text-ink-300">
          {t('auth.newHere')}{' '}
          <Text className="font-sans-semibold text-brand">{t('auth.createAccount')}</Text>
        </Text>
      </Pressable>

      {/* The open-source promise: the full app works with no account at all. */}
      <Pressable
        onPress={() => router.push('/(auth)/local-setup')}
        className="mt-2 min-h-11 items-center justify-center"
        accessibilityRole="button"
      >
        <Text className="text-sm font-sans-semibold text-ink-300">{t('auth.continueWithout')}</Text>
      </Pressable>
    </Screen>
  );
};

export default SignIn;

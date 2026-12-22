import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { Pressable, Text, View } from 'react-native';

import { ControlledInput, useSaveForm } from '@/components/form';
import { TopBar } from '@/components/TopBar';
import { BrandMark, Button, Screen, ScreenTitle } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { authErrorProblem, isExpectedRefusal } from '@/features/auth/auth-errors';
import { TermsCheckbox } from '@/features/auth/components/TermsCheckbox';
import { RESEND_COOLDOWN_S, startCooldown } from '@/features/auth/cooldown';
import {
  DISPLAY_NAME_MAX,
  EMAIL_MAX,
  normalizeEmail,
  PASSWORD_MAX,
  PASSWORD_MIN,
  signUpProblem,
  type SignUpDraft,
  type SignUpField,
} from '@/features/auth/credentials';
import { VERIFY_COOLDOWN } from '@/features/auth/email-links';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { captureError } from '@/lib/telemetry';
import { LocaleToggle } from '@/i18n/LocaleToggle';

/** iOS's password generator follows these: metrifitness.com's bounds. */
const PASSWORD_RULES = `minlength: ${PASSWORD_MIN}; maxlength: ${PASSWORD_MAX};`;

const SignUp = () => {
  const { signUpRemote } = useAuth();
  const router = useRouter();
  const t = useT();
  // Each refusal shows under the field it is about; `form` under the last one.
  const [problem, setProblem] = useState<{ field: SignUpField | 'form'; text: string } | null>(
    null,
  );

  // A refusal is drawn under its field and spoken once (`Input` never speaks on its own).
  const refuse = (next: NonNullable<typeof problem>) => {
    setProblem(next);
    announce(next.text);
    return false as const;
  };

  // `create`: one request per attempt — the keyboard's "go" and the button used
  // to race each other into two sign-ups. A refusal reopens the form.
  const form = useSaveForm<SignUpDraft>({
    kind: 'create',
    defaultValues: { displayName: '', email: '', password: '', confirm: '', acceptedTerms: false },
    onSave: async (v) => {
      // The server's own rules (name, address, password 8–128), checked first so
      // the answer is in the person's language and under the right field.
      const invalid = signUpProblem(v);
      if (invalid) return refuse({ field: invalid.field, text: t(invalid.key) });
      setProblem(null);
      try {
        const email = normalizeEmail(v.email);
        const { needsVerification } = await signUpRemote(email, v.password, v.displayName);
        if (needsVerification) {
          // The server answers a new address and one that already has an
          // account alike, and the next screen says the same either way. The
          // first link just went out: the resend waits its turn.
          startCooldown(VERIFY_COOLDOWN, RESEND_COOLDOWN_S);
          announce(t('auth.verifySent', { email }));
          router.replace({ pathname: '/(auth)/sign-in', params: { email, verify: '1' } });
          return;
        }
        announce(t('auth.createdToast'));
        router.replace('/(tabs)');
        router.push('/beta');
      } catch (e) {
        // Server strings are technical and EN-only — never user copy. A refusal
        // (a name the server turns down, too many sign-ups) is an expected
        // answer, so only surprises are reported.
        if (!isExpectedRefusal(e)) captureError(e);
        const failed = authErrorProblem(e, 'auth.errSignUp');
        return refuse({ field: failed.field, text: t(failed.key, failed.vars) });
      }
    },
  });
  const onSubmit = () => form.submit();
  const acceptedTerms = useWatch({ control: form.control, name: 'acceptedTerms' });
  const errorFor = (field: SignUpField | 'form') =>
    problem?.field === field ? problem.text : undefined;

  return (
    <Screen
      scroll
      contentClassName="grow px-5 pb-10"
      header={<TopBar showBack right={<LocaleToggle />} />}
    >
      <View className="mb-4 items-center">
        <BrandMark size={72} />
      </View>
      <ScreenTitle title={t('auth.createTitle')} subtitle={t('auth.cloudNote')} />

      <View className="gap-3">
        <ControlledInput
          control={form.control}
          name="displayName"
          label={t('auth.name')}
          autoCapitalize="words"
          textContentType="name"
          autoComplete="name"
          maxLength={DISPLAY_NAME_MAX}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => form.setFocus('email')}
          error={errorFor('displayName')}
        />
        <ControlledInput
          control={form.control}
          name="email"
          label={t('auth.email')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          // `username`: what iOS saves the new password against.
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
          hint={t('auth.passwordHint')}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          passwordRules={PASSWORD_RULES}
          maxLength={PASSWORD_MAX}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => form.setFocus('confirm')}
          error={errorFor('password')}
        />
        <ControlledInput
          control={form.control}
          name="confirm"
          label={t('auth.confirmPassword')}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          passwordRules={PASSWORD_RULES}
          maxLength={PASSWORD_MAX}
          error={errorFor('confirm') ?? errorFor('form')}
          onSubmitEditing={onSubmit}
          returnKeyType="go"
        />

        <Controller
          control={form.control}
          name="acceptedTerms"
          render={({ field }) => (
            <TermsCheckbox
              checked={field.value}
              // Checking the box opens the terms so the user actually reads them.
              onToggle={() => {
                const next = !field.value;
                field.onChange(next);
                if (next) router.push('/legal');
              }}
            />
          )}
        />

        <Button
          variant="brand"
          label={t('auth.createCta')}
          onPress={onSubmit}
          loading={form.saving}
          disabled={!acceptedTerms}
        />
      </View>

      <Pressable
        onPress={() => router.push('/(auth)/sign-in')}
        className="mt-8 flex-row items-center justify-center"
        accessibilityRole="button"
      >
        {/* One Text with a nested run: the pair wraps as a sentence (see sign-in). */}
        <Text className="shrink text-center text-sm text-ink-300">
          {t('auth.alreadyHave')}{' '}
          <Text className="font-sans-semibold text-brand">{t('auth.signIn')}</Text>
        </Text>
      </Pressable>
    </Screen>
  );
};

export default SignUp;

import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Logo, Screen, TextField } from '@/components';
import { friendlyAuthError, signInWithEmail } from '@/lib/firebase';
import { useT } from '@/lib/i18n';
import { colors, space } from '@/theme';

import { ForgotPasswordPopup } from './ForgotPasswordPopup';
import { LanguageToggle } from './LanguageToggle';
import { PasswordField } from './PasswordField';
import { SocialSignIn } from './SocialSignIn';
import { fieldErrors, signInSchema, type FieldErrors } from './validation';

type Form = { email: string; password: string };

/**
 * The first screen after the splash: what MonthFin is, then log in with email, Apple or Google.
 * New people tap "Create an account"; someone invited by a partner taps "I have a code".
 */
export function SignInScreen() {
  const t = useT();
  const [form, setForm] = useState<Form>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<Form>>({});
  const [message, setMessage] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  async function submit() {
    const parsed = signInSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setMessage(null);
    setBusy(true);
    try {
      await signInWithEmail(parsed.data.email, parsed.data.password);
    } catch (error) {
      setMessage({ text: friendlyAuthError(error), tone: 'error' });
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.intro}>
        <View style={styles.top}>
          <Logo size={56} />
          <LanguageToggle />
        </View>
        <AppText variant="h1" accessibilityRole="header">
          {t('auth.tagline')}
        </AppText>
        <AppText color="inkMuted">{t('auth.intro')}</AppText>
        <View style={styles.badge}>
          <Lock size={14} color={colors.evergreen} strokeWidth={2} />
          <AppText variant="caption" color="inkMuted">
            {t('auth.noBank')}
          </AppText>
        </View>
      </View>
      <TextField
        label={t('auth.email')}
        value={form.email}
        onChangeText={(email) => setForm((f) => ({ ...f, email }))}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        placeholder={t('auth.emailExample')}
        returnKeyType="next"
        error={errors.email}
      />
      <PasswordField
        isNew={false}
        placeholder={t('auth.yourPassword')}
        value={form.password}
        onChangeText={(password) => setForm((f) => ({ ...f, password }))}
        onSubmitEditing={submit}
        error={errors.password}
      />
      {message ? (
        <AppText
          color={message.tone === 'error' ? 'amberInk' : 'evergreen'}
          accessibilityLiveRegion="polite"
        >
          {message.text}
        </AppText>
      ) : null}
      <Button
        variant="text"
        label={t('auth.forgot')}
        onPress={() => setForgotOpen(true)}
        style={styles.forgot}
      />
      <Button label={t('auth.logIn')} onPress={submit} loading={busy} />
      <SocialSignIn onError={(text) => setMessage(text ? { text, tone: 'error' } : null)} />
      <View style={styles.links}>
        <Button
          variant="secondary"
          label={t('auth.createAccount')}
          onPress={() => router.push('/sign-up')}
        />
        <Button variant="text" label={t('auth.haveCode')} onPress={() => router.push('/join')} />
      </View>
      <ForgotPasswordPopup
        visible={forgotOpen}
        initialEmail={form.email}
        onClose={() => setForgotOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm, marginTop: space.lg },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  badge: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  links: { gap: space.xs, marginTop: space.sm },
  forgot: { alignSelf: 'flex-end', paddingHorizontal: 0 },
});

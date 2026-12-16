import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Logo, Screen, TextField } from '@/components';
import { friendlyAuthError, sendPasswordReset, signInWithEmail } from '@/lib/firebase';
import { colors, space } from '@/theme';

import { PasswordField } from './PasswordField';
import { SocialSignIn } from './SocialSignIn';
import { emailSchema, fieldErrors, signInSchema, type FieldErrors } from './validation';

type Form = { email: string; password: string };

/**
 * The first screen after the splash: what MonthFin is, then log in with email, Apple or Google.
 * New people tap "Create an account"; someone invited by a partner taps "I have a code".
 */
export function SignInScreen() {
  const [form, setForm] = useState<Form>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<Form>>({});
  const [message, setMessage] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const [busy, setBusy] = useState(false);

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

  async function resetPassword() {
    const email = emailSchema.safeParse(form.email);
    if (!email.success) {
      setErrors({ email: 'Enter your email above, then tap “Forgot password?” again.' });
      return;
    }
    setErrors({});
    try {
      await sendPasswordReset(email.data);
    } catch {
      // Same message either way, so nobody can use this to find out which emails have accounts.
    }
    setMessage({ text: 'If that email has an account, a reset link is on its way.', tone: 'info' });
  }

  return (
    <Screen>
      <View style={styles.intro}>
        <Logo size={56} />
        <AppText variant="h1" accessibilityRole="header">
          Your money, one month at a time.
        </AppText>
        <AppText color="inkMuted">
          See what’s left, watch your debt go down and your savings go up. Log in to see your
          monthly budget.
        </AppText>
        <View style={styles.badge}>
          <Lock size={14} color={colors.evergreen} strokeWidth={2} />
          <AppText variant="caption" color="inkMuted">
            No bank connection needed
          </AppText>
        </View>
      </View>
      <TextField
        label="Email"
        value={form.email}
        onChangeText={(email) => setForm((f) => ({ ...f, email }))}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        placeholder="you@example.com"
        returnKeyType="next"
        error={errors.email}
      />
      <PasswordField
        isNew={false}
        placeholder="Your password"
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
        label="Forgot password?"
        onPress={resetPassword}
        style={styles.forgot}
      />
      <Button label="Log in" onPress={submit} loading={busy} />
      <SocialSignIn onError={(text) => setMessage(text ? { text, tone: 'error' } : null)} />
      <View style={styles.links}>
        <Button
          variant="secondary"
          label="Create an account"
          onPress={() => router.push('/sign-up')}
        />
        <Button variant="text" label="I have a code" onPress={() => router.push('/join')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm, marginTop: space.lg },
  badge: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  links: { gap: space.xs, marginTop: space.sm },
  forgot: { alignSelf: 'flex-end', paddingHorizontal: 0 },
});

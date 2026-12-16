import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, NavHeader, Screen, TextField } from '@/components';
import { friendlyAuthError, signUpWithEmail } from '@/lib/firebase';
import { space } from '@/theme';

import { PasswordField } from './PasswordField';
import { fieldErrors, signUpSchema, type FieldErrors } from './validation';

type Form = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
};

const EMPTY: Form = { firstName: '', lastName: '', email: '', password: '', confirmPassword: '' };

/** Mockup 2: Create account with name, email and password. Apple and Google are on Log in. */
export function SignUpScreen() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<Form>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (field: keyof Form) => (value: string) => setForm((f) => ({ ...f, [field]: value }));

  async function submit() {
    const parsed = signUpSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setFormError(null);
    setBusy(true);
    try {
      // Creating an account needs the internet, so this one is awaited.
      await signUpWithEmail(parsed.data);
      // The auth gate moves on to "Who is this budget for?" by itself.
    } catch (error) {
      setFormError(friendlyAuthError(error));
      setBusy(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          <Button label="Create account" onPress={submit} loading={busy} />
          <AppText variant="caption" color="inkMuted" align="center">
            By continuing you agree to the Terms and Privacy Policy.
          </AppText>
        </>
      }
    >
      <NavHeader left={{ label: 'Back', onPress: () => router.back() }} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          Create your account
        </AppText>
        <AppText color="inkMuted">
          Your data is saved to your account so you can use MonthFin on more than one phone.
        </AppText>
      </View>
      <View style={styles.names}>
        <View style={styles.name}>
          <TextField
            label="First name"
            value={form.firstName}
            onChangeText={set('firstName')}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            placeholder="Alex"
            maxLength={60}
            returnKeyType="next"
            error={errors.firstName}
          />
        </View>
        <View style={styles.name}>
          <TextField
            label="Last name"
            value={form.lastName}
            onChangeText={set('lastName')}
            autoCapitalize="words"
            autoComplete="family-name"
            textContentType="familyName"
            placeholder="Johnson"
            maxLength={60}
            returnKeyType="next"
            error={errors.lastName}
          />
        </View>
      </View>
      <TextField
        label="Email"
        value={form.email}
        onChangeText={set('email')}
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
        isNew
        value={form.password}
        onChangeText={set('password')}
        placeholder="At least 8 characters"
        returnKeyType="next"
        error={errors.password}
        hint="At least 8 characters, with a letter and a number."
      />
      <PasswordField
        isNew
        label="Confirm password"
        value={form.confirmPassword}
        onChangeText={set('confirmPassword')}
        placeholder="Type it again"
        onSubmitEditing={submit}
        error={errors.confirmPassword}
      />
      {formError ? (
        <AppText color="amberInk" accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}
      <Button
        variant="text"
        label="Already have an account? Log in"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  // Side by side, but each takes the full row when large text makes them too narrow.
  names: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  name: { flexGrow: 1, flexBasis: 140 },
});

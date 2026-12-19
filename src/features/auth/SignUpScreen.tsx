import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, NavHeader, Screen, TextField } from '@/components';
import { showDialog } from '@/lib/dialog';
import { friendlyAuthError, signUpWithEmail } from '@/lib/firebase';
import { useT } from '@/lib/i18n';
import { openPage, PRIVACY_URL, TERMS_URL } from '@/lib/links';
import { goBack } from '@/lib/navigation';
import { useSession } from '@/lib/session';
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
  const t = useT();
  const [form, setForm] = useState<Form>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<Form>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { whileSigningUp } = useSession();

  // "By continuing you agree to the {terms} and {privacy}." with the two names as links.
  const agreeParts = t('auth.agree').split(/\{terms\}|\{privacy\}/);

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
      const { emailSent } = await whileSigningUp(() => signUpWithEmail(parsed.data));
      setBusy(false);
      showDialog({
        tone: 'info',
        title: t('auth.createdTitle'),
        message: emailSent
          ? t('auth.createdSent', { email: parsed.data.email.trim() })
          : t('auth.createdNotSent'),
        confirm: { label: t('auth.backToLogIn'), onPress: () => goBack('/sign-in') },
      });
    } catch (error) {
      setFormError(friendlyAuthError(error));
      setBusy(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          <Button label={t('auth.signUpButton')} onPress={submit} loading={busy} />
          <AppText variant="caption" color="inkMuted" align="center">
            {agreeParts[0]}
            <AppText
              variant="caption"
              color="evergreen"
              accessibilityRole="link"
              onPress={() => openPage(TERMS_URL)}
              style={styles.link}
            >
              {t('auth.terms')}
            </AppText>
            {agreeParts[1]}
            <AppText
              variant="caption"
              color="evergreen"
              accessibilityRole="link"
              onPress={() => openPage(PRIVACY_URL)}
              style={styles.link}
            >
              {t('auth.privacy')}
            </AppText>
            {agreeParts[2]}
          </AppText>
        </>
      }
    >
      <NavHeader left={{ label: t('common.back'), onPress: () => router.back() }} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {t('auth.signUpTitle')}
        </AppText>
        <AppText color="inkMuted">{t('auth.signUpIntro')}</AppText>
      </View>
      <View style={styles.names}>
        <View style={styles.name}>
          <TextField
            label={t('auth.firstName')}
            value={form.firstName}
            onChangeText={set('firstName')}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            placeholder={t('auth.firstNameExample')}
            maxLength={60}
            returnKeyType="next"
            error={errors.firstName}
          />
        </View>
        <View style={styles.name}>
          <TextField
            label={t('auth.lastName')}
            value={form.lastName}
            onChangeText={set('lastName')}
            autoCapitalize="words"
            autoComplete="family-name"
            textContentType="familyName"
            placeholder={t('auth.lastNameExample')}
            maxLength={60}
            returnKeyType="next"
            error={errors.lastName}
          />
        </View>
      </View>
      <TextField
        label={t('auth.email')}
        value={form.email}
        onChangeText={set('email')}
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
        isNew
        value={form.password}
        onChangeText={set('password')}
        placeholder={t('auth.newPasswordExample')}
        returnKeyType="next"
        error={errors.password}
        hint={t('auth.passwordHint')}
      />
      <PasswordField
        isNew
        label={t('auth.confirmPassword')}
        value={form.confirmPassword}
        onChangeText={set('confirmPassword')}
        placeholder={t('auth.typeAgain')}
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
        label={t('auth.haveAccount')}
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
  link: { textDecorationLine: 'underline' },
});

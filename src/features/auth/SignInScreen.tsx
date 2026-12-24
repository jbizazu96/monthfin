import { router } from 'expo-router';
import { Lock, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FloatingFooterContext } from '@/components/Button';
import { AppText, Button, Card, Logo, Screen, TextField } from '@/components';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { friendlyAuthError, signInWithEmail } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useT } from '@/lib/i18n';
import { colors, radius, sizes, space } from '@/theme';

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
  const large = useLargeText();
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
    <Screen backdrop={<WashBackdrop color={colors.mintWash} />}>
      <Rise order={0} style={styles.intro}>
        <View style={styles.top}>
          <Logo size={44} />
          <LanguageToggle />
        </View>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <AppText variant="h1" color="white" accessibilityRole="header" style={styles.tagline}>
            {t('auth.tagline')}
          </AppText>
          <AppText variant="caption" color="onGreenMuted" style={styles.intro2}>
            {t('auth.intro')}
          </AppText>
          <View style={styles.badge}>
            <Lock size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
            <AppText variant="label" color="ink" style={styles.shrink}>
              {t('auth.noBank')}
            </AppText>
          </View>
        </Card>
      </Rise>
      <Rise order={1}>
        <Card style={styles.form}>
          <TextField
            label={t('auth.email')}
            value={form.email}
            onChangeText={(email) => setForm((f) => ({ ...f, email }))}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            hideLabel
            placeholder={t('auth.email')}
            returnKeyType="next"
            error={errors.email}
          />
          <PasswordField
            isNew={false}
            hideLabel
            placeholder={t('auth.password')}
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
        </Card>
      </Rise>
      <Rise order={2}>
        <SocialSignIn onError={(text) => setMessage(text ? { text, tone: 'error' } : null)} />
      </Rise>
      <Rise order={3}>
        {/* Kept on the first screen (Josue's rule), so new people see Create an account without scrolling. */}
        <Card tone="mint" style={styles.links}>
          <View style={styles.formTitle}>
            {large ? null : (
              <UserPlus
                size={sizes.iconSmall}
                color={colors.amberInk}
                strokeWidth={sizes.iconStroke}
              />
            )}
            <AppText variant="bodyStrong" style={styles.flex}>
              {t('auth.newHere')}
            </AppText>
          </View>
          <View style={styles.linkButtons}>
            <Button
              variant="secondary"
              label={t('auth.createAccount')}
              onPress={() => router.push('/sign-up')}
            />
            {/* Clear glass like the floating text buttons (Josue's request). */}
            <FloatingFooterContext.Provider value>
              <Button
                variant="text"
                label={t('auth.haveCode')}
                onPress={() => router.push('/join')}
                style={styles.codeGlass}
              />
            </FloatingFooterContext.Provider>
          </View>
        </Card>
      </Rise>
      <ForgotPasswordPopup
        visible={forgotOpen}
        initialEmail={form.email}
        onClose={() => setForgotOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.md },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  hero: { gap: space.xs + 2 },
  tagline: { fontSize: 28, lineHeight: 34 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm,
    marginTop: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
  },
  shrink: { flexShrink: 1 },
  form: { gap: space.sm },
  formTitle: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  links: { gap: space.sm, paddingVertical: space.md },
  linkButtons: { gap: space.sm },
  codeGlass: { borderWidth: 1, borderColor: colors.white },
  intro2: { lineHeight: 18 },
  forgot: { alignSelf: 'flex-end', paddingHorizontal: 0, marginVertical: -space.md },
});

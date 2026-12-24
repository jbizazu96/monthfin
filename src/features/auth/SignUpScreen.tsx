import { router } from 'expo-router';
import { KeyRound, ShieldCheck, User, UserPlus, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  NavHeader,
  RowIcon,
  Screen,
  TextField,
  type RowIconTint,
} from '@/components';
import { Rise } from '@/features/home/Rise';
import { OnboardingHero } from '@/features/onboarding/OnboardingHero';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { showDialog } from '@/lib/dialog';
import { friendlyAuthError, signUpWithEmail } from '@/lib/firebase';
import { useT } from '@/lib/i18n';
import { openPage, privacyUrl, termsUrl } from '@/lib/links';
import { goBack } from '@/lib/navigation';
import { useSession } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';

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
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={
        <>
          <Button label={t('auth.signUpButton')} onPress={submit} loading={busy} />
          {/* On white, so it reads over the page scrolling under the floating footer. */}
          <View style={styles.agree}>
            <AppText variant="caption" color="inkMuted" align="center">
              {agreeParts[0]}
              <AppText
                variant="caption"
                color="evergreen"
                accessibilityRole="link"
                onPress={() => openPage(termsUrl())}
                style={styles.link}
              >
                {t('auth.terms')}
              </AppText>
              {agreeParts[1]}
              <AppText
                variant="caption"
                color="evergreen"
                accessibilityRole="link"
                onPress={() => openPage(privacyUrl())}
                style={styles.link}
              >
                {t('auth.privacy')}
              </AppText>
              {agreeParts[2]}
            </AppText>
          </View>
        </>
      }
    >
      <NavHeader left={{ label: t('common.back'), onPress: () => router.back() }} />
      <Rise order={0}>
        <OnboardingHero icon={UserPlus} title={t('auth.signUpTitle')} intro={t('auth.signUpIntro')}>
          <View style={styles.perks}>
            <ShieldCheck
              size={sizes.iconSmall}
              color={colors.harvest}
              strokeWidth={sizes.iconStroke}
            />
            <AppText variant="caption" color="onGreenMuted" style={styles.flex}>
              {t('auth.signUpPerks')}
            </AppText>
          </View>
        </OnboardingHero>
      </Rise>
      <Rise order={1}>
        <Card style={styles.group}>
          <GroupTitle icon={User} tint="blue" title={t('auth.aboutYou')} />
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
        </Card>
      </Rise>
      <Rise order={2}>
        <Card style={styles.group}>
          <GroupTitle icon={KeyRound} tint="green" title={t('auth.loginDetails')} />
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
        </Card>
      </Rise>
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

/** A card's title with a round icon. */
function GroupTitle({ icon, tint, title }: { icon: LucideIcon; tint: RowIconTint; title: string }) {
  return (
    <View style={styles.groupTitle}>
      <RowIcon icon={icon} tint={tint} />
      <AppText variant="h2" style={styles.flex}>
        {title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  perks: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  group: { gap: space.lg },
  groupTitle: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  // Side by side, but each takes the full row when large text makes them too narrow.
  names: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  name: { flexGrow: 1, flexBasis: 140 },
  link: { textDecorationLine: 'underline' },
  agree: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
  },
});

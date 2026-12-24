import { KeyRound, Mail, ShieldCheck, User, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  ListRow,
  NavHeader,
  RowIcon,
  type RowIconTint,
  Screen,
  TextField,
} from '@/components';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { signInMethod, updateMyName, type SignInMethod } from '@/lib/firebase';
import { type TextKey, useT } from '@/lib/i18n';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, fonts, radius, sizes, space } from '@/theme';

import { ChangePasswordPopup } from './ChangePasswordPopup';

const METHOD_LABEL: Record<SignInMethod, TextKey> = {
  password: 'account.methodPassword',
  apple: 'account.methodApple',
  google: 'account.methodGoogle',
  other: 'account.methodEmail',
};

/**
 * Profile -> Your account: your name, your email and how you log in, and Change password.
 * The app's language has its own row in Profile (LanguageRow).
 */
export function AccountScreen() {
  const session = useHousehold();
  const t = useT();
  const savedFirst = session?.profile.name ?? '';
  const savedLast = session?.profile.lastName ?? '';
  const [first, setFirst] = useState(savedFirst);
  const [last, setLast] = useState(savedLast);
  const [error, setError] = useState<string | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const changed = first.trim() !== savedFirst || last.trim() !== savedLast;

  function save(): boolean {
    if (!session) return false;
    const firstName = first.trim();
    if (!firstName) {
      setError(t('account.addFirst'));
      return false;
    }
    if (firstName.length > 60 || last.trim().length > 60) {
      setError(t('account.tooLong'));
      return false;
    }
    setError(null);
    updateMyName(session.user.uid, session.household.id, firstName, last.trim());
    return true;
  }

  const allowLeaving = useUnsavedChanges(changed, save, { title: t('account.saveName') });

  function done() {
    if (changed && !save()) return;
    allowLeaving();
    goBack();
  }

  if (!session) return null;
  const method = signInMethod();
  const email = session.user.email ?? session.profile.email;

  // The name as it would be saved, so the card follows the boxes while typing.
  const shownName = [first.trim() || savedFirst, last.trim()].filter(Boolean).join(' ');
  const initial = (first.trim() || savedFirst).charAt(0).toUpperCase();

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      footer={<Button label={t('common.save')} onPress={done} />}
      floatFooter
    >
      <NavHeader
        title={t('account.title')}
        left={{ label: t('components.tabProfile'), onPress: () => goBack() }}
      />

      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.heroTop}>
            <View style={styles.avatar} importantForAccessibility="no-hide-descendants">
              <AppText color="ink" style={styles.initial}>
                {initial}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="h1" color="white">
                {shownName}
              </AppText>
              {email ? (
                <AppText variant="caption" color="onGreenMuted">
                  {email}
                </AppText>
              ) : null}
            </View>
          </View>
          <View style={styles.chip}>
            <ShieldCheck size={14} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            <AppText variant="label" color="evergreen">
              {t(METHOD_LABEL[method])}
            </AppText>
          </View>
        </Card>
      </Rise>

      <Rise order={1}>
        <Section icon={User} tint="green" title={t('account.yourName')}>
          <Card style={styles.fields}>
            <TextField
              label={t('account.firstName')}
              value={first}
              onChangeText={setFirst}
              autoCapitalize="words"
              autoComplete="given-name"
              textContentType="givenName"
              maxLength={60}
              error={error}
            />
            <TextField
              label={t('account.lastName')}
              value={last}
              onChangeText={setLast}
              autoCapitalize="words"
              autoComplete="family-name"
              textContentType="familyName"
              maxLength={60}
            />
            <AppText variant="caption" color="inkMuted">
              {t('account.nameNote')}
            </AppText>
          </Card>
        </Section>
      </Rise>

      <Rise order={2}>
        <Section icon={KeyRound} tint="blue" title={t('account.loggingIn')}>
          <Card flush>
            <ListRow
              left={<RowIcon icon={Mail} tint="blue" />}
              title={t('account.email')}
              value={email}
            />
            <ListRow
              divider
              left={<RowIcon icon={ShieldCheck} tint="teal" />}
              title={t('account.logInWith')}
              value={t(METHOD_LABEL[method])}
            />
            {method === 'password' ? (
              <ListRow
                divider
                left={<RowIcon icon={KeyRound} tint="amber" />}
                title={t('account.changePassword')}
                showChevron
                onPress={() => setPasswordOpen(true)}
              />
            ) : null}
          </Card>
          {method === 'apple' || method === 'google' ? (
            <AppText variant="caption" color="inkMuted">
              {t(method === 'apple' ? 'account.noPasswordApple' : 'account.noPasswordGoogle')}
            </AppText>
          ) : null}
        </Section>
      </Rise>

      <ChangePasswordPopup visible={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </Screen>
  );
}

/** A group with a title and a round icon. */
function Section({
  icon,
  tint,
  title,
  children,
}: {
  icon: LucideIcon;
  tint: RowIconTint;
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionTitle}>
        <RowIcon icon={icon} tint={tint} />
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  fields: { gap: space.md },
  hero: { gap: space.md },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontFamily: fonts.displaySemiBold, fontSize: 22 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
  },
  section: { gap: space.md },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});

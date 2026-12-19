import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  ListRow,
  NavHeader,
  OptionField,
  Screen,
  TextField,
} from '@/components';
import { signInMethod, updateMyLanguage, updateMyName, type SignInMethod } from '@/lib/firebase';
import { type TextKey, useLanguage, useT } from '@/lib/i18n';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { space } from '@/theme';

import { ChangePasswordPopup } from './ChangePasswordPopup';

const METHOD_LABEL: Record<SignInMethod, TextKey> = {
  password: 'account.methodPassword',
  apple: 'account.methodApple',
  google: 'account.methodGoogle',
  other: 'account.methodEmail',
};

type LanguageChoice = 'phone' | 'en' | 'fr';

/**
 * Profile -> Your account: your name, your email and how you log in, Change password, and the
 * app's language (saved right away, not with the name).
 */
export function AccountScreen() {
  const session = useHousehold();
  const t = useT();
  const language = useLanguage();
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

  return (
    <Screen footer={<Button label={t('common.save')} onPress={done} />}>
      <NavHeader
        title={t('account.title')}
        left={{ label: t('components.tabProfile'), onPress: () => goBack() }}
      />
      <View style={styles.fields}>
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
      </View>

      <Card flush>
        <ListRow title={t('account.email')} value={email} />
        <ListRow divider title={t('account.logInWith')} value={t(METHOD_LABEL[method])} />
        {method === 'password' ? (
          <ListRow
            divider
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

      <View style={styles.fields}>
        <OptionField<LanguageChoice>
          label={t('language.title')}
          value={session.profile.language ?? 'phone'}
          options={[
            { value: 'phone', label: t('language.phone') },
            { value: 'en', label: t('language.english') },
            { value: 'fr', label: t('language.french') },
          ]}
          onChange={(choice) =>
            updateMyLanguage(session.user.uid, choice === 'phone' ? null : choice)
          }
        />
        {session.profile.language ? null : (
          <AppText variant="caption" color="inkMuted">
            {t('language.phoneHint', {
              language: language === 'fr' ? t('language.french') : t('language.english'),
            })}
          </AppText>
        )}
      </View>

      <ChangePasswordPopup visible={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space.md },
});

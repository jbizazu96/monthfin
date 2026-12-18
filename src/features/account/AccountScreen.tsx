import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ListRow, NavHeader, Screen, TextField } from '@/components';
import { signInMethod, updateMyName, type SignInMethod } from '@/lib/firebase';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { space } from '@/theme';

import { ChangePasswordPopup } from './ChangePasswordPopup';

const METHOD_LABEL: Record<SignInMethod, string> = {
  password: 'Email and password',
  apple: 'Sign in with Apple',
  google: 'Google',
  other: 'Email',
};

/** Profile -> Your account: your name, your email and how you log in, and Change password. */
export function AccountScreen() {
  const session = useHousehold();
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
      setError('Add your first name.');
      return false;
    }
    if (firstName.length > 60 || last.trim().length > 60) {
      setError('That name is too long.');
      return false;
    }
    setError(null);
    updateMyName(session.user.uid, session.household.id, firstName, last.trim());
    return true;
  }

  const allowLeaving = useUnsavedChanges(changed, save, { title: 'Save your name?' });

  function done() {
    if (changed && !save()) return;
    allowLeaving();
    goBack();
  }

  if (!session) return null;
  const method = signInMethod();
  const email = session.user.email ?? session.profile.email;

  return (
    <Screen footer={<Button label="Save" onPress={done} />}>
      <NavHeader title="Your account" left={{ label: 'Profile', onPress: () => goBack() }} />
      <View style={styles.fields}>
        <TextField
          label="First name"
          value={first}
          onChangeText={setFirst}
          autoCapitalize="words"
          autoComplete="given-name"
          textContentType="givenName"
          maxLength={60}
          error={error}
        />
        <TextField
          label="Last name"
          value={last}
          onChangeText={setLast}
          autoCapitalize="words"
          autoComplete="family-name"
          textContentType="familyName"
          maxLength={60}
        />
        <AppText variant="caption" color="inkMuted">
          Your household sees your first name on the entries you log.
        </AppText>
      </View>

      <Card flush>
        <ListRow title="Email" value={email} />
        <ListRow divider title="Log in with" value={METHOD_LABEL[method]} />
        {method === 'password' ? (
          <ListRow
            divider
            title="Change password"
            showChevron
            onPress={() => setPasswordOpen(true)}
          />
        ) : null}
      </Card>
      {method === 'apple' || method === 'google' ? (
        <AppText variant="caption" color="inkMuted">
          You log in with {method === 'apple' ? 'Apple' : 'Google'}, so there’s no MonthFin password
          to change.
        </AppText>
      ) : null}

      <ChangePasswordPopup visible={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space.md },
});

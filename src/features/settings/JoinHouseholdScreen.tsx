import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Logo, NavHeader, Screen, TextField } from '@/components';
import { FunctionError, joinHousehold } from '@/lib/firebase';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { goBack } from '@/lib/navigation';
import { useSession } from '@/lib/session';
import { colors, sizes, space } from '@/theme';

import { CodeBoxes } from './CodeBoxes';
import { CODE_LENGTH } from './logic';

const SHARED = [
  'Monthly budget and spending',
  'Debts, savings and goals',
  'Bills, each with its own reminders',
];

/**
 * Mockup 29: join a partner's household with their invite code (partner's phone). Shown
 * instead of creating a household. Once joined, the app moves to Home by itself.
 */
export function JoinHouseholdScreen() {
  const { profile } = useSession();
  const [code, setCode] = useState('');
  const [name, setName] = useState(profile?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = !busy && code.length > 0;
  // Leaving with a code typed asks first; "YES" tries to join.
  useUnsavedChanges(
    dirty,
    () => {
      join();
      return false;
    },
    { title: 'Join this household?', message: 'You typed a code. Do you want to join now?' },
  );

  async function join() {
    if (code.length !== CODE_LENGTH) {
      setError('Enter all 6 letters and numbers of the code from the invite.');
      return;
    }
    if (!name.trim()) {
      setError('Add your first name, so entries show who added them.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await joinHousehold(code, name.trim());
      // The session sees the new household and opens Home; nothing else to do here.
    } catch (e) {
      setBusy(false);
      setError(e instanceof FunctionError ? e.message : 'Something went wrong. Please try again.');
    }
  }

  return (
    <Screen footer={<Button label="Join household" onPress={join} loading={busy} />}>
      <NavHeader left={{ label: 'Back', onPress: () => goBack('/household') }} />
      <Logo size={56} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          Join a household
        </AppText>
        <AppText color="inkMuted">
          Enter the code from the invite. You’ll see the same budget, bills and goals.
        </AppText>
      </View>

      <View style={styles.codeField}>
        <AppText variant="label" color="inkMuted">
          Invite code
        </AppText>
        <CodeBoxes
          autoFocus
          value={code}
          onChange={(typed) => {
            setCode(typed);
            setError(null);
          }}
          error={error !== null && code.length !== CODE_LENGTH}
        />
        <AppText variant="caption" color="inkMuted">
          6 letters and numbers, like 7KQ2PX.
        </AppText>
      </View>

      <Card style={styles.share}>
        <AppText variant="bodyStrong">What you’ll share</AppText>
        {SHARED.map((line) => (
          <View key={line} style={styles.shareLine}>
            <Check size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            <AppText style={styles.flex}>{line}</AppText>
          </View>
        ))}
      </Card>

      <TextField
        label="Your name"
        placeholder="First name"
        value={name}
        error={error === 'Add your first name, so entries show who added them.'}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
        autoCapitalize="words"
        autoComplete="given-name"
        maxLength={40}
      />
      {error ? (
        <AppText color="overInk" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  codeField: { gap: space.xs + 2 },
  flex: { flex: 1 },
  share: { gap: space.md },
  shareLine: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});

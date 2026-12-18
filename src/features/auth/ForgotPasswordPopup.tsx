import { KeyRound, MailCheck } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, TextField } from '@/components';
import { sendPasswordReset } from '@/lib/firebase';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import { emailSchema } from './validation';

/**
 * "Forgot password?" on Log in: a popup in the same style as MonthFin's other popups, with a
 * box for the email and Send. Then it says the link is on its way, whether or not the email has
 * an account, so nobody can use it to find out who has one.
 */
export function ForgotPasswordPopup({
  visible,
  initialEmail,
  onClose,
}: {
  visible: boolean;
  /** What they already typed on Log in. */
  initialEmail: string;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {/* A new form each time it opens, starting from the email typed on Log in. */}
      {visible ? <ResetForm initialEmail={initialEmail} onClose={onClose} /> : null}
    </Modal>
  );
}

function ResetForm({ initialEmail, onClose }: { initialEmail: string; onClose: () => void }) {
  const [email, setEmail] = useState(initialEmail.trim());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function send() {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError('Enter the email you use for MonthFin.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await sendPasswordReset(parsed.data);
    } catch {
      // Same answer either way, so nobody can use this to find out which emails have accounts.
    }
    setBusy(false);
    setSentTo(parsed.data);
  }

  const Icon = sentTo ? MailCheck : KeyRound;
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={onClose} />
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.icon}>
            <Icon size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          </View>
          {sentTo ? (
            <>
              <AppText variant="h2" align="center" accessibilityRole="header">
                Check your email
              </AppText>
              <AppText color="inkMuted" align="center" accessibilityLiveRegion="polite">
                If {sentTo} has a MonthFin account, a link to pick a new password is on its way. It
                can take a minute; check your spam folder too.
              </AppText>
              <View style={styles.buttons}>
                <Button label="OK" onPress={onClose} />
              </View>
            </>
          ) : (
            <>
              <AppText variant="h2" align="center" accessibilityRole="header">
                Forgot your password?
              </AppText>
              <AppText color="inkMuted" align="center">
                Enter your email and we’ll send you a link to pick a new one.
              </AppText>
              <TextField
                label="Email"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                placeholder="you@example.com"
                returnKeyType="send"
                onSubmitEditing={send}
                autoFocus={!initialEmail.trim()}
                error={error}
              />
              <View style={styles.buttons}>
                <Button label="Send" onPress={send} loading={busy} />
                <Button label="Cancel" variant="secondary" onPress={onClose} />
              </View>
            </>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrim: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: screenPadding,
    backgroundColor: colors.scrim,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: space.xxl,
    gap: space.md,
  },
  icon: {
    alignSelf: 'center',
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.mintWash,
  },
  buttons: { gap: space.sm, marginTop: space.sm },
});

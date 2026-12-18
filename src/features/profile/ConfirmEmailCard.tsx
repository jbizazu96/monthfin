import { MailCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card } from '@/components';
import { showNotice } from '@/lib/dialog';
import { FunctionError, needsEmailConfirm, sendVerifyEmail } from '@/lib/firebase';
import { colors, sizes, space } from '@/theme';

/**
 * Profile: shown only while an email-and-password account hasn't confirmed its address (the
 * "Confirm your email" email from sign-up). Payday emails go only to confirmed addresses, so it
 * offers to send the email again.
 */
export function ConfirmEmailCard({ email }: { email: string }) {
  const [needed, setNeeded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    needsEmailConfirm()
      .then((answer) => {
        if (live) setNeeded(answer);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  if (!needed) return null;

  async function sendAgain() {
    setBusy(true);
    try {
      // They may have tapped the link already: then there's nothing to send.
      if (!(await needsEmailConfirm())) {
        setNeeded(false);
        showNotice({ title: 'Email confirmed', message: 'Thanks, your email is confirmed.' });
        return;
      }
      await sendVerifyEmail();
      showNotice({
        title: 'Check your inbox',
        message: `We sent a link to ${email}. It can take a minute to arrive.`,
      });
    } catch (e) {
      showNotice({
        tone: 'warning',
        title: 'Couldn’t send it',
        message: e instanceof FunctionError ? e.message : 'Please try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card tone="mint" style={styles.card}>
      <View style={styles.top}>
        <MailCheck size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        <AppText variant="bodyStrong" style={styles.flex}>
          Confirm your email
        </AppText>
      </View>
      <AppText color="inkMuted">
        Tap the link we sent to {email}. Then we can send you payday emails.
      </AppText>
      <Button variant="secondary" label="Send the email again" onPress={sendAgain} loading={busy} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});

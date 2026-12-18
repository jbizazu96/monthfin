import { MailCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { AppText, Button, Screen } from '@/components';
import { FunctionError, sendVerifyEmail, signOutUser } from '@/lib/firebase';
import { useSession } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';

type Message = { text: string; tone: 'info' | 'error' };

/**
 * Shown instead of the app while an email-and-password account hasn't confirmed its email
 * (the session status is 'needsEmail'). The email from sign-up holds a link; after tapping it,
 * coming back to the app (or "I've confirmed my email") lets them in.
 */
export function VerifyEmailScreen() {
  const { user, recheckEmail } = useSession();
  const email = user?.email ?? 'your email';
  const [message, setMessage] = useState<Message | null>(null);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);

  // Check again when the app comes back (from the email app or the browser), and once on open
  // in case the link was tapped while the app was closed.
  useEffect(() => {
    recheckEmail().catch(() => undefined);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') recheckEmail().catch(() => undefined);
    });
    return () => subscription.remove();
  }, [recheckEmail]);

  async function checkNow() {
    setChecking(true);
    setMessage(null);
    const confirmed = await recheckEmail().catch(() => false);
    if (!confirmed) {
      setMessage({
        tone: 'error',
        text: 'We don’t see it confirmed yet. Tap the link in the email, then try again.',
      });
    }
    setChecking(false);
  }

  async function sendAgain() {
    setSending(true);
    setMessage(null);
    try {
      const { sent } = await sendVerifyEmail();
      if (!sent) {
        // Already confirmed: the server had nothing to send.
        await recheckEmail();
        return;
      }
      setMessage({
        tone: 'info',
        text: `A new link is on its way to ${email}. It can take a minute; check your spam folder too.`,
      });
    } catch (e) {
      setMessage({
        tone: 'error',
        text: e instanceof FunctionError ? e.message : 'We couldn’t send it. Please try again.',
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen>
      <View style={styles.intro}>
        <View style={styles.icon}>
          <MailCheck size={32} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
        </View>
        <AppText variant="h1" accessibilityRole="header">
          Check your email
        </AppText>
        <AppText color="inkMuted">
          We sent a link to <AppText variant="bodyStrong">{email}</AppText>. Tap it to confirm your
          email, then come back here.
        </AppText>
        <AppText color="inkMuted">
          You can start using MonthFin once your email is confirmed. This keeps your account safe
          and makes sure you can reset your password if you ever forget it.
        </AppText>
      </View>
      {message ? (
        <AppText
          color={message.tone === 'error' ? 'amberInk' : 'evergreen'}
          accessibilityLiveRegion="polite"
        >
          {message.text}
        </AppText>
      ) : null}
      <View style={styles.actions}>
        <Button label="I’ve confirmed my email" onPress={checkNow} loading={checking} />
        <Button
          variant="secondary"
          label="Send a new email"
          onPress={sendAgain}
          loading={sending}
        />
        <Button
          variant="text"
          label="Use a different account"
          onPress={() => signOutUser().catch(() => undefined)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.md, marginTop: space.xxl },
  icon: {
    width: 64,
    height: 64,
    borderRadius: radius.xl,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { gap: space.sm, marginTop: space.sm },
});

import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components';
import {
  CANCELLED,
  friendlyAuthError,
  isAppleSignInAvailable,
  signInWithApple,
  signInWithGoogle,
  type SocialResult,
} from '@/lib/firebase';
import { useT } from '@/lib/i18n';
import { colors, radius, sizes, space } from '@/theme';

import { AppleMark } from './AppleMark';
import { GoogleMark } from './GoogleMark';

type Provider = 'apple' | 'google';

interface Props {
  onError: (message: string | null) => void;
}

/**
 * "or continue with", then Google and Apple side by side as logo buttons (Log in screen).
 * Apple shows on iPhone only. On success the auth gate moves on by itself.
 */
export function SocialSignIn({ onError }: Props) {
  const t = useT();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [busy, setBusy] = useState<Provider | null>(null);

  useEffect(() => {
    isAppleSignInAvailable()
      .then(setAppleAvailable)
      .catch(() => setAppleAvailable(false));
  }, []);

  async function run(provider: Provider, signIn: () => Promise<SocialResult>) {
    if (busy) return;
    onError(null);
    setBusy(provider);
    try {
      const result = await signIn();
      // Cancelled: they closed the sheet. Stay here quietly.
      if (result === CANCELLED) setBusy(null);
    } catch (error) {
      onError(friendlyAuthError(error));
      setBusy(null);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.orRow}>
        <View style={styles.line} />
        <AppText variant="caption" color="inkMuted">
          {t('auth.orContinue')}
        </AppText>
        <View style={styles.line} />
      </View>
      <View style={styles.buttons}>
        <LogoButton
          label={t('auth.google')}
          busy={busy === 'google'}
          disabled={busy !== null}
          onPress={() => run('google', signInWithGoogle)}
        >
          <GoogleMark size={22} />
        </LogoButton>
        {appleAvailable ? (
          <LogoButton
            label={t('auth.apple')}
            busy={busy === 'apple'}
            disabled={busy !== null}
            onPress={() => run('apple', signInWithApple)}
          >
            <AppleMark size={24} />
          </LogoButton>
        ) : null}
      </View>
    </View>
  );
}

interface LogoButtonProps {
  label: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
  children: ReactNode;
}

function LogoButton({ label, busy, disabled, onPress, children }: LogoButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.logoButton, pressed && styles.pressed]}
    >
      {busy ? <ActivityIndicator color={colors.inkMuted} /> : children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.lg },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  buttons: { flexDirection: 'row', gap: space.md },
  logoButton: {
    flex: 1,
    height: sizes.buttonHeight,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: colors.linen },
});

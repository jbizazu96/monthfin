import { Check, Ticket } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, NavHeader, Screen, TextField } from '@/components';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { FunctionError, joinHousehold } from '@/lib/firebase';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { goBack } from '@/lib/navigation';
import { takePendingInvite } from '@/lib/pendingInvite';
import { useSession } from '@/lib/session';
import { colors, sizes, space } from '@/theme';

import { OnboardingHero } from '@/features/onboarding/OnboardingHero';
import { CodeBoxes } from './CodeBoxes';
import { CODE_LENGTH } from './logic';
import { t, useT, type TextKey } from '@/lib/i18n';

const SHARED: TextKey[] = ['join.shared1', 'join.shared2', 'join.shared3'];

/**
 * Mockup 29: join a partner's household with their invite code (partner's phone). Shown
 * instead of creating a household. Once joined, the app moves to Home by itself.
 */
export function JoinHouseholdScreen() {
  useT();
  const { profile } = useSession();
  // From a monthfin.app/join link: the code is typed in already.
  const [code, setCode] = useState(() => takePendingInvite() ?? '');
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
    { title: t('join.askTitle'), message: t('join.askBody') },
  );

  async function join() {
    if (code.length !== CODE_LENGTH) {
      setError(t('join.codeMissing'));
      return;
    }
    if (!name.trim()) {
      setError(t('join.nameMissing'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await joinHousehold(code, name.trim());
      // The session sees the new household and opens Home; nothing else to do here.
    } catch (e) {
      setBusy(false);
      setError(e instanceof FunctionError ? e.message : t('invite.wentWrong'));
    }
  }

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={<Button label={t('join.button')} onPress={join} loading={busy} />}
    >
      <NavHeader left={{ label: t('common.back'), onPress: () => goBack('/household') }} />
      <Rise order={0}>
        <OnboardingHero icon={Ticket} title={t('join.title')} intro={t('join.intro')} />
      </Rise>
      <Rise order={1} style={styles.body}>
        <View style={styles.codeField}>
          <AppText variant="label" color="inkMuted">
            {t('join.code')}
          </AppText>
          <CodeBoxes
            autoFocus={code.length === 0}
            value={code}
            onChange={(typed) => {
              setCode(typed);
              setError(null);
            }}
            error={error !== null && code.length !== CODE_LENGTH}
          />
          <AppText variant="caption" color="inkMuted">
            {t('join.codeExample')}
          </AppText>
        </View>

        <Card style={styles.share}>
          <AppText variant="bodyStrong">{t('join.share')}</AppText>
          {SHARED.map((line) => (
            <View key={line} style={styles.shareLine}>
              <Check
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
              <AppText style={styles.flex}>{t(line)}</AppText>
            </View>
          ))}
        </Card>

        <TextField
          label={t('join.name')}
          placeholder={t('join.firstName')}
          value={name}
          error={error === t('join.nameMissing')}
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
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  codeField: { gap: space.xs + 2 },
  flex: { flex: 1 },
  share: { gap: space.md },
  shareLine: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});

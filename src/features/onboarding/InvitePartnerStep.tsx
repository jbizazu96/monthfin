import { Check, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Screen } from '@/components';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { sendPartnerInvite } from '@/features/settings/sendPartnerInvite';
import { t, useT, type TextKey } from '@/lib/i18n';
import { colors, sizes, space } from '@/theme';

import { OnboardingHero } from './OnboardingHero';

const POINTS: TextKey[] = ['invite.partnerPoint1', 'invite.partnerPoint2', 'invite.partnerPoint3'];

/**
 * After a Couple household starts Pro Couple on All set (Josue's request): invite the partner
 * named in onboarding right away. "Send invite" makes the one-time code and opens the share
 * menu with the monthfin.app/join link; once shared, or with "Not now", MonthFin saves the
 * budget and opens Home (`onDone`).
 */
export function InvitePartnerStep({
  fromName,
  partnerName,
  onDone,
}: {
  fromName: string;
  partnerName: string;
  /** sent: the share menu was used (Home then says "Invite sent"). */
  onDone: (sent: boolean) => void;
}) {
  useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = partnerName.trim() || t('invite.partnerFallback');

  function send() {
    setBusy(true);
    setError(null);
    sendPartnerInvite(fromName)
      .then((shared) => {
        setBusy(false);
        if (shared) onDone(true);
      })
      .catch((e: unknown) => {
        setBusy(false);
        setError(e instanceof Error ? e.message : t('invite.couldntMake'));
      });
  }

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={
        <View style={styles.footer}>
          <Button label={t('invite.partnerSend', { name })} onPress={send} loading={busy} />
          <Button
            variant="text"
            label={t('cards.notNow')}
            onPress={() => onDone(false)}
            disabled={busy}
          />
        </View>
      }
    >
      <Rise order={0}>
        <OnboardingHero
          icon={UserPlus}
          title={t('invite.partnerTitle', { name })}
          intro={t('invite.partnerIntro')}
        />
      </Rise>
      <Rise order={1}>
        <Card style={styles.points}>
          {POINTS.map((point) => (
            <View key={point} style={styles.point}>
              <Check
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
              <AppText style={styles.flex}>{t(point)}</AppText>
            </View>
          ))}
        </Card>
      </Rise>
      {error ? (
        <Card tone="amber">
          <AppText accessibilityLiveRegion="polite">{error}</AppText>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space.sm },
  points: { gap: space.md },
  point: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});

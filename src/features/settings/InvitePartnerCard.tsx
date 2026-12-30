import { UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, RowIcon } from '@/components';
import { useProAccess } from '@/features/pro/useProAccess';
import { hidePartnerInvite, usePartnerInviteHidden } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import { t, useT } from '@/lib/i18n';
import { useHousehold } from '@/lib/session';
import { showToast } from '@/lib/toast';
import { space } from '@/theme';

import { AFTER_SEND_DAYS, hideUntil, NOT_NOW_DAYS, showPartnerInvite } from './partnerInvite';
import { sendPartnerInvite } from './sendPartnerInvite';

/**
 * On Home (Josue's request): "Invite <partner>" while the owner of a Couple budget with Pro
 * Couple is still alone in it. Send invite shares the monthfin.app/join link (then the card
 * rests for the code's 48 hours); Not now hides it for a week.
 */
export function InvitePartnerCard() {
  useT();
  const session = useHousehold();
  const access = useProAccess();
  const today = useToday();
  const hidden = usePartnerInviteHidden(session?.user.uid ?? '');
  const large = useLargeText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!session || !access || hidden === undefined) return null;

  const { household, user, profile } = session;
  const show = showPartnerInvite({
    isOwner: household.ownerId === user.uid,
    audience: household.audience,
    memberCount: household.memberIds.length,
    couplePaid: access.plan === 'couple' && access.via === 'own',
    hiddenUntil: hidden,
    today,
  });
  if (!show) return null;
  const name = household.partnerName.trim() || t('invite.partnerFallback');

  function send() {
    setBusy(true);
    setError(null);
    sendPartnerInvite(profile.name)
      .then((shared) => {
        setBusy(false);
        if (!shared) return;
        void hidePartnerInvite(user.uid, hideUntil(today, AFTER_SEND_DAYS));
        showToast(t('invite.sentTitle'), t('invite.sentBody'));
      })
      .catch((e: unknown) => {
        setBusy(false);
        setError(e instanceof Error ? e.message : t('invite.couldntMake'));
      });
  }

  return (
    <Card tone="mint" style={styles.card}>
      <View style={styles.top}>
        {large ? null : <RowIcon icon={UserPlus} tint="green" />}
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          {t('invite.partnerCardTitle', { name })}
        </AppText>
      </View>
      <AppText>{t('invite.partnerCardBody')}</AppText>
      {error ? (
        <AppText color="amberInk" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <View style={large ? styles.buttonsStacked : styles.buttons}>
        <Button
          label={t('invite.partnerCardSend')}
          onPress={send}
          loading={busy}
          style={large ? undefined : styles.flex}
        />
        <Button
          variant="text"
          label={t('cards.notNow')}
          disabled={busy}
          onPress={() => void hidePartnerInvite(user.uid, hideUntil(today, NOT_NOW_DAYS))}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  buttonsStacked: { gap: space.sm },
});

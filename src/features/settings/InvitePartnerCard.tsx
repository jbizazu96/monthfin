import { UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, RowIcon } from '@/components';
import { useAskFirst } from '@/features/home/asks/useAskFirst';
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
 * Couple is still alone in it: a popup first, this card after "Later". Send invite shares the monthfin.app/join link (then the card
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
  const household = session?.household;
  const uid = session?.user.uid ?? '';
  const offer =
    !!household &&
    !!access &&
    hidden !== undefined &&
    showPartnerInvite({
      isOwner: household.ownerId === uid,
      audience: household.audience,
      memberCount: household.memberIds.length,
      couplePaid: access.plan === 'couple' && access.via === 'own',
      hiddenUntil: hidden,
      today,
    });
  const name = household?.partnerName.trim() || t('invite.partnerFallback');
  // Asked in a popup first; the card is for later (and shows when the invite can't be sent).
  const showCard = useAskFirst(
    uid,
    offer
      ? {
          kind: 'invite',
          key: 'invite',
          title: t('invite.partnerCardTitle', { name }),
          message: t('invite.partnerCardBody'),
          confirmLabel: t('invite.partnerCardSend'),
          onConfirm: send,
        }
      : null,
  );

  function send() {
    if (!session) return;
    setBusy(true);
    setError(null);
    sendPartnerInvite(session.profile.name)
      .then((shared) => {
        setBusy(false);
        if (!shared) return;
        void hidePartnerInvite(uid, hideUntil(today, AFTER_SEND_DAYS));
        showToast(t('invite.sentTitle'), t('invite.sentBody'));
      })
      .catch((e: unknown) => {
        setBusy(false);
        setError(e instanceof Error ? e.message : t('invite.couldntMake'));
      });
  }

  if (!offer || !showCard) return null;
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
          onPress={() => void hidePartnerInvite(uid, hideUntil(today, NOT_NOW_DAYS))}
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

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AppText, Button, Card } from '@/components';
import { useOwnSubscription } from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { openManageSubscriptions } from '@/lib/purchases';
import { useHousehold } from '@/lib/session';
import { space } from '@/theme';

import { proNotice } from './logic';
import { ProSheet } from './ProSheet';
import { useProAccess } from './useProAccess';
import { useT } from '@/lib/i18n';

/**
 * On Home, only when MonthFin Pro needs attention: a Couple plan that ended (the partner keeps
 * it a few days; the owner can renew), or a partner paying twice. Calm wording, amber card.
 */
export function ProNoticeCard() {
  useT();
  const session = useHousehold();
  const access = useProAccess();
  const own = useOwnSubscription(session?.user.uid ?? '');
  const today = useToday();
  const [renewing, setRenewing] = useState(false);
  if (!session || !access || own === undefined) return null;

  const { household, user } = session;
  const nameOf = (id: string | undefined) => (id ? (household.members[id]?.name ?? '') : '');
  const notice = proNotice({
    uid: user.uid,
    access,
    own,
    couple: household.couple,
    today,
    ownerName: nameOf(household.couple?.ownerId ?? household.ownerId),
    partnerName: nameOf(household.memberIds.find((id) => id !== user.uid)),
  });
  if (!notice) return null;

  function act() {
    if (!notice) return;
    if (notice.action.kind === 'manage') openManageSubscriptions();
    else if (notice.action.kind === 'renew') setRenewing(true);
    else router.push('/plan');
  }

  return (
    <Card tone="amber" style={styles.card}>
      <AppText variant="h2" accessibilityRole="header">
        {notice.title}
      </AppText>
      <AppText>{notice.message}</AppText>
      <Button variant="secondary" label={notice.action.label} onPress={act} />
      <ProSheet visible={renewing} reason={{ kind: 'couple' }} onClose={() => setRenewing(false)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
});

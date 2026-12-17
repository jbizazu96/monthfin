import { Send } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ListRow, NavHeader, Screen } from '@/components';
import { createInvite, FunctionError, type Invite } from '@/lib/firebase';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, fonts, radius, sizes, space } from '@/theme';

import { codeLabel, inviteMessage, inviteTimeLeft } from './logic';

/**
 * Mockup 28: Invite partner. Opening the page asks the server for a code (an existing
 * one is reused while it has more than a day left). The partner types it on their phone
 * under "I have an invite code".
 */
export function InviteScreen() {
  const session = useHousehold();
  const [invite, setInvite] = useState<Invite | null>(null);
  // When the code arrived, for "Works for N more hours" (render must not read the clock).
  const [receivedAt, setReceivedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Only the answer sets state (not the start), so this can run from the effect below.
  const request = useCallback(() => {
    createInvite()
      .then((answer) => {
        setReceivedAt(Date.now());
        setInvite(answer);
      })
      .catch((e: unknown) =>
        setError(
          e instanceof FunctionError ? e.message : 'We couldn’t make a code. Please try again.',
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(request, [request]);

  function retry() {
    setLoading(true);
    setError(null);
    request();
  }

  if (!session) return null;
  const { profile, household } = session;
  const members = household.memberIds.map((uid) => ({
    uid,
    name: household.members[uid]?.name ?? 'Member',
    owner: uid === household.ownerId,
  }));

  function send() {
    if (!invite) return;
    Share.share({ message: inviteMessage(profile.name, invite.code) }).catch(() => undefined);
  }

  return (
    <Screen
      footer={
        <Button
          label="Send invite"
          icon={<Send size={sizes.iconSmall} color={colors.white} strokeWidth={sizes.iconStroke} />}
          onPress={send}
          disabled={!invite}
          accessibilityHint="Opens the share sheet to send the code by text, email or another app"
        />
      }
    >
      <NavHeader left={{ label: 'Profile', onPress: () => goBack() }} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          Add your partner to the household
        </AppText>
        <AppText color="inkMuted">
          You’ll share one budget, and each of you logs from your own phone. Every entry shows who
          added it.
        </AppText>
      </View>

      <Card tone="mint" style={styles.codeCard}>
        <AppText variant="label" color="inkMuted">
          Invite code
        </AppText>
        {invite ? (
          <>
            <AppText
              style={styles.code}
              selectable
              accessibilityLabel={`Invite code ${codeLabel(invite.code).split('').join(' ')}`}
            >
              {codeLabel(invite.code)}
            </AppText>
            <AppText variant="caption" color="inkMuted">
              {inviteTimeLeft(invite.expiresAt, receivedAt)}
            </AppText>
          </>
        ) : loading ? (
          <AppText color="inkMuted">Making a code…</AppText>
        ) : (
          <>
            <AppText color="amberInk" accessibilityLiveRegion="polite">
              {error}
            </AppText>
            <Button variant="secondary" label="Try again" onPress={retry} />
          </>
        )}
      </Card>

      <AppText variant="h2" accessibilityRole="header">
        In this household
      </AppText>
      <Card flush>
        {members.map((member, index) => (
          <ListRow
            key={member.uid}
            divider={index > 0}
            title={member.uid === session.user.uid ? `${member.name} (you)` : member.name}
            value={member.owner ? 'Owner' : 'Member'}
            left={
              <View
                style={styles.avatar}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <AppText color="white" style={styles.initial}>
                  {(member.name[0] ?? '?').toUpperCase()}
                </AppText>
              </View>
            }
          />
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  codeCard: { gap: space.sm, alignItems: 'flex-start' },
  code: { fontFamily: fonts.displaySemiBold, fontSize: 34, letterSpacing: 2 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontFamily: fonts.displaySemiBold, fontSize: 16 },
});

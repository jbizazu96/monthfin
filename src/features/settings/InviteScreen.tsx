import { Send } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ListRow, NavHeader, Screen } from '@/components';
import { ProSheet, useProAccess } from '@/features/pro';
import { SUBSCRIPTIONS_LIVE } from '@/lib/plans';
import { createInvite, FunctionError, removeMember, type Invite } from '@/lib/firebase';
import { confirmDanger, showNotice } from '@/lib/dialog';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, fonts, radius, sizes, space } from '@/theme';

import { BlurredCode } from './BlurredCode';
import { PlanSheet } from './PlanSheet';
import {
  fullMessage,
  fullTitle,
  inviteMessage,
  inviteState,
  inviteTimeLeft,
  planLine,
} from './logic';

/**
 * Mockup 28: Invite partner. Only the owner (who set up the household) gets a code, and only
 * while there's room: a couple is 2 people, so once both are in the code is blurred with a
 * note. Opening the page asks the server for a code (an existing one is reused while it has
 * more than a day left). The owner can remove members here; nobody can remove the owner.
 */
export function InviteScreen() {
  const session = useHousehold();
  const access = useProAccess();
  // With MonthFin Pro live, inviting needs the owner's own Couple plan.
  const couplePaid = SUBSCRIPTIONS_LIVE ? access?.plan === 'couple' && access.via === 'own' : null;
  const state = session
    ? inviteState(session.household, session.user.uid, couplePaid)
    : 'not-owner';
  const [coupleSheet, setCoupleSheet] = useState(false);
  const [invite, setInvite] = useState<Invite | null>(null);
  // When the code arrived, for "Works for N more hours" (render must not read the clock).
  const [receivedAt, setReceivedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // "Kerene was removed", under the list after the owner removes someone.
  const [removedName, setRemovedName] = useState<string | null>(null);
  const [planSheet, setPlanSheet] = useState(false);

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
      );
  }, []);

  // Ask for a code when there's room (also after removing someone frees a place).
  useEffect(() => {
    if (state === 'code') request();
  }, [state, request]);

  function retry() {
    setError(null);
    request();
  }

  if (!session) return null;
  const { user, profile, household } = session;
  const isOwner = household.ownerId === user.uid;
  const ownerName = household.members[household.ownerId]?.name ?? 'The owner';
  const members = household.memberIds.map((uid) => ({
    uid,
    name: household.members[uid]?.name ?? 'Member',
    owner: uid === household.ownerId,
  }));
  const shownCode = state === 'code' ? invite : null;

  function send() {
    if (!shownCode) return;
    Share.share({ message: inviteMessage(profile.name, shownCode.code) }).catch(() => undefined);
  }

  function askToRemove(member: { uid: string; name: string }) {
    confirmDanger({
      title: `Remove ${member.name}?`,
      message: `${member.name} won’t see this budget anymore. Entries they logged stay here.`,
      confirmLabel: 'Remove',
      onConfirm: () => {
        setRemovedName(null);
        removeMember(member.uid)
          .then(() => setRemovedName(member.name))
          .catch((e: unknown) =>
            showNotice({
              tone: 'warning',
              title: 'Couldn’t remove them',
              message:
                e instanceof FunctionError ? e.message : 'Something went wrong. Please try again.',
            }),
          );
      },
    });
  }

  return (
    <Screen
      footer={
        state === 'code' ? (
          <Button
            label="Send invite"
            icon={
              <Send size={sizes.iconSmall} color={colors.white} strokeWidth={sizes.iconStroke} />
            }
            onPress={send}
            disabled={!shownCode}
            accessibilityHint="Opens the share sheet to send the code by text, email or another app"
          />
        ) : undefined
      }
    >
      <NavHeader left={{ label: 'Profile', onPress: () => goBack() }} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          {state === 'code' ? 'Add your partner to the household' : 'Your household'}
        </AppText>
        <AppText color="inkMuted">
          You share one budget, and each of you logs from your own phone. Every entry shows who
          added it.
        </AppText>
      </View>

      <Card flush>
        <ListRow
          title="Household type"
          value={planLine(household.audience, household.memberIds.length)}
          // Only the owner changes the plan (Josue's rule).
          showChevron={isOwner}
          onPress={isOwner ? () => setPlanSheet(true) : undefined}
          accessibilityLabel={
            isOwner
              ? `Household type: ${planLine(household.audience, household.memberIds.length)}. Change plan`
              : undefined
          }
        />
      </Card>
      {isOwner ? (
        <PlanSheet
          visible={planSheet}
          onClose={() => setPlanSheet(false)}
          householdId={household.id}
          current={household.audience}
          people={household.memberIds.length}
        />
      ) : null}
      <ProSheet
        visible={coupleSheet}
        reason={{ kind: 'couple' }}
        onClose={() => setCoupleSheet(false)}
      />

      {state === 'not-owner' ? (
        <Card tone="mint" style={styles.codeCard}>
          <AppText variant="bodyStrong" align="center">
            Only {ownerName} can invite people
          </AppText>
          <AppText color="inkMuted" align="center">
            {ownerName} set up this household, so the invite code is on their phone. Ask them if
            you’d like to add someone.
          </AppText>
        </Card>
      ) : (
        <Card tone="mint" style={styles.codeCard}>
          <AppText variant="label" color="inkMuted">
            Invite code
          </AppText>
          {state === 'needs-couple' ? (
            <>
              <BlurredCode />
              <AppText variant="bodyStrong" align="center">
                Budget together with Couple
              </AppText>
              <AppText color="inkMuted" align="center">
                Inviting your partner comes with MonthFin Pro Couple. You both get Pro, each with
                your own login, in one shared budget.
              </AppText>
              <View style={styles.retry}>
                <Button label="See Couple" onPress={() => setCoupleSheet(true)} />
              </View>
            </>
          ) : state === 'full' ? (
            <>
              <BlurredCode />
              <AppText variant="bodyStrong" align="center">
                {fullTitle(household.audience, household.memberIds.length)}
              </AppText>
              <AppText color="inkMuted" align="center">
                {fullMessage(household.audience, household.memberIds.length)}
              </AppText>
              <View style={styles.retry}>
                <Button
                  variant="secondary"
                  label="Change plan"
                  accessibilityHint="Pick a plan that holds more people"
                  onPress={() => setPlanSheet(true)}
                />
              </View>
            </>
          ) : shownCode ? (
            <>
              <AppText
                style={styles.code}
                align="center"
                // Big, but always on one line: it shrinks to fit rather than wrap.
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.3}
                selectable
                accessibilityLabel={`Invite code ${shownCode.code.split('').join(' ')}`}
              >
                {shownCode.code}
              </AppText>
              <AppText variant="caption" color="inkMuted">
                {inviteTimeLeft(shownCode.expiresAt, receivedAt)}
              </AppText>
            </>
          ) : error ? (
            <>
              <AppText color="amberInk" align="center" accessibilityLiveRegion="polite">
                {error}
              </AppText>
              <View style={styles.retry}>
                <Button variant="secondary" label="Try again" onPress={retry} />
              </View>
            </>
          ) : (
            <AppText color="inkMuted" align="center">
              Making a code…
            </AppText>
          )}
        </Card>
      )}

      <AppText variant="h2" accessibilityRole="header">
        In this household
      </AppText>
      <Card flush>
        {members.map((member, index) => (
          <ListRow
            key={member.uid}
            divider={index > 0}
            title={member.uid === user.uid ? `${member.name} (you)` : member.name}
            subtitle={member.owner ? 'Owner' : 'Member'}
            right={
              isOwner && !member.owner ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${member.name}`}
                  hitSlop={8}
                  onPress={() => askToRemove(member)}
                  style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
                >
                  <AppText variant="label" color="overInk">
                    Remove
                  </AppText>
                </Pressable>
              ) : undefined
            }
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
      {removedName ? (
        <AppText color="inkMuted" align="center" accessibilityLiveRegion="polite">
          {removedName} was removed. MonthFin will let them know.
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  codeCard: { gap: space.sm, alignItems: 'center', paddingVertical: space.xxl },
  code: { fontFamily: fonts.displaySemiBold, fontSize: 52, letterSpacing: 6 },
  retry: { alignSelf: 'stretch' },
  remove: {
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  pressed: { opacity: 0.6 },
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

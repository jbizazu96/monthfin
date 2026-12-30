import { router } from 'expo-router';
import {
  Check,
  Clock,
  Crown,
  Link,
  Lock,
  type LucideIcon,
  Plus,
  Send,
  Ticket,
  Users,
} from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ListRow, NavHeader, Screen } from '@/components';
import { ProSheet, useProAccess } from '@/features/pro';
import { SUBSCRIPTIONS_LIVE } from '@/lib/plans';
import {
  createInvite,
  FunctionError,
  removeMember,
  reportWriteError,
  updateHouseholdPlan,
  type Invite,
} from '@/lib/firebase';
import { confirmDanger, showNotice } from '@/lib/dialog';
import { copyText } from '@/lib/clipboard';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { categoryColors, colors, fonts, radius, sizes, space } from '@/theme';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';

import { BlurredCode } from './BlurredCode';
import { PlanSheet } from './PlanSheet';
import {
  fullMessage,
  fullTitle,
  inviteMessage,
  inviteState,
  inviteLink,
  inviteTimeLeft,
  memberLimit,
  planLine,
} from './logic';
import { t, useT } from '@/lib/i18n';

/** Each person gets their own color, in the order they joined (the same on the hero and the list). */
const MEMBER_TINTS = ['green', 'amber', 'blue', 'pink', 'purple', 'teal'] as const;

function tintFor(index: number) {
  return categoryColors[MEMBER_TINTS[index % MEMBER_TINTS.length]];
}

/** A person's round initial. The owner gets a small crown on the corner. */
function MemberAvatar({
  name,
  index,
  owner,
  ring,
}: {
  name: string;
  index: number;
  owner?: boolean;
  /** On the green hero: a ring so overlapping circles stay apart. */
  ring?: boolean;
}) {
  const tint = tintFor(index);
  return (
    <View
      style={[styles.avatar, ring && styles.avatarRing, { backgroundColor: tint.bg }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <AppText style={[styles.initial, { color: tint.fg }]}>
        {(name[0] ?? '?').toUpperCase()}
      </AppText>
      {owner ? (
        <View style={styles.crown}>
          <Crown size={11} color={colors.ink} strokeWidth={sizes.iconStroke} />
        </View>
      ) : null}
    </View>
  );
}

/** An empty place in the household (a couple with one person in). */
function OpenSeat({ onGreen }: { onGreen?: boolean }) {
  return (
    <View
      style={[styles.avatar, styles.seat, onGreen ? styles.seatOnGreen : styles.seatOnWhite]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Plus
        size={sizes.iconSmall}
        color={onGreen ? colors.onGreenMuted : colors.inkMuted}
        strokeWidth={sizes.iconStroke}
      />
    </View>
  );
}

/** The round icon on top of the invite code card. */
function CardIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <View
      style={styles.cardIcon}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
    </View>
  );
}

/**
 * Mockup 28: Invite partner. Only the owner (who set up the household) gets a code, and only
 * while there's room: a couple is 2 people, so once both are in the code is blurred with a
 * note. Opening the page asks the server for a code (an existing one is reused while it has
 * more than a day left). The owner can remove members here; nobody can remove the owner.
 */
export function InviteScreen() {
  useT();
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
  const [copied, setCopied] = useState(false);

  // Only the answer sets state (not the start), so this can run from the effect below.
  const request = useCallback(() => {
    createInvite()
      .then((answer) => {
        setReceivedAt(Date.now());
        setInvite(answer);
      })
      .catch((e: unknown) =>
        setError(e instanceof FunctionError ? e.message : t('invite.couldntMake')),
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
  const ownerName = household.members[household.ownerId]?.name ?? t('invite.theOwner');
  const members = household.memberIds.map((uid) => ({
    uid,
    name: household.members[uid]?.name ?? t('invite.member'),
    owner: uid === household.ownerId,
  }));
  const shownCode = state === 'code' ? invite : null;
  const openSeats = Math.max(0, memberLimit(household.audience) - members.length);

  function send() {
    if (!shownCode) return;
    Share.share({ message: inviteMessage(profile.name, shownCode.code) }).catch(() => undefined);
  }

  // "Copy link": the monthfin.app/join link, to paste anywhere (Josue's request). A build without
  // the clipboard part opens the share menu with the link instead.
  function copyLink() {
    if (!shownCode) return;
    const link = inviteLink(shownCode.code);
    void copyText(link).then((done) => {
      if (!done) {
        Share.share({ message: link }).catch(() => undefined);
        return;
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function askToRemove(member: { uid: string; name: string }) {
    confirmDanger({
      title: t('invite.removeTitle', { name: member.name }),
      message: t('invite.removeBody', { name: member.name }),
      confirmLabel: t('invite.remove'),
      onConfirm: () => {
        setRemovedName(null);
        removeMember(member.uid)
          .then(() => setRemovedName(member.name))
          .catch((e: unknown) =>
            showNotice({
              tone: 'warning',
              title: t('invite.couldntRemove'),
              message: e instanceof FunctionError ? e.message : t('invite.wentWrong'),
            }),
          );
      },
    });
  }

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      footer={
        state === 'code' ? (
          <Button
            label={t('invite.send')}
            icon={
              <Send size={sizes.iconSmall} color={colors.white} strokeWidth={sizes.iconStroke} />
            }
            onPress={send}
            disabled={!shownCode}
            accessibilityHint={t('invite.sendHint')}
          />
        ) : undefined
      }
    >
      <NavHeader left={{ label: t('invite.profile'), onPress: () => goBack() }} />
      <Rise order={0}>
        <View style={styles.intro}>
          <AppText variant="h1" accessibilityRole="header">
            {state === 'code' ? t('invite.addPartner') : t('invite.yourHousehold')}
          </AppText>
          <AppText color="inkMuted">{t('invite.intro')}</AppText>
        </View>
      </Rise>

      <Rise order={1}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.faces}>
            {members.map((member, index) => (
              <View key={member.uid} style={index > 0 && styles.overlap}>
                <MemberAvatar name={member.name} index={index} owner={member.owner} ring />
              </View>
            ))}
            {Array.from({ length: openSeats }, (_, index) => (
              <View key={`seat-${index}`} style={styles.overlap}>
                <OpenSeat onGreen />
              </View>
            ))}
          </View>
          <View style={styles.heroText}>
            <AppText variant="h1" color="white" style={styles.heroName}>
              {household.name}
            </AppText>
            <AppText color="onGreenMuted">
              {members.map((member) => member.name).join(' · ')}
            </AppText>
          </View>
        </Card>
      </Rise>

      <Rise order={2}>
        <Card flush>
          <ListRow
            left={
              <View
                style={[styles.rowIcon, { backgroundColor: categoryColors.amber.bg }]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Users
                  size={sizes.iconSmall}
                  color={categoryColors.amber.fg}
                  strokeWidth={sizes.iconStroke}
                />
              </View>
            }
            title={t('invite.type')}
            value={planLine(household.audience, household.memberIds.length)}
            // Only the owner changes the plan (Josue's rule).
            showChevron={isOwner}
            onPress={isOwner ? () => setPlanSheet(true) : undefined}
            accessibilityLabel={
              isOwner
                ? t('invite.typeLabel', {
                    plan: planLine(household.audience, household.memberIds.length),
                  })
                : undefined
            }
          />
        </Card>
      </Rise>
      {isOwner ? (
        <PlanSheet
          visible={planSheet}
          onClose={() => setPlanSheet(false)}
          householdId={household.id}
          current={household.audience}
          people={household.memberIds.length}
          needsCouple={couplePaid === false}
          onNeedsCouple={() => setCoupleSheet(true)}
        />
      ) : null}
      <ProSheet
        visible={coupleSheet}
        reason={{ kind: 'couple' }}
        onClose={() => setCoupleSheet(false)}
        onBought={() => {
          // Paid for Couple: the household becomes Couple now (the server does it too).
          if (isOwner && household.audience !== 'couple') {
            updateHouseholdPlan(household.id, 'couple').catch(
              reportWriteError('updateHouseholdPlan'),
            );
          }
          router.push({ pathname: '/pro/welcome', params: { plan: 'couple' } });
        }}
      />

      <Rise order={3}>
        {state === 'not-owner' ? (
          <Card tone="mint" style={styles.codeCard}>
            <CardIcon icon={Lock} />
            <AppText variant="bodyStrong" align="center">
              {t('invite.onlyOwner', { name: ownerName })}
            </AppText>
            <AppText color="inkMuted" align="center">
              {t('invite.onlyOwnerBody', { name: ownerName })}
            </AppText>
          </Card>
        ) : (
          <Card tone="mint" style={styles.codeCard}>
            <CardIcon icon={state === 'code' ? Ticket : Lock} />
            <AppText variant="label" color="inkMuted">
              {t('invite.code')}
            </AppText>
            {state === 'needs-couple' ? (
              <>
                <BlurredCode />
                <AppText variant="bodyStrong" align="center">
                  {t('invite.withCouple')}
                </AppText>
                <AppText color="inkMuted" align="center">
                  {t('invite.withCoupleBody')}
                </AppText>
                <View style={styles.retry}>
                  <Button label={t('invite.seeCouple')} onPress={() => setCoupleSheet(true)} />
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
                    label={t('invite.changePlan')}
                    accessibilityHint={t('invite.changePlanHint')}
                    onPress={() => setPlanSheet(true)}
                  />
                </View>
              </>
            ) : shownCode ? (
              <>
                <View
                  style={styles.codeRow}
                  accessible
                  accessibilityLabel={t('invite.codeLabel', {
                    code: shownCode.code.split('').join(' '),
                  })}
                >
                  {/* One tile a character, like the boxes the partner types it into. */}
                  {shownCode.code.split('').map((char, index) => (
                    <View key={index} style={styles.codeTile}>
                      <AppText
                        style={styles.codeChar}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        maxFontSizeMultiplier={1.3}
                      >
                        {char}
                      </AppText>
                    </View>
                  ))}
                </View>
                <View style={styles.timeChip}>
                  <Clock size={14} color={colors.inkMuted} strokeWidth={sizes.iconStroke} />
                  <AppText variant="caption" color="inkMuted">
                    {inviteTimeLeft(shownCode.expiresAt, receivedAt)}
                  </AppText>
                </View>
                <Button
                  variant="text"
                  label={t(copied ? 'invite.linkCopied' : 'invite.copyLink')}
                  icon={
                    copied ? (
                      <Check
                        size={sizes.iconSmall}
                        color={colors.evergreen}
                        strokeWidth={sizes.iconStroke}
                      />
                    ) : (
                      <Link
                        size={sizes.iconSmall}
                        color={colors.evergreen}
                        strokeWidth={sizes.iconStroke}
                      />
                    )
                  }
                  accessibilityHint={t('invite.copyLinkHint')}
                  onPress={copyLink}
                  style={styles.copy}
                />
              </>
            ) : error ? (
              <>
                <AppText color="amberInk" align="center" accessibilityLiveRegion="polite">
                  {error}
                </AppText>
                <View style={styles.retry}>
                  <Button variant="secondary" label={t('invite.tryAgain')} onPress={retry} />
                </View>
              </>
            ) : (
              <AppText color="inkMuted" align="center">
                {t('invite.making')}
              </AppText>
            )}
          </Card>
        )}
      </Rise>

      <Rise order={4}>
        <View style={styles.section}>
          <AppText variant="h2" accessibilityRole="header">
            {t('invite.inHousehold')}
          </AppText>
          <Card flush>
            {members.map((member, index) => (
              <ListRow
                key={member.uid}
                divider={index > 0}
                title={
                  member.uid === user.uid ? t('invite.you', { name: member.name }) : member.name
                }
                subtitle={member.owner ? t('invite.owner') : t('invite.member')}
                right={
                  isOwner && !member.owner ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('invite.removeName', { name: member.name })}
                      hitSlop={8}
                      onPress={() => askToRemove(member)}
                      style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
                    >
                      <AppText variant="label" color="overInk">
                        {t('invite.remove')}
                      </AppText>
                    </Pressable>
                  ) : undefined
                }
                left={<MemberAvatar name={member.name} index={index} owner={member.owner} />}
              />
            ))}
            {state === 'code'
              ? Array.from({ length: openSeats }, (_, index) => (
                  <ListRow
                    key={`seat-${index}`}
                    divider
                    title={t('invite.openSeat')}
                    subtitle={t('invite.openSeatBody')}
                    left={<OpenSeat />}
                  />
                ))
              : null}
          </Card>
          {removedName ? (
            <AppText color="inkMuted" align="center" accessibilityLiveRegion="polite">
              {t('invite.removed', { name: removedName })}
            </AppText>
          ) : null}
        </View>
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  section: { gap: space.sm },
  hero: { gap: space.md },
  faces: { flexDirection: 'row', alignItems: 'center' },
  overlap: { marginLeft: -space.md },
  heroText: { gap: space.xs },
  heroName: { fontSize: 24 },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeCard: { gap: space.sm, alignItems: 'center', paddingVertical: space.xxl },
  cardIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeRow: { flexDirection: 'row', gap: space.sm, alignSelf: 'stretch' },
  codeTile: {
    flex: 1,
    aspectRatio: 0.8,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeChar: { fontFamily: fonts.displaySemiBold, fontSize: 30, color: colors.ink },
  copy: { alignSelf: 'center' },
  timeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  retry: { alignSelf: 'stretch' },
  remove: {
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  pressed: { opacity: 0.6 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRing: {
    borderWidth: 3,
    borderColor: colors.evergreen,
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  initial: { fontFamily: fonts.displaySemiBold, fontSize: 18 },
  crown: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.harvest,
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seat: { borderWidth: 2, borderStyle: 'dashed' },
  seatOnGreen: { borderColor: colors.onGreenMuted, width: 52, height: 52, borderRadius: 26 },
  seatOnWhite: { borderColor: colors.border },
});

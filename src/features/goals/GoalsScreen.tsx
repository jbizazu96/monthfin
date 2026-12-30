import { router, useFocusEffect } from 'expo-router';
import { Check, Target, Trash2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Card,
  EmptyState,
  IconButton,
  Loading,
  Money,
  NavHeader,
  Screen,
  ViewMore,
} from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { pageOf } from '@/lib/hooks/usePaged';
import { useAccounts, useBalanceEntries, useGoals, useRecurring } from '@/lib/firebase';
import { formatMoney, toMonthKey, progressPercent } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { Goal } from '@/types';

import { CountUpMoney } from '@/features/home/CountUpMoney';
import { GoalRing } from '@/features/home/GoalRing';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';

import { confirmDeleteGoal } from './confirmDeleteGoal';
import { GoalIcon } from './GoalIcon';
import { goalStatus, totalSaved, type GoalStatus } from './logic';
import { t, useT } from '@/lib/i18n';

/**
 * Mockup 21: Goals. Each goal with how far along it is and whether it's on track. Tap a savings
 * goal to put money in; tap a pay-off goal to see its debt. "New" adds a goal; the trash button
 * deletes one (after asking).
 */
export function GoalsScreen() {
  useT();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const goals = useGoals(hid);
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const recurring = useRecurring(hid);
  // Goals show 10 at a time (the total below still counts them all).
  const [pages, setPages] = useState(1);
  // The saved total counts up again each time the page comes into view.
  const [visits, setVisits] = useState(0);
  useFocusEffect(useCallback(() => setVisits((n) => n + 1), []));

  if (!session) return null;
  const currentMonth = toMonthKey(new Date());
  const rows = (goals ?? []).map((goal) => ({
    goal,
    status: goalStatus(goal, accounts ?? [], entries ?? [], recurring ?? [], currentMonth),
  }));
  const saved = totalSaved(rows);
  const hasSavings = rows.some((r) => r.goal.type === 'save');
  const onTrack = rows.filter((r) => r.status.onTrack || r.status.reached).length;

  return (
    // Back from a goal, the list stays where it was tapped (Josue's rule).
    <Screen keepPlace backdrop={<WashBackdrop color={colors.mintWash} />}>
      <NavHeader
        title={t('goals.title')}
        left={{ label: t('common.back'), onPress: () => router.back() }}
        right={{ label: t('goals.new'), onPress: () => router.push('/goals/new') }}
      />
      {goals === undefined ? <Loading /> : null}
      {rows.length > 0 ? (
        <Rise order={0}>
          <Card tone="green" style={styles.hero}>
            <HeroGradient />
            {hasSavings ? (
              <>
                <AppText variant="label" color="onGreenMuted">
                  {t('goals.savedAcross')}
                </AppText>
                <CountUpMoney key={visits} cents={saved} whole color="white" variant="display" />
              </>
            ) : null}
            <View style={styles.heroChip}>
              <Target size={14} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
              <AppText variant="label" color="evergreen">
                {t('goals.summary', {
                  goals: t('goals.goalCount', { count: rows.length }),
                  onTrack: t('goals.onTrackCount', { count: onTrack }),
                })}
              </AppText>
            </View>
          </Card>
        </Rise>
      ) : null}
      {goals && rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={
              <Target size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            }
            title={t('goals.emptyTitle')}
            body={t('goals.emptyBody')}
            actionLabel={t('goals.addGoal')}
            onAction={() => router.push('/goals/new')}
          />
        </Card>
      ) : null}
      {pageOf(rows, pages).map(({ goal, status }, index) => (
        <Rise key={goal.id} order={1 + Math.min(index, 5)}>
          <GoalCard
            goal={goal}
            status={status}
            onDelete={() =>
              confirmDeleteGoal(hid, goal, {
                goals: goals ?? [],
                accounts: accounts ?? [],
                entries: entries ?? [],
                recurring: recurring ?? [],
              })
            }
          />
        </Rise>
      ))}
      <ViewMore
        hidden={rows.length - pageOf(rows, pages).length}
        onPress={() => setPages(pages + 1)}
      />
    </Screen>
  );
}

function GoalCard({
  goal,
  status,
  onDelete,
}: {
  goal: Goal;
  status: GoalStatus;
  onDelete: () => void;
}) {
  const large = useLargeText();
  const payOff = goal.type === 'pay_off';
  const behind = !status.onTrack;
  function open() {
    if (payOff) {
      if (goal.accountId) router.push({ pathname: '/debts/[id]', params: { id: goal.accountId } });
    } else {
      router.push({ pathname: '/goals/[id]/deposit', params: { id: goal.id } });
    }
  }
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('goals.cardLabel', {
          name: goal.name,
          done: formatMoney(status.doneCents, { whole: true }),
          target: formatMoney(status.targetCents, { whole: true }),
          line: status.line,
        })}
        accessibilityHint={payOff ? t('goals.showsDebt') : t('goals.putMoney')}
        onPress={open}
        style={({ pressed }) => [styles.content, pressed && styles.pressed]}
      >
        <View style={[styles.head, styles.roomForDelete]}>
          <GoalRing share={status.share} track={colors.mintWash}>
            <GoalIcon goal={goal} />
          </GoalRing>
          <View style={styles.flex}>
            <AppText variant="bodyStrong" numberOfLines={large ? undefined : 1}>
              {goal.name}
            </AppText>
            <AppText variant="caption" color="inkMuted">
              {status.kindLabel}
            </AppText>
          </View>
        </View>
        <View style={large ? styles.stack : styles.amounts}>
          <Money
            cents={status.doneCents}
            whole
            variant="h1"
            style={large ? undefined : styles.flex}
          />
          <AppText color="inkMuted">
            {t(payOff ? 'goals.ofPaid' : 'goals.of', {
              amount: formatMoney(status.targetCents, { whole: true }),
            })}
          </AppText>
        </View>
        <View style={[styles.status, behind ? styles.statusBehind : styles.statusGood]}>
          <AppText variant="label" color={behind ? 'amberInk' : 'evergreen'} style={styles.percent}>
            {`${progressPercent(status.share)}%`}
          </AppText>
          {status.progress?.covered ? (
            <Check size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          ) : null}
          <AppText variant="label" color={behind ? 'amberInk' : 'evergreen'} style={styles.flex}>
            {status.line}
          </AppText>
        </View>
      </Pressable>
      <View style={styles.delete}>
        <IconButton
          accessibilityLabel={t('goals.deleteName', { name: goal.name })}
          onPress={onDelete}
          icon={
            <Trash2 size={sizes.iconSmall} color={colors.overInk} strokeWidth={sizes.iconStroke} />
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  content: { padding: space.lg, gap: space.md },
  hero: { gap: space.sm },
  heroChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.mintWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  statusGood: { backgroundColor: colors.mintWash },
  statusBehind: { backgroundColor: colors.amberWash },
  percent: { minWidth: 36 },
  pressed: { backgroundColor: colors.mintWash },
  // The trash button sits in the top-right corner, outside the tappable card.
  delete: { position: 'absolute', top: space.xs, right: space.xs },
  roomForDelete: { paddingRight: sizes.touchTarget - space.sm },
  stack: { gap: space.xs },
  amounts: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  flex: { flex: 1 },
});

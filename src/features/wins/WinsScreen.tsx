import { Flame } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, LoadingScreen, NavHeader, Screen } from '@/components';
import { useToday } from '@/lib/hooks/useToday';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { loggedToday } from '@/lib/streak';
import { colors, radius, sizes, space } from '@/theme';

import { shortDate } from '@/features/debts/logic';

import { useWins } from './useWins';
import { WinTile } from './WinTile';
import type { Win } from './logic';

/** Wins: the logging streak and every badge, earned ones first, then what's still to win. */
export function WinsScreen() {
  const session = useHousehold();
  const today = useToday();
  const wins = useWins(session?.household.id ?? '', session?.user.uid ?? '');
  if (!session) return null;
  if (!wins) return <LoadingScreen />;
  const { streak, liveDays } = wins;
  const doneToday = loggedToday(streak, today);

  return (
    <Screen>
      <NavHeader title="Wins" left={{ label: 'Profile', onPress: () => goBack() }} />

      <Card tone="green" style={styles.streak}>
        <View style={styles.flame}>
          <Flame size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />
        </View>
        <View style={styles.flex}>
          <AppText variant="h1" color="white">
            {liveDays === 1 ? '1 day' : `${liveDays} days`}
          </AppText>
          <AppText color="onGreenMuted">
            {liveDays === 0
              ? 'Log something today to start a streak.'
              : doneToday
                ? 'Logged today. See you tomorrow.'
                : 'Log something today to keep it going.'}
          </AppText>
          <AppText variant="caption" color="onGreenMuted">
            Best: {streak.best} {streak.best === 1 ? 'day' : 'days'}
            {streak.freeDayOn ? ` · last free day ${shortDate(streak.freeDayOn)}` : ''}
          </AppText>
        </View>
      </Card>
      <AppText variant="caption" color="inkMuted">
        A streak counts each day you log something, or tap “Nothing spent today” on Home. One missed
        day a week is forgiven.
      </AppText>

      <AppText variant="h2" accessibilityRole="header">
        Earned
      </AppText>
      {wins.earned.length > 0 ? (
        <Grid wins={wins.earned} />
      ) : (
        <AppText color="inkMuted">
          Your wins show up here. Log 7 days in a row for your first.
        </AppText>
      )}

      {wins.locked.length > 0 ? (
        <>
          <AppText variant="h2" accessibilityRole="header">
            Still to win
          </AppText>
          <Card flush>
            {wins.locked.map((win, index) => (
              <View key={win.id} style={[styles.lockedRow, index > 0 && styles.divider]}>
                <WinTile win={win} locked />
                <AppText color="inkMuted" style={styles.flex}>
                  {win.body}
                </AppText>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function Grid({ wins }: { wins: Win[] }) {
  return (
    <Card style={styles.grid}>
      {wins.map((win) => (
        <WinTile key={win.id} win={win} />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  flame: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, justifyContent: 'flex-start' },
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
});

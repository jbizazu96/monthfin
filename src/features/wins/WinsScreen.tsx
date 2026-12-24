import { Award, Flame, Info, Lock, Trophy, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Card,
  LoadingScreen,
  NavHeader,
  ProgressBar,
  RowIcon,
  Screen,
} from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { loggedToday } from '@/lib/streak';
import { colors, fonts, radius, sizes, space } from '@/theme';

import { shortDate } from '@/features/debts/logic';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';

import { useWins } from './useWins';
import { WinIconCircle, WinTile } from './WinTile';
import { nextStreakGoal, type Win } from './logic';
import { useT } from '@/lib/i18n';

/** Wins: the logging streak and every badge, earned ones first, then what's still to win. */
export function WinsScreen() {
  const t = useT();
  const large = useLargeText();
  const session = useHousehold();
  const today = useToday();
  const wins = useWins(session?.household.id ?? '', session?.user.uid ?? '');
  if (!session) return null;
  if (!wins) return <LoadingScreen />;
  const { streak, liveDays } = wins;
  const doneToday = loggedToday(streak, today);
  const next = nextStreakGoal(liveDays);

  return (
    <Screen backdrop={<WashBackdrop color={colors.amberWash} />}>
      <NavHeader
        title={t('wins.title')}
        left={{ label: t('components.tabProfile'), onPress: () => goBack() }}
      />

      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={large ? styles.heroTopStacked : styles.heroTop}>
            <View style={styles.flame}>
              <Flame size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />
            </View>
            <View style={styles.flex}>
              <AppText variant="label" color="onGreenMuted">
                {t('wins.current')}
              </AppText>
              <AppText variant="h1" color="white">
                {t('wins.days', { count: liveDays })}
              </AppText>
            </View>
          </View>
          <AppText color="onGreenMuted">
            {liveDays === 0
              ? t('wins.start')
              : doneToday
                ? t('wins.loggedToday')
                : t('wins.keepGoing')}
          </AppText>
          {next ? (
            <View style={styles.next}>
              <ProgressBar
                value={next.share}
                tone="harvest"
                onGreen
                accessibilityLabel={t('wins.nextGoal', { count: next.left, target: next.target })}
              />
              <AppText variant="caption" color="onGreenMuted">
                {t('wins.nextGoal', { count: next.left, target: next.target })}
              </AppText>
            </View>
          ) : (
            <AppText variant="caption" color="onGreenMuted">
              {t('wins.allStreaks')}
            </AppText>
          )}
          <View style={large ? styles.statsStacked : styles.stats}>
            <HeroStat
              icon={Award}
              label={t('wins.bestLabel')}
              value={t('wins.days', { count: streak.best })}
              large={large}
            />
            <HeroStat
              icon={Trophy}
              label={t('wins.earned')}
              value={String(wins.earned.length)}
              large={large}
            />
            <HeroStat
              icon={Lock}
              label={t('wins.stillToWin')}
              value={String(wins.locked.length)}
              large={large}
            />
          </View>
          {streak.freeDayOn ? (
            <AppText variant="caption" color="onGreenMuted">
              {t('wins.lastFreeDay', { date: shortDate(streak.freeDayOn) })}
            </AppText>
          ) : null}
        </Card>
      </Rise>

      <Rise order={1}>
        <View style={styles.note}>
          <Info size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          <AppText variant="caption" color="ink" style={styles.flex}>
            {t('wins.howItWorks')}
          </AppText>
        </View>
      </Rise>

      <Rise order={2} style={styles.section}>
        <SectionTitle
          icon={Trophy}
          tint="amber"
          title={t('wins.earned')}
          count={wins.earned.length}
        />
        {wins.earned.length > 0 ? (
          <Grid wins={wins.earned} record={wins.record} />
        ) : (
          <Card>
            <AppText color="inkMuted">{t('wins.noneYet')}</AppText>
          </Card>
        )}
      </Rise>

      {wins.locked.length > 0 ? (
        <Rise order={3} style={styles.section}>
          <SectionTitle
            icon={Lock}
            tint="purple"
            title={t('wins.stillToWin')}
            count={wins.locked.length}
          />
          <Card flush>
            {wins.locked.map((win, index) => (
              <LockedRow key={win.id} win={win} liveDays={liveDays} first={index === 0} />
            ))}
          </Card>
        </Rise>
      ) : null}
    </Screen>
  );
}

/** A win not won yet: its name and what to do; streak wins show how far the streak is. */
function LockedRow({ win, liveDays, first }: { win: Win; liveDays: number; first: boolean }) {
  const t = useT();
  const target = win.id.startsWith('streak-') ? Number(win.id.slice('streak-'.length)) : 0;
  const share = target > 0 ? Math.min(1, liveDays / target) : 0;
  return (
    <View
      style={[styles.lockedRow, !first && styles.divider]}
      accessible
      accessibilityLabel={`${win.title}${t('wins.notWonYet')}. ${win.body}`}
    >
      <WinIconCircle icon={win.icon} locked small />
      <View style={styles.lockedText}>
        <AppText variant="bodyStrong">{win.title}</AppText>
        <AppText variant="caption" color="inkMuted">
          {win.body}
        </AppText>
        {share > 0 ? (
          <View style={styles.lockedProgress}>
            <ProgressBar value={share} tone="harvest" height={6} style={styles.flex} />
            <AppText variant="small" color="inkMuted">
              {`${liveDays}/${target}`}
            </AppText>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function SectionTitle({
  icon,
  tint,
  title,
  count,
}: {
  icon: LucideIcon;
  tint: 'amber' | 'purple';
  title: string;
  count: number;
}) {
  return (
    <View style={styles.sectionTitle}>
      <RowIcon icon={icon} tint={tint} />
      <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
        {title}
      </AppText>
      <View style={styles.count}>
        <AppText variant="label" color="evergreen">
          {String(count)}
        </AppText>
      </View>
    </View>
  );
}

function HeroStat({
  icon: Icon,
  label,
  value,
  large,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  large: boolean;
}) {
  return (
    <View
      style={large ? styles.statStacked : styles.stat}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <View style={styles.statTop}>
        <Icon size={14} color={colors.harvest} strokeWidth={sizes.iconStroke} />
        <AppText variant="small" color="onGreenMuted">
          {label}
        </AppText>
      </View>
      <AppText variant="bodyStrong" color="white" style={styles.statValue}>
        {value}
      </AppText>
    </View>
  );
}

function Grid({ wins, record }: { wins: Win[]; record: Record<string, string> | null }) {
  return (
    <Card style={styles.grid}>
      {wins.map((win) => (
        <WinTile
          key={win.id}
          win={win}
          date={record?.[win.id] ? shortDate(record[win.id]) : undefined}
        />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: space.md },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  heroTopStacked: { gap: space.sm },
  flame: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  next: { gap: space.xs },
  stats: {
    flexDirection: 'row',
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.evergreen700,
  },
  statsStacked: {
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.evergreen700,
  },
  stat: { flex: 1, gap: 2 },
  statStacked: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  statTop: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  statValue: { fontFamily: fonts.displaySemiBold, fontSize: 18 },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    backgroundColor: colors.mintWash,
    borderRadius: radius.lg,
    padding: space.lg,
  },
  section: { gap: space.sm },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  count: {
    minWidth: 28,
    alignItems: 'center',
    backgroundColor: colors.mintWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, justifyContent: 'flex-start' },
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  lockedText: { flex: 1, gap: 2 },
  lockedProgress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingTop: space.xs,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
});

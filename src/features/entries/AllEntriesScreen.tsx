import { format } from 'date-fns';
import { useLocalSearchParams } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Card,
  IconButton,
  Loading,
  LoadingScreen,
  NavHeader,
  Screen,
  ViewMore,
} from '@/components';
import { HistoryGateCard, useHistoryLimits } from '@/features/pro';
import { canGoBack, historyGate } from '@/lib/plans';
import { useAccounts, useCategories, useEntriesInMonth } from '@/lib/firebase';
import { usePaged } from '@/lib/hooks/usePaged';
import {
  addMonthsToKey,
  formatMonth,
  isValidMonthKey,
  monthInText,
  parseDateKey,
  toMonthKey,
} from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { goBack } from '@/lib/navigation';
import { colors, sizes, space } from '@/theme';

import { EntryRow, entryNames } from './EntryRow';
import { groupByDay } from './logic';
import { useT } from '@/lib/i18n';

/**
 * All entries, month by month and grouped by day. Tap one to change or delete it (Edit entry):
 * the place to fix anything logged on an earlier day.
 */
export function AllEntriesScreen() {
  const t = useT();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const currentMonth = toMonthKey(new Date());
  // ?month= opens that month (from Activity's calendar); a month ahead of this one isn't shown.
  const { month: asked } = useLocalSearchParams<{ month?: string }>();
  const [month, setMonth] = useState(
    asked && isValidMonthKey(asked) && asked <= currentMonth ? asked : currentMonth,
  );
  const entries = useEntriesInMonth(hid, month);
  const categories = useCategories(hid);
  const accounts = useAccounts(hid);
  // 10 entries at a time (newest first), grouped by day; a new month starts over.
  const paged = usePaged(entries ?? [], month);
  const limits = useHistoryLimits();

  if (!session) return null;
  if (!limits) return <LoadingScreen />;
  const gate = historyGate(month, limits);
  const backOpen = canGoBack(month, limits);
  const names = entryNames(categories ?? [], accounts ?? [], session.household.members);
  const days = groupByDay(paged.shown);
  const isCurrent = month === currentMonth;

  return (
    <Screen>
      <NavHeader
        title={t('entries.all')}
        left={{ label: t('common.back'), onPress: () => goBack('/') }}
      />
      <View style={styles.monthRow}>
        <IconButton
          bordered
          accessibilityLabel={t('components.previousMonth')}
          // Back only to the first month that can't be opened (it says why), no further.
          onPress={() => backOpen && setMonth(addMonthsToKey(month, -1))}
          icon={
            <ChevronLeft
              size={sizes.icon}
              color={backOpen ? colors.ink : colors.border}
              strokeWidth={sizes.iconStroke}
            />
          }
        />
        <AppText variant="h2" align="center" style={styles.flex} accessibilityRole="header">
          {formatMonth(month)}
        </AppText>
        <IconButton
          bordered
          accessibilityLabel={t(isCurrent ? 'activity.currentMonth' : 'components.nextMonth')}
          onPress={() => !isCurrent && setMonth(addMonthsToKey(month, 1))}
          icon={
            <ChevronRight
              size={sizes.icon}
              color={isCurrent ? colors.border : colors.ink}
              strokeWidth={sizes.iconStroke}
            />
          }
        />
      </View>

      {gate && limits ? (
        <HistoryGateCard gate={gate} limits={limits} onGoTo={setMonth} />
      ) : (
        <>
          {entries === undefined ? <Loading /> : null}
          {entries && days.length === 0 ? (
            <Card>
              <AppText color="inkMuted">
                {t('notify.nothingIn', { month: monthInText(month, 'MMMM') })}
              </AppText>
            </Card>
          ) : null}
          {days.map((day) => (
            <View key={day.date} style={styles.day}>
              <AppText variant="label" color="inkMuted" accessibilityRole="header">
                {format(parseDateKey(day.date), 'EEEE, MMM d')}
              </AppText>
              <Card flush>
                {day.entries.map((entry, index) => (
                  <EntryRow key={entry.id} entry={entry} names={names} divider={index > 0} />
                ))}
              </Card>
            </View>
          ))}
          <ViewMore hidden={paged.hidden} onPress={paged.showMore} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  day: { gap: space.sm },
});

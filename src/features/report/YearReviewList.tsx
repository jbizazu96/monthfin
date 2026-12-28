import { router } from 'expo-router';
import { CalendarHeart, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components';
import { CardTitle } from '@/features/activity/CardTitle';
import { useFeature } from '@/lib/appConfig';
import { useToday } from '@/lib/hooks/useToday';
import { useT } from '@/lib/i18n';
import { colors, sizes, space } from '@/theme';
import type { MonthKey, MonthSummary } from '@/types';

import { reviewYears } from './year';

/**
 * Activity → Trends: every year with entries, each opening its year in review (MonthFin Pro;
 * the page offers the plans without it). Josue's request: past years stay open all year, not
 * only from the Home card in late December and January. Hidden with the yearReview switch.
 */
export function YearReviewList({ months }: { months: Record<MonthKey, MonthSummary> }) {
  const t = useT();
  const today = useToday();
  const on = useFeature('yearReview');
  const years = reviewYears(months, today);
  if (!on || years.length === 0) return null;
  return (
    <Card style={styles.card}>
      <CardTitle
        icon={CalendarHeart}
        tint="amber"
        title={t('year.listTitle')}
        note={t('year.listNote')}
      />
      {years.map((y, index) => {
        const line = y.current
          ? t('year.rowSoFar', { count: y.monthsLogged })
          : t('year.row', { count: y.monthsLogged });
        return (
          <Pressable
            key={y.year}
            accessibilityRole="button"
            accessibilityLabel={`${y.year}, ${line}`}
            onPress={() =>
              router.push({ pathname: '/year-review', params: { year: String(y.year) } })
            }
            style={({ pressed }) => [
              styles.row,
              index > 0 && styles.divider,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{String(y.year)}</AppText>
              <AppText variant="caption" color="inkMuted">
                {line}
              </AppText>
            </View>
            <ChevronRight
              size={sizes.iconSmall}
              color={colors.inkMuted}
              strokeWidth={sizes.iconStroke}
            />
          </Pressable>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  flex: { flex: 1, gap: 2 },
  pressed: { opacity: 0.7 },
});

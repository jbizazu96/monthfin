import { ChartNoAxesColumn } from 'lucide-react-native';

import { AppText, Card, EmptyState, Screen } from '@/components';
import { formatMonth, toMonthKey } from '@/lib/money';
import { colors, sizes } from '@/theme';

/** Mockup 13: Activity. The chart and category plan vs actual come in Milestone 7. */
export function ActivityScreen() {
  return (
    <Screen edges={['top']}>
      <AppText variant="h1" align="center" accessibilityRole="header">
        {formatMonth(toMonthKey(new Date()))}
      </AppText>
      <Card>
        <EmptyState
          icon={
            <ChartNoAxesColumn
              size={sizes.icon}
              color={colors.evergreen}
              strokeWidth={sizes.iconStroke}
            />
          }
          title="Nothing to show yet"
          body="Once you log a few entries, you’ll see income vs spending and how each category is doing."
        />
      </Card>
    </Screen>
  );
}

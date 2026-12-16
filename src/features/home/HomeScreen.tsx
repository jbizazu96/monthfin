import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { View } from 'react-native';

import { AppText, Card, EmptyState, Screen } from '@/components';
import { formatMonth, toMonthKey } from '@/lib/money';
import { useHousehold } from '@/lib/session';
import { colors, sizes } from '@/theme';

export function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Mockup 11: Home. Money left, bills and Today come in Milestone 6 (Quick add + entries). */
export function HomeScreen() {
  const session = useHousehold();
  if (!session) return null;
  const now = new Date();
  return (
    <Screen edges={['top']}>
      <View>
        <AppText variant="caption" color="inkMuted">
          {greeting(now.getHours())}, {session.profile.name}
        </AppText>
        <AppText variant="h2" accessibilityRole="header">
          {formatMonth(toMonthKey(now), 'MMMM')}
        </AppText>
      </View>
      <Card>
        <EmptyState
          icon={<Plus size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />}
          title="Your month starts here"
          body="Tap + to log your first expense. Money left, bills and today’s spending will show up here."
          actionLabel="Log an expense"
          onAction={() => router.push('/add')}
        />
      </Card>
    </Screen>
  );
}

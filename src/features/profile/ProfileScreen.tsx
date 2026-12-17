import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ListRow, Screen } from '@/components';
import { signOutUser } from '@/lib/firebase';
import { useHousehold } from '@/lib/session';
import { colors, fonts, radius, space } from '@/theme';

/** Mockup 14: Profile. Goals and bills open from here; more settings come in Milestone 12. */
export function ProfileScreen() {
  const session = useHousehold();
  if (!session) return null;
  const { profile, household } = session;
  const memberNames = Object.values(household.members).map((m) => m.name);
  const count = household.memberIds.length;

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <View
          style={styles.avatar}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <AppText color="white" style={styles.initial}>
            {(profile.name[0] ?? '?').toUpperCase()}
          </AppText>
        </View>
        <View style={styles.flex}>
          <AppText variant="h1" style={styles.name} accessibilityRole="header">
            {profile.name}
          </AppText>
          <AppText variant="caption" color="inkMuted">
            {household.name} · {count} {count === 1 ? 'member' : 'members'} · USD
          </AppText>
        </View>
      </View>

      <Card flush>
        <ListRow title="Household members" value={memberNames.join(', ')} />
        <ListRow divider title="Signed in as" value={profile.email} />
      </Card>

      <Card flush>
        <ListRow title="All entries" showChevron onPress={() => router.push('/entries')} />
        <ListRow divider title="Goals" showChevron onPress={() => router.push('/goals')} />
        <ListRow
          divider
          title="Bills and recurring"
          showChevron
          onPress={() => router.push('/bills')}
        />
        <ListRow
          divider
          title="Monthly check-in"
          showChevron
          onPress={() => router.push('/checkin/recap')}
        />
      </Card>

      {__DEV__ ? (
        <Card flush>
          <ListRow
            title="Component gallery"
            subtitle="Developer only"
            showChevron
            onPress={() => router.push('/dev/components')}
          />
        </Card>
      ) : null}

      <Button variant="secondary" label="Log out" onPress={() => signOutUser()} />
      <AppText variant="caption" color="inkMuted">
        No bank connection. Your data is only what you type, and it is never sold.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontFamily: fonts.displaySemiBold, fontSize: 22 },
  flex: { flex: 1 },
  name: { fontSize: 24 },
});

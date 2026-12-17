import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** The monthly check-in: recap, plan next month, done. The done screen can't be swiped back. */
export default function CheckinLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.linen } }}>
      <Stack.Screen name="recap" />
      <Stack.Screen name="plan" />
      <Stack.Screen name="done" options={{ gestureEnabled: false }} />
    </Stack>
  );
}

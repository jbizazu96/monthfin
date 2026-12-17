import { Stack } from 'expo-router';

import { OnboardingProvider } from '@/features/onboarding/OnboardingContext';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

export const unstable_settings = { anchor: 'household' };

/**
 * "Who is this budget for?" first, then (couple or family) "Who's in your household?",
 * steps 1-4, Reminders and All set. Every screen has Back, and the first one stays
 * reachable so people can change their pick. Each Continue navigates to the next screen;
 * the screens after the first need the household, so they wait until it exists.
 */
export default function OnboardingLayout() {
  const { status } = useSession();
  const hasHousehold = status !== 'needsHousehold';
  return (
    <OnboardingProvider>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.linen } }}
      >
        <Stack.Screen name="household" />
        <Stack.Screen name="join" />
        <Stack.Protected guard={hasHousehold} redirectTo="household">
          <Stack.Screen name="people" />
          <Stack.Screen name="income" />
          <Stack.Screen name="debts" />
          <Stack.Screen name="budget" />
          <Stack.Screen name="goal" />
          <Stack.Screen name="reminders" />
          <Stack.Screen name="ready" />
        </Stack.Protected>
      </Stack>
    </OnboardingProvider>
  );
}

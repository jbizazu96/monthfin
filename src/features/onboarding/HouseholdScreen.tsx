import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, NavHeader, Screen, TextField } from '@/components';
import { createHousehold, reportWriteError, signOutUser, updateHousehold } from '@/lib/firebase';
import { useSession } from '@/lib/session';

import { useOnboarding } from './OnboardingContext';
import { RemovedNotice } from './RemovedNotice';
import { space } from '@/theme';
import type { HouseholdAudience } from '@/types';

const AUDIENCES: { value: HouseholdAudience; title: string; subtitle: string }[] = [
  { value: 'solo', title: 'Just me', subtitle: 'I manage my own money' },
  { value: 'couple', title: 'Me and my partner', subtitle: 'Two people, one shared budget' },
  {
    value: 'family',
    title: 'My family',
    subtitle: 'Up to 5 people: partner, kids or relatives who share expenses',
  },
];

const MAX_NAME = 40;
const NAME_MISSING = 'Add your first name so we know what to call you.';
const BUDGET_NAME_MISSING = 'Give your budget a name.';

/** Couples and families say who else is in the household next; one person goes to income. */
function nextStep(audience: HouseholdAudience): Href {
  return audience === 'solo' ? '/income' : '/people';
}

/**
 * Mockup 3: Who is this budget for? The first time it creates the household; coming back
 * to it later in onboarding changes the pick instead.
 */
export function HouseholdScreen() {
  const { user, profile, household, status } = useSession();
  const { update } = useOnboarding();
  // The name comes from Create account (or Apple / Google). Only ask when we don't have it.
  const knownName = profile?.name ?? '';
  const [audience, setAudience] = useState<HouseholdAudience>(household?.audience ?? 'couple');
  const [typedName, setTypedName] = useState('');
  const name = knownName || typedName;
  const [householdName, setHouseholdName] = useState(household?.name ?? '');
  const [householdEdited, setHouseholdEdited] = useState(household !== null);
  const [error, setError] = useState<string | null>(null);
  // Where to go once the new household has loaded (the next screens need it).
  const [pendingNext, setPendingNext] = useState<Href | null>(null);
  const busy = pendingNext !== null && status !== 'onboarding';
  // Blocks a second create from a quick double tap, before the screen re-renders as busy.
  const creating = useRef(false);

  useEffect(() => {
    if (pendingNext && status === 'onboarding') router.push(pendingNext);
  }, [pendingNext, status]);

  const suggestedHousehold = name.trim()
    ? `${name.trim()}’s ${audience === 'solo' ? 'budget' : 'household'}`
    : '';
  const shownHousehold = householdEdited ? householdName : suggestedHousehold;

  function submit() {
    if (!user) return;
    const first = name.trim();
    const householdNameText = shownHousehold.trim();
    if (!first) return setError(NAME_MISSING);
    if (!householdNameText) return setError(BUDGET_NAME_MISSING);
    setError(null);
    update({ audience });

    // One household per person. If the profile already points at one (even while it is still
    // loading), change it instead of making another. The security rules enforce this too.
    const existingId = household?.id ?? profile?.householdId ?? null;
    if (existingId) {
      // Save the new pick (not awaited, works offline) and move on.
      updateHousehold(existingId, { name: householdNameText, audience }).catch(
        reportWriteError('updateHousehold'),
      );
      router.push(nextStep(audience));
      return;
    }

    if (creating.current) return;
    creating.current = true;
    setPendingNext(nextStep(audience));
    // Not awaited: the household shows up locally at once; the effect above moves on.
    const { done } = createHousehold({
      uid: user.uid,
      email: user.email ?? '',
      name: first,
      householdName: householdNameText,
      audience,
      hasProfile: profile !== null,
    });
    done.catch((e: unknown) => {
      reportWriteError('createHousehold')(e);
      creating.current = false;
      setPendingNext(null);
      setError('We couldn’t save that. Check your connection and try again.');
    });
  }

  // Removed from a household by its owner: say so first, with the ways on.
  if (user && profile?.removedFrom && !household) {
    return <RemovedNotice uid={user.uid} removed={profile.removedFrom} />;
  }

  return (
    <Screen footer={<Button label="Continue" onPress={submit} loading={busy} />}>
      <NavHeader left={{ label: 'Log out', onPress: () => signOutUser() }} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          Who is this budget for?
        </AppText>
        <AppText color="inkMuted">You can change this later.</AppText>
      </View>
      <View style={styles.options} accessibilityRole="radiogroup">
        {AUDIENCES.map((option) => (
          <Chip
            key={option.value}
            shape="tile"
            label={option.title}
            subtitle={option.subtitle}
            selected={audience === option.value}
            onPress={() => setAudience(option.value)}
          />
        ))}
      </View>
      {knownName ? null : (
        <TextField
          label="Your first name"
          value={typedName}
          error={error === NAME_MISSING}
          onChangeText={(text) => {
            setTypedName(text);
            setError(null);
          }}
          autoComplete="given-name"
          textContentType="givenName"
          autoCapitalize="words"
          maxLength={MAX_NAME}
          placeholder="Alex"
        />
      )}
      <TextField
        label="Budget name"
        value={shownHousehold}
        error={error === BUDGET_NAME_MISSING}
        onChangeText={(text) => {
          setError(null);
          setHouseholdEdited(true);
          setHouseholdName(text);
        }}
        autoCapitalize="words"
        maxLength={MAX_NAME}
        placeholder="Alex’s budget"
      />
      {error ? (
        <AppText color="overInk" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {household ? null : (
        <Button
          variant="text"
          label="I have an invite code"
          accessibilityHint="Join your partner’s household instead of starting a new one"
          onPress={() => router.push('/join')}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
  options: { gap: space.sm },
});

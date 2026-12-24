import { House } from 'lucide-react-native';
import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, NavHeader, Screen, TextField } from '@/components';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { createHousehold, reportWriteError, signOutUser, updateHousehold } from '@/lib/firebase';
import { possessive, useT, type TextKey } from '@/lib/i18n';
import { useSession } from '@/lib/session';

import { OnboardingHero } from './OnboardingHero';
import { useOnboarding } from './OnboardingContext';
import { RemovedNotice } from './RemovedNotice';
import { colors, space } from '@/theme';
import type { HouseholdAudience } from '@/types';

const AUDIENCES: { value: HouseholdAudience; title: TextKey; subtitle: TextKey }[] = [
  {
    value: 'solo',
    title: 'onboarding.household.solo',
    subtitle: 'onboarding.household.soloSub',
  },
  {
    value: 'couple',
    title: 'onboarding.household.couple',
    subtitle: 'onboarding.household.coupleSub',
  },
];

const MAX_NAME = 40;
const NAME_MISSING: TextKey = 'onboarding.household.nameMissing';
const BUDGET_NAME_MISSING: TextKey = 'onboarding.household.budgetNameMissing';

/** Couples say who else is in the household next; one person goes to income. */
function nextStep(audience: HouseholdAudience): Href {
  return audience === 'solo' ? '/income' : '/people';
}

/**
 * Mockup 3: Who is this budget for? The first time it creates the household; coming back
 * to it later in onboarding changes the pick instead.
 */
export function HouseholdScreen() {
  const t = useT();
  const { user, profile, household, status } = useSession();
  const { update } = useOnboarding();
  // The name comes from Create account (or Apple / Google). Only ask when we don't have it.
  const knownName = profile?.name ?? '';
  const [audience, setAudience] = useState<HouseholdAudience>(household?.audience ?? 'couple');
  const [typedName, setTypedName] = useState('');
  const name = knownName || typedName;
  const [householdName, setHouseholdName] = useState(household?.name ?? '');
  const [householdEdited, setHouseholdEdited] = useState(household !== null);
  const [error, setError] = useState<TextKey | null>(null);
  // Where to go once the new household has loaded (the next screens need it).
  const [pendingNext, setPendingNext] = useState<Href | null>(null);
  const busy = pendingNext !== null && status !== 'onboarding';
  // Blocks a second create from a quick double tap, before the screen re-renders as busy.
  const creating = useRef(false);

  useEffect(() => {
    if (pendingNext && status === 'onboarding') router.push(pendingNext);
  }, [pendingNext, status]);

  const suggestedHousehold = name.trim()
    ? t(
        audience === 'solo'
          ? 'onboarding.household.suggestedBudget'
          : 'onboarding.household.suggestedHousehold',
        { whose: possessive(name.trim()) },
      )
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
      setError('onboarding.household.couldNotSave');
    });
  }

  // Removed from a household by its owner: say so first, with the ways on.
  if (user && profile?.removedFrom && !household) {
    return <RemovedNotice uid={user.uid} removed={profile.removedFrom} />;
  }

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={<Button label={t('common.continue')} onPress={submit} loading={busy} />}
    >
      <NavHeader left={{ label: t('common.logOut'), onPress: () => signOutUser() }} />
      <Rise order={0}>
        <OnboardingHero
          icon={House}
          title={t('onboarding.household.title')}
          intro={t('onboarding.household.canChange')}
        />
      </Rise>
      <Rise order={1} style={styles.body}>
        <View style={styles.options} accessibilityRole="radiogroup">
          {AUDIENCES.map((option) => (
            <Chip
              key={option.value}
              shape="tile"
              label={t(option.title)}
              subtitle={t(option.subtitle)}
              selected={audience === option.value}
              onPress={() => setAudience(option.value)}
            />
          ))}
        </View>
        {knownName ? null : (
          <TextField
            label={t('onboarding.household.yourFirstName')}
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
            placeholder={t('auth.firstNameExample')}
          />
        )}
        <TextField
          label={t('onboarding.household.budgetName')}
          value={shownHousehold}
          error={error === BUDGET_NAME_MISSING}
          onChangeText={(text) => {
            setError(null);
            setHouseholdEdited(true);
            setHouseholdName(text);
          }}
          autoCapitalize="words"
          maxLength={MAX_NAME}
          placeholder={t('onboarding.household.budgetNameExample')}
        />
        {error ? (
          <AppText color="overInk" accessibilityLiveRegion="polite">
            {t(error)}
          </AppText>
        ) : null}
        {household ? null : (
          <Button
            variant="text"
            label={t('onboarding.household.inviteCode')}
            accessibilityHint={t('onboarding.household.inviteCodeHint')}
            onPress={() => router.push('/join')}
          />
        )}
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  options: { gap: space.sm },
});

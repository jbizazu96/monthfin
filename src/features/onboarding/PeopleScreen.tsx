import { router } from 'expo-router';
import { X, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, IconButton, NavHeader, Screen, TextField } from '@/components';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { reportWriteError, updateHouseholdPeople } from '@/lib/firebase';
import { useT } from '@/lib/i18n';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { OnboardingHero } from './OnboardingHero';
import { useOnboarding } from './OnboardingContext';
import { useStepChanged } from './useStepChanged';

const MAX_CHILDREN = 12;
const CHILD_EXAMPLES = ['Sam', 'Mia', 'Leo', 'Ava'];

/**
 * Who's in your household? Shown after "Me and my partner": the partner's name, and children
 * if they have any (optional; Family is no longer a plan, a couple's children are labels). The
 * names label paychecks and, later, entries.
 */
export function PeopleScreen() {
  const session = useHousehold();
  if (!session) return <Screen>{null}</Screen>;
  return <PeopleForm householdId={session.household.id} />;
}

function PeopleForm({ householdId }: { householdId: string }) {
  const t = useT();
  const session = useHousehold();
  const { draft, update } = useOnboarding();
  const household = session?.household;
  const saved = draft.people ?? {
    partnerName: household?.partnerName ?? '',
    children: household?.children ?? [],
  };

  const [partnerName, setPartnerName] = useState(saved.partnerName);
  const [children, setChildren] = useState<string[]>(saved.children);
  const [error, setError] = useState(false);

  const people = {
    partnerName: partnerName.trim(),
    children: children.map((c) => c.trim()).filter(Boolean),
  };

  /** Keep the names (no navigation). False, with the reason shown, if one is missing. */
  function write(): boolean {
    // A couple always has a partner.
    if (!people.partnerName) {
      setError(true);
      return false;
    }
    setError(false);
    update({ people });
    // Not awaited: saved locally at once, synced when online.
    updateHouseholdPeople(householdId, people).catch(reportWriteError('updateHouseholdPeople'));
    return true;
  }

  // Going back with names typed but not saved asks YES / NO first.
  useUnsavedChanges(useStepChanged(people, draft.people ?? saved), write);

  function next() {
    if (write()) router.push('/income');
  }

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floatFooter
      footer={<Button label={t('common.continue')} onPress={next} />}
    >
      <NavHeader left={{ label: t('common.back'), onPress: () => router.back() }} />
      <Rise order={0}>
        <OnboardingHero
          icon={Users}
          title={t('onboarding.people.title')}
          intro={t('onboarding.people.intro')}
        />
      </Rise>
      <Rise order={1} style={styles.body}>
        <TextField
          label={t('onboarding.people.partnerName')}
          value={partnerName}
          error={error}
          onChangeText={(text) => {
            setPartnerName(text);
            setError(false);
          }}
          autoCapitalize="words"
          autoComplete="off"
          maxLength={40}
          placeholder="Jordan"
        />

        <View style={styles.children}>
          <AppText variant="label" color="inkMuted">
            {t('onboarding.people.children')}
          </AppText>
          {children.map((child, index) => (
            <View key={index} style={styles.childRow}>
              <View style={styles.flex}>
                <TextField
                  label={t('onboarding.people.child', { number: index + 1 })}
                  hideLabel
                  value={child}
                  onChangeText={(text) =>
                    setChildren((list) => list.map((c, i) => (i === index ? text : c)))
                  }
                  autoCapitalize="words"
                  autoComplete="off"
                  maxLength={40}
                  placeholder={CHILD_EXAMPLES[index % CHILD_EXAMPLES.length]}
                />
              </View>
              <IconButton
                accessibilityLabel={t('onboarding.people.removeChild', { number: index + 1 })}
                onPress={() => setChildren((list) => list.filter((_, i) => i !== index))}
                icon={
                  <X
                    size={sizes.iconSmall}
                    color={colors.inkMuted}
                    strokeWidth={sizes.iconStroke}
                  />
                }
              />
            </View>
          ))}
          {children.length < MAX_CHILDREN ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('onboarding.people.addChild')}
              onPress={() => setChildren((list) => [...list, ''])}
              style={({ pressed }) => [styles.dashed, pressed && styles.pressed]}
            >
              <AppText variant="label" color="evergreen">
                {t('onboarding.people.addChildButton')}
              </AppText>
            </Pressable>
          ) : null}
          <AppText variant="caption" color="inkMuted">
            {t('onboarding.people.noChildren')}
          </AppText>
        </View>

        {error ? (
          <AppText color="overInk" accessibilityLiveRegion="polite">
            {t('onboarding.people.partnerMissing')}
          </AppText>
        ) : null}
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.lg },
  flex: { flex: 1 },
  children: { gap: space.sm },
  childRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dashed: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: colors.mintWash },
});

import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, IconButton, NavHeader, Screen, TextField } from '@/components';
import { reportWriteError, updateHouseholdPeople } from '@/lib/firebase';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';

import { useOnboarding } from './OnboardingContext';
import { useStepChanged } from './useStepChanged';

const MAX_CHILDREN = 12;
const CHILD_EXAMPLES = ['Sam', 'Mia', 'Leo', 'Ava'];

/**
 * Who's in your household? Shown after "Me and my partner" (partner's name) or
 * "My family" (partner's name and children). The names label paychecks and, later, entries.
 */
export function PeopleScreen() {
  const session = useHousehold();
  if (!session) return <Screen>{null}</Screen>;
  return <PeopleForm householdId={session.household.id} />;
}

function PeopleForm({ householdId }: { householdId: string }) {
  const session = useHousehold();
  const { draft, update } = useOnboarding();
  const household = session?.household;
  const isFamily = (draft.audience ?? household?.audience) === 'family';
  const saved = draft.people ?? {
    partnerName: household?.partnerName ?? '',
    children: household?.children ?? [],
  };

  const [partnerName, setPartnerName] = useState(saved.partnerName);
  const [children, setChildren] = useState<string[]>(
    saved.children.length > 0 ? saved.children : isFamily ? [''] : [],
  );
  const [error, setError] = useState<string | null>(null);

  const people = {
    partnerName: partnerName.trim(),
    children: isFamily ? children.map((c) => c.trim()).filter(Boolean) : [],
  };

  /** Keep the names (no navigation). False, with the reason shown, if one is missing. */
  function write(): boolean {
    // A couple always has a partner. A family may be a single parent, so it's optional there.
    if (!isFamily && !people.partnerName) {
      setError('Add your partner’s first name.');
      return false;
    }
    setError(null);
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
    <Screen footer={<Button label="Continue" onPress={next} />}>
      <NavHeader left={{ label: 'Back', onPress: () => router.back() }} />
      <View style={styles.intro}>
        <AppText variant="h1" accessibilityRole="header">
          Who’s in your household?
        </AppText>
        <AppText color="inkMuted">
          {isFamily
            ? 'Add your partner and children. You can invite your partner to the app later.'
            : 'You can invite your partner to the app later.'}
        </AppText>
      </View>

      <TextField
        label={isFamily ? 'Partner’s first name (if any)' : 'Partner’s first name'}
        value={partnerName}
        error={error === 'Add your partner’s first name.'}
        onChangeText={(text) => {
          setPartnerName(text);
          setError(null);
        }}
        autoCapitalize="words"
        autoComplete="off"
        maxLength={40}
        placeholder="Jordan"
      />

      {isFamily ? (
        <View style={styles.children}>
          <AppText variant="label" color="inkMuted">
            Children
          </AppText>
          {children.map((child, index) => (
            <View key={index} style={styles.childRow}>
              <View style={styles.flex}>
                <TextField
                  label={`Child ${index + 1}`}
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
                accessibilityLabel={`Remove child ${index + 1}`}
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
              accessibilityLabel="Add a child"
              onPress={() => setChildren((list) => [...list, ''])}
              style={({ pressed }) => [styles.dashed, pressed && styles.pressed]}
            >
              <AppText variant="label" color="evergreen">
                + Add a child
              </AppText>
            </Pressable>
          ) : null}
          <AppText variant="caption" color="inkMuted">
            No children, or other relatives? Leave this empty.
          </AppText>
        </View>
      ) : null}

      {error ? (
        <AppText color="overInk" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.sm },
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

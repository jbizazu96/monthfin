import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Chip, DialogHost, IconButton } from '@/components';
import { showNotice } from '@/lib/dialog';
import { reportWriteError, updateHouseholdPlan } from '@/lib/firebase';
import { askToSave } from '@/lib/hooks/useUnsavedChanges';
import { colors, radius, screenPadding, sizes, space } from '@/theme';
import type { HouseholdAudience } from '@/types';

import { PLAN_PAYMENTS, planChoices, planProblem, type PlanId } from './logic';

/**
 * Change plan (owner only, from the Invite page): Just me, Couple or Family. A plan smaller than
 * the people already in can't be picked until someone is removed. Bigger plans will be paid for
 * through RevenueCat (PLAN_PAYMENTS); until then switching is free.
 */
export function PlanSheet({
  visible,
  onClose,
  householdId,
  current,
  people,
}: {
  visible: boolean;
  onClose: () => void;
  householdId: string;
  current: HouseholdAudience;
  people: number;
}) {
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<PlanId>(current);
  const problem = planProblem(picked, people);
  const changed = picked !== current;

  function close() {
    setPicked(current);
    onClose();
  }

  /** Saves the pick; false when it can't be saved (the sheet stays open). */
  function save(): boolean {
    if (problem) return false;
    if (PLAN_PAYMENTS) {
      // RevenueCat goes here: buy the bigger plan, then save it.
      showNotice({ title: 'Coming soon', message: 'Paid plans aren’t available yet.' });
      return false;
    }
    // Not awaited: works offline, and the Invite page updates as soon as it's saved locally.
    updateHouseholdPlan(householdId, picked).catch(reportWriteError('updateHouseholdPlan'));
    onClose();
    return true;
  }

  // Leaving with a different plan picked asks first (Josue's rule for every form).
  function requestClose() {
    if (!changed) return close();
    askToSave(save, close, {
      title: 'Change your plan?',
      message: 'You picked a different plan. Do you want to switch to it?',
    });
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={requestClose}
    >
      <View style={styles.scrim}>
        <View
          style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}
          accessibilityViewIsModal
        >
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.top}>
              <AppText variant="h1" accessibilityRole="header" style={styles.title}>
                Change plan
              </AppText>
              <IconButton
                bordered
                accessibilityLabel="Close"
                onPress={requestClose}
                icon={
                  <X size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
                }
              />
            </View>
            <AppText color="inkMuted">
              Your plan sets how many people can share this budget. Your entries, bills and goals
              stay the same.
            </AppText>
            <View style={styles.options} accessibilityRole="radiogroup">
              {planChoices(people).map((choice) => (
                <Chip
                  key={choice.id}
                  shape="tile"
                  label={choice.id === current ? `${choice.name} (now)` : choice.name}
                  subtitle={
                    choice.tooSmall ? `${choice.size} · too small for ${people}` : choice.size
                  }
                  selected={picked === choice.id}
                  onPress={() => setPicked(choice.id)}
                />
              ))}
            </View>
            {problem ? (
              <AppText color="amberInk" accessibilityLiveRegion="polite">
                {problem}
              </AppText>
            ) : null}
            <Button
              label={
                changed
                  ? `Switch to ${planChoices(people).find((c) => c.id === picked)?.name}`
                  : 'Keep this plan'
              }
              onPress={changed ? save : close}
              disabled={changed && problem !== null}
            />
          </ScrollView>
        </View>
      </View>
      <DialogHost active={visible} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    maxHeight: '92%',
    backgroundColor: colors.linen,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
  },
  content: { padding: screenPadding, gap: space.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { flex: 1 },
  options: { gap: space.sm },
});

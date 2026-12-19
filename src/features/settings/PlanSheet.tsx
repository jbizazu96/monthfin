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
import { t, useT } from '@/lib/i18n';

/**
 * Change plan (owner only, from the Invite page): Just me or Couple. A plan smaller than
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
  useT();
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
      showNotice({ title: t('invite.comingSoon'), message: t('invite.notYet') });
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
      title: t('invite.changeTitle'),
      message: t('invite.changeBody'),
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
                {t('invite.changePlan')}
              </AppText>
              <IconButton
                bordered
                accessibilityLabel={t('invite.close')}
                onPress={requestClose}
                icon={
                  <X size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
                }
              />
            </View>
            <AppText color="inkMuted">{t('invite.planIntro')}</AppText>
            <View style={styles.options} accessibilityRole="radiogroup">
              {planChoices(people).map((choice) => (
                <Chip
                  key={choice.id}
                  shape="tile"
                  label={
                    choice.id === current ? t('invite.now', { plan: choice.name }) : choice.name
                  }
                  subtitle={
                    choice.tooSmall
                      ? t('invite.tooSmall', { size: choice.size, count: people })
                      : choice.size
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
                  ? t('invite.switchTo', {
                      plan: planChoices(people).find((c) => c.id === picked)?.name ?? '',
                    })
                  : t('invite.keep')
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

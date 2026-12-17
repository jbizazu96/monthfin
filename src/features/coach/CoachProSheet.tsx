import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, DialogHost, IconButton, SegmentedControl } from '@/components';
import { showNotice } from '@/lib/dialog';
import { COACH_DAILY_LIMIT, COACH_FREE_QUESTIONS, COACH_PLANS } from '@/lib/coach';
import { formatMoney } from '@/lib/money';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import { CoachMark } from './ChatParts';

type PlanId = (typeof COACH_PLANS)[number]['id'];
type Billing = 'yearly' | 'monthly';

/** How much a year of monthly payments the yearly price saves, rounded down to whole percent. */
function yearlySaving(monthlyCents: number, yearlyCents: number): number {
  return Math.floor((1 - yearlyCents / (monthlyCents * 12)) * 100);
}

/** Until RevenueCat is in, buying shows this (Josue's choice: the sheet exists, nothing is sold). */
function comingSoon() {
  showNotice({
    title: 'Coming soon',
    message: 'Coach Pro isn’t available yet. For now, ask Coach as much as you like.',
  });
}

/**
 * The Coach Pro sheet: opens when the free questions are used up (only while limits are on).
 * Single, Couple and Family plans; couple and family prices aren't decided yet.
 */
export function CoachProSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [planId, setPlanId] = useState<PlanId>('single');
  const [billing, setBilling] = useState<Billing>('yearly');
  const plan = COACH_PLANS.find((p) => p.id === planId) ?? COACH_PLANS[0];
  const priced = plan.monthlyCents !== null && plan.yearlyCents !== null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.scrim}>
        <View
          style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}
          accessibilityViewIsModal
        >
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.top}>
              <CoachMark />
              <IconButton
                bordered
                accessibilityLabel="Close"
                onPress={onClose}
                icon={
                  <X size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
                }
              />
            </View>
            <AppText variant="h1" accessibilityRole="header">
              Keep the conversation going
            </AppText>
            <AppText color="inkMuted">
              You’ve used your {COACH_FREE_QUESTIONS} free questions. Coach Pro answers your money
              questions every day.
            </AppText>
            <View style={styles.perks}>
              {[
                `Up to ${COACH_DAILY_LIMIT} questions a day`,
                'Answers built on your own totals',
                'Past chats saved to your account',
              ].map((perk) => (
                <View key={perk} style={styles.perk}>
                  <Check
                    size={sizes.iconSmall}
                    color={colors.evergreen}
                    strokeWidth={sizes.iconStroke}
                  />
                  <AppText>{perk}</AppText>
                </View>
              ))}
            </View>

            <SegmentedControl
              accessibilityLabel="Plan"
              value={planId}
              onChange={setPlanId}
              options={COACH_PLANS.map((p) => ({ value: p.id, label: p.name }))}
            />

            {plan.monthlyCents !== null && plan.yearlyCents !== null ? (
              <View style={styles.options}>
                <PriceOption
                  selected={billing === 'yearly'}
                  onPress={() => setBilling('yearly')}
                  title="Yearly"
                  badge={`Save ${yearlySaving(plan.monthlyCents, plan.yearlyCents)}%`}
                  detail={`${formatMoney(Math.round(plan.yearlyCents / 12))} a month, billed yearly`}
                  price={formatMoney(plan.yearlyCents)}
                />
                <PriceOption
                  selected={billing === 'monthly'}
                  onPress={() => setBilling('monthly')}
                  title="Monthly"
                  detail="Cancel anytime"
                  price={formatMoney(plan.monthlyCents)}
                />
              </View>
            ) : (
              <View style={styles.later}>
                <AppText variant="bodyStrong">{plan.name} plan prices are coming soon</AppText>
                <AppText variant="caption" color="inkMuted">
                  One plan for {plan.people === 2 ? 'both of you' : 'everyone in the household'}.
                </AppText>
              </View>
            )}

            <Button label="Start Coach Pro" onPress={comingSoon} disabled={!priced} />
            <View style={styles.links}>
              <Button
                variant="text"
                label="Restore purchase"
                onPress={comingSoon}
                style={styles.link}
              />
              <Button variant="text" label="Not now" onPress={onClose} style={styles.link} />
            </View>
            <AppText variant="small" color="inkMuted" align="center">
              Billed through the App Store or Google Play. Cancel anytime in your store settings.
              Everything else in MonthFin stays free.
            </AppText>
          </ScrollView>
        </View>
      </View>
      {/* "Coming soon" opens over this sheet. */}
      <DialogHost active={visible} />
    </Modal>
  );
}

function PriceOption({
  selected,
  onPress,
  title,
  badge,
  detail,
  price,
}: {
  selected: boolean;
  onPress: () => void;
  title: string;
  badge?: string;
  detail: string;
  price: string;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${title}, ${price}. ${detail}${badge ? `. ${badge}` : ''}`}
      onPress={onPress}
      style={[styles.option, selected && styles.optionSelected]}
    >
      <View style={styles.optionText}>
        <View style={styles.optionTitle}>
          <AppText variant="bodyStrong">{title}</AppText>
          {badge ? (
            <View style={styles.badge}>
              <AppText variant="small">{badge}</AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="caption" color="inkMuted">
          {detail}
        </AppText>
      </View>
      <AppText variant="money">{price}</AppText>
    </Pressable>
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
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  perks: { gap: space.sm },
  perk: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  options: { gap: space.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: space.lg,
    minHeight: sizes.touchTarget,
  },
  optionSelected: {
    borderColor: colors.evergreen,
    borderWidth: 2,
    backgroundColor: colors.mintWash,
  },
  optionText: { flex: 1, gap: 2 },
  optionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  badge: {
    backgroundColor: colors.harvest,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  later: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.xs,
  },
  links: { flexDirection: 'row', justifyContent: 'space-between' },
  link: { paddingHorizontal: 0 },
});

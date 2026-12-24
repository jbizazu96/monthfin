import { router } from 'expo-router';
import { Check, Sparkles, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Button,
  DialogHost,
  IconButton,
  SegmentedControl,
  usePageTop,
} from '@/components';
import { showNotice } from '@/lib/dialog';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { openPage, privacyUrl, termsUrl } from '@/lib/links';
import {
  bestYearlySaving,
  billingNote,
  planPrice,
  type Billing,
  type ProPlan,
  type ProPlanId,
} from '@/lib/plans';
import { buyPlan, restorePurchases, useStorePrices } from '@/lib/purchases';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import { buyLabel, proSheetText, sheetPlans, startingPlan, type ProSheetReason } from './logic';
import { t, useT } from '@/lib/i18n';

/** Until RevenueCat is in, buying and restoring say this (nothing is sold yet). */
function comingSoon() {
  showNotice({ title: t('pro.comingSoon'), message: t('pro.comingSoonBody') });
}

function somethingWentWrong() {
  showNotice({
    tone: 'warning',
    title: t('pro.failed'),
    message: t('pro.failedBody'),
  });
}

/**
 * The MonthFin Pro sheet (design: Josue's mockup, without the free trial): why it opened,
 * Yearly or Monthly, the plan cards (Single and Couple, or only Couple for inviting), the buy
 * button, Restore purchase, Not now, and the store's small print with Terms and Privacy
 * (Apple requires them). Buying goes through src/lib/purchases.
 */
export function ProSheet({
  visible,
  reason,
  onClose,
  onBought,
}: {
  visible: boolean;
  reason: ProSheetReason;
  onClose: () => void;
  /** After a purchase, instead of the thank-you page (onboarding: its pages come first). */
  onBought?: () => void;
}) {
  useT();
  const insets = useSafeAreaInsets();
  const plans = sheetPlans(reason);
  const [picked, setPicked] = useState<ProPlanId | null>(null);
  const [billing, setBilling] = useState<Billing>('yearly');
  const [busy, setBusy] = useState(false);
  const prices = useStorePrices();
  const planId = picked && plans.some((p) => p.id === picked) ? picked : startingPlan(reason);
  const plan = plans.find((p) => p.id === planId) ?? plans[0];
  const text = proSheetText(reason);
  const store = (p: ProPlan) => prices[`${p.id}-${billing}`];
  // A page of its own: however it closes, the page under it comes back at the top (Josue's
  // rule, like going back to any page).
  const pageTop = usePageTop();
  useEffect(() => {
    if (!visible) return;
    return pageTop;
  }, [visible, pageTop]);

  async function buy() {
    if (busy) return;
    setBusy(true);
    const result = await buyPlan(plan.id, billing);
    setBusy(false);
    if (result === 'coming-soon') comingSoon();
    else if (result === 'failed') somethingWentWrong();
    else if (result === 'bought') {
      onClose();
      if (onBought) onBought();
      else router.push({ pathname: '/pro/welcome', params: { plan: plan.id } });
    }
  }

  async function restore() {
    const result = await restorePurchases();
    if (result === 'coming-soon') comingSoon();
    else if (result === 'failed') somethingWentWrong();
    else if (result === 'nothing')
      showNotice({ title: t('pro.nothing'), message: t('pro.nothingBody') });
    else {
      onClose();
      showNotice({ title: t('pro.restored'), message: t('pro.restoredBody') });
    }
  }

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
              <View style={styles.mark}>
                <Sparkles size={sizes.icon} color={colors.harvest} strokeWidth={sizes.iconStroke} />
              </View>
              <IconButton
                bordered
                accessibilityLabel={t('components.close')}
                onPress={onClose}
                icon={
                  <X size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
                }
              />
            </View>
            <AppText variant="h1" accessibilityRole="header">
              {text.title}
            </AppText>
            <AppText color="inkMuted">{text.message}</AppText>

            <SegmentedControl
              accessibilityLabel={t('pro.billing')}
              value={billing}
              onChange={setBilling}
              options={[
                { value: 'yearly', label: t('pro.yearly', { percent: bestYearlySaving(plans) }) },
                { value: 'monthly', label: t('pro.monthly') },
              ]}
            />

            <View style={styles.plans} accessibilityRole="radiogroup">
              {plans.map((p) => (
                <PlanCard
                  key={p.id}
                  plan={p}
                  billing={billing}
                  store={store(p)}
                  selected={p.id === plan.id}
                  onPress={() => setPicked(p.id)}
                />
              ))}
            </View>

            <Button label={buyLabel(plan)} onPress={buy} loading={busy} />
            <View style={styles.links}>
              <Button
                variant="text"
                label={t('pro.restore')}
                onPress={restore}
                style={styles.link}
              />
              <Button
                variant="text"
                label={t('pro.notNow')}
                onPress={onClose}
                style={styles.link}
              />
            </View>
            <AppText variant="caption" color="inkMuted" align="center">
              {billingNote(plan, billing, store(plan))}
            </AppText>
            <View style={styles.legal}>
              <Button
                variant="text"
                label={t('pro.terms')}
                onPress={() => openPage(termsUrl())}
                style={styles.link}
              />
              <Button
                variant="text"
                label={t('pro.privacy')}
                onPress={() => openPage(privacyUrl())}
                style={styles.link}
              />
            </View>
          </ScrollView>
        </View>
      </View>
      {/* "Coming soon" and other notices open over this sheet. */}
      <DialogHost active={visible} />
    </Modal>
  );
}

function PlanCard({
  plan,
  billing,
  store,
  selected,
  onPress,
}: {
  plan: ProPlan;
  billing: Billing;
  store: Parameters<typeof planPrice>[2];
  selected: boolean;
  onPress: () => void;
}) {
  const large = useLargeText();
  const price = planPrice(plan, billing, store);
  const label = [
    plan.name,
    plan.people === 2 ? t('pro.twoPeople') : null,
    t(plan.blurb),
    billing === 'yearly'
      ? t('pro.aYear', { amount: price.price })
      : t('pro.aMonth', { amount: price.price }),
    price.perMonth,
    ...plan.features.map((feature) => t(feature)),
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.card, selected && styles.cardSelected]}
    >
      <View style={[styles.cardTop, large && styles.cardTopLarge]}>
        <View style={styles.flex}>
          <View style={styles.nameRow}>
            <AppText variant="h2">{plan.name}</AppText>
            {plan.people === 2 ? (
              <View style={styles.pill}>
                <AppText variant="label">{t('pro.twoPeople')}</AppText>
              </View>
            ) : null}
          </View>
          <AppText color="inkMuted">{t(plan.blurb)}</AppText>
        </View>
        <View style={large ? undefined : styles.priceBox}>
          <AppText>
            <AppText variant="money">{price.price}</AppText>
            <AppText color="inkMuted"> {price.per}</AppText>
          </AppText>
          {price.perMonth ? (
            <AppText variant="caption" color="inkMuted">
              {price.perMonth}
            </AppText>
          ) : null}
        </View>
      </View>
      <View style={styles.features}>
        {plan.features.map((feature) => (
          <View key={feature} style={styles.feature}>
            <Check size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            <AppText style={styles.flex}>{t(feature)}</AppText>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    maxHeight: '94%',
    backgroundColor: colors.linen,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
  },
  content: { padding: screenPadding, gap: space.md },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  mark: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plans: { gap: space.md },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
  },
  cardSelected: {
    borderColor: colors.evergreen,
    borderWidth: 2,
    backgroundColor: colors.mintWash,
  },
  cardTop: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  cardTopLarge: { flexDirection: 'column', gap: space.xs },
  flex: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  pill: {
    backgroundColor: colors.harvest,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  priceBox: { alignItems: 'flex-end' },
  features: { gap: space.sm },
  feature: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  links: { flexDirection: 'row', justifyContent: 'space-between' },
  legal: { flexDirection: 'row', justifyContent: 'center', gap: space.lg },
  link: { paddingHorizontal: space.lg },
});

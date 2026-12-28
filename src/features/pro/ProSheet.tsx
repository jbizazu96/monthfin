import { router } from 'expo-router';
import {
  CalendarCheck,
  CalendarClock,
  CalendarRange,
  ChartNoAxesColumn,
  Check,
  Download,
  FileText,
  History,
  LayoutGrid,
  MessageCircle,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Button,
  Card,
  DialogHost,
  IconButton,
  RowIcon,
  SegmentedControl,
  usePageTop,
  type RowIconTint,
} from '@/components';
import { featureParams } from '@/features/coach/logic';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import type { TextKey } from '@/lib/i18n';
import { showNotice } from '@/lib/dialog';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { openPage, privacyUrl, termsUrl } from '@/lib/links';
import {
  bestYearlySaving,
  billingNote,
  TRIAL_DAYS,
  planPrice,
  yearlySavingPercent,
  type Billing,
  type ProPlan,
  type ProPlanId,
} from '@/lib/plans';
import { buyPlan, restorePurchases, useStoreOffer } from '@/lib/purchases';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import {
  buyLabel,
  offersEveryPlan,
  proSheetText,
  sheetPlans,
  startingPlan,
  type ProSheetReason,
} from './logic';
import { t, useT } from '@/lib/i18n';
import { NoRevealProvider } from '@/components/revealMissing';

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
 * The plans sheet (design: Josue's mockup): why it opened, Yearly or Monthly, the plan cards
 * (every plan, MonthFin Pro's two, or only Couple for inviting), the buy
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
  // A page of its own: however it closes, the page under it comes back at the top (Josue's
  // rule, like going back to any page).
  const pageTop = usePageTop();
  useEffect(() => {
    if (!visible) return;
    return pageTop;
  }, [visible, pageTop]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <NoRevealProvider value={null}>
        <View style={styles.scrim}>
          <View
            // Starts under the status bar (the island on iPhone) and scrolls to the screen's very
            // bottom, with the room for the home bar inside the list, so nothing looks cut off.
            style={[styles.sheet, { marginTop: insets.top + space.sm }]}
            accessibilityViewIsModal
          >
            <ScrollView
              contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.top}>
                <IconButton
                  bordered
                  accessibilityLabel={t('components.close')}
                  onPress={onClose}
                  icon={
                    <X size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
                  }
                />
              </View>
              <ProPlans reason={reason} onClose={onClose} onBought={onBought} />
            </ScrollView>
          </View>
        </View>
        {/* "Coming soon" and other notices open over this sheet. */}
        <DialogHost active={visible} />
      </NoRevealProvider>
    </Modal>
  );
}

/** What every plan includes (MonthFin Essential), when the sheet offers it. */
const BASE_FEATURES: readonly { key: TextKey; icon: LucideIcon; tint: RowIconTint }[] = [
  { key: 'pro.fWhole', icon: LayoutGrid, tint: 'green' },
  { key: 'pro.fCoachMonth', icon: MessageCircle, tint: 'blue' },
  { key: 'pro.fFreeHistory', icon: CalendarRange, tint: 'purple' },
  { key: 'pro.fExport', icon: Download, tint: 'teal' },
];

/** The Pro features in "What you get", each with its round icon. */
const PRO_FEATURES: readonly { key: TextKey; icon: LucideIcon; tint: RowIconTint }[] = [
  { key: 'pro.fCoachPro', icon: MessageCircle, tint: 'green' },
  { key: 'pro.fCharts', icon: ChartNoAxesColumn, tint: 'blue' },
  { key: 'pro.fLookBack', icon: History, tint: 'purple' },
  { key: 'pro.fAllHistory', icon: CalendarRange, tint: 'teal' },
  { key: 'pro.fReport', icon: FileText, tint: 'clay' },
  { key: 'pro.fYearReview', icon: CalendarCheck, tint: 'amber' },
];

/**
 * What the sheet holds, from the title to Terms and Privacy. Also shown right on a page (Coach,
 * once the free questions of the month are used): then there is no Not now (`onClose` left out).
 * Look (Josue's request): a green gradient card with why it opened, "What you get" once with
 * round icons, then short plan cards with a radio circle and the yearly saving, and the button
 * right under them.
 */
export function ProPlans({
  reason,
  onClose,
  onBought,
  onRestored,
  note,
}: {
  reason: ProSheetReason;
  onClose?: () => void;
  onBought?: () => void;
  /** After "Restore purchase" found a plan (onboarding: save and open Home). */
  onRestored?: () => void;
  /** A line under the message (Coach: when the questions come back). */
  note?: string;
}) {
  useT();
  const plans = sheetPlans(reason);
  const [picked, setPicked] = useState<ProPlanId | null>(null);
  // Monthly first (Josue's choice, Dec 26, 2026): a trial that turns into a yearly charge
  // surprises people; Yearly and its saving sit one tap away.
  const [billing, setBilling] = useState<Billing>('monthly');
  const [busy, setBusy] = useState(false);
  const offer = useStoreOffer();
  const prices = offer.prices;
  const everyPlan = offersEveryPlan(reason);
  const planId = picked && plans.some((p) => p.id === picked) ? picked : startingPlan(reason);
  const plan = plans.find((p) => p.id === planId) ?? plans[0];
  // The free trial of the plan and billing picked, as the store says. Until it answers (or with
  // no store), say what a new account gets: the free trial.
  const trial = offer.trials ? offer.trials[`${plan.id}-${billing}`] === true : true;
  const text = proSheetText(reason, trial);
  const store = (p: ProPlan) => prices[`${p.id}-${billing}`];

  async function buy() {
    if (busy) return;
    setBusy(true);
    const result = await buyPlan(plan.id, billing);
    setBusy(false);
    if (result === 'coming-soon') comingSoon();
    else if (result === 'failed') somethingWentWrong();
    else if (result === 'bought') {
      onClose?.();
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
      onClose?.();
      if (onRestored) onRestored();
      else showNotice({ title: t('pro.restored'), message: t('pro.restoredBody') });
    }
  }

  return (
    <View style={styles.plansBlock}>
      <Rise order={0}>
        <Card tone="green" style={styles.hero}>
          <HeroGradient />
          <View style={styles.heroTop}>
            <View style={styles.heroMark}>
              <Sparkles
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            </View>
            <AppText variant="label" color="harvest">
              {t('pro.brand')}
            </AppText>
          </View>
          <AppText variant="h1" color="white" accessibilityRole="header">
            {text.title}
          </AppText>
          <AppText color="onGreenMuted">{text.message}</AppText>
          {note ? (
            <View style={styles.heroChip}>
              <CalendarClock size={14} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
              <AppText variant="label" color="evergreen" style={styles.flexShrink}>
                {note}
              </AppText>
            </View>
          ) : null}
        </Card>
      </Rise>

      <Rise order={1} style={styles.section}>
        <AppText variant="h2" accessibilityRole="header">
          {everyPlan ? t('pro.everyPlan') : t('pro.whatYouGet')}
        </AppText>
        <Card style={styles.featureCard}>
          {(everyPlan ? BASE_FEATURES : PRO_FEATURES).map((feature) => (
            <View key={feature.key} style={styles.featureRow}>
              <RowIcon icon={feature.icon} tint={feature.tint} />
              <AppText style={styles.flex}>{t(feature.key, featureParams())}</AppText>
            </View>
          ))}
        </Card>
      </Rise>

      <Rise order={2} style={styles.section}>
        <AppText variant="h2" accessibilityRole="header">
          {plans.length > 1 ? t('pro.choosePlan') : t('pro.yourPlanChoice')}
        </AppText>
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
              showFeatures
              onPress={() => setPicked(p.id)}
            />
          ))}
        </View>
      </Rise>

      <Rise order={3} style={styles.section}>
        <Button label={buyLabel(plan, trial)} onPress={buy} loading={busy} />
        <AppText variant="caption" color="inkMuted" align="center">
          {billingNote(plan, billing, store(plan), trial ? TRIAL_DAYS : 0)}
        </AppText>
        <View style={onClose ? styles.links : styles.linksCentered}>
          <Button variant="text" label={t('pro.restore')} onPress={restore} style={styles.link} />
          {onClose ? (
            <Button variant="text" label={t('pro.notNow')} onPress={onClose} style={styles.link} />
          ) : null}
        </View>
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
      </Rise>
    </View>
  );
}

function PlanCard({
  plan,
  billing,
  store,
  selected,
  showFeatures,
  onPress,
}: {
  plan: ProPlan;
  billing: Billing;
  store: Parameters<typeof planPrice>[2];
  selected: boolean;
  /** Its own lines under it (what "What you get" above doesn't already say). */
  showFeatures: boolean;
  onPress: () => void;
}) {
  const large = useLargeText();
  const price = planPrice(plan, billing, store);
  const saving =
    billing === 'yearly' ? yearlySavingPercent(plan.monthlyCents, plan.yearlyCents) : 0;
  const extras = showFeatures ? plan.features : [];
  const label = [
    plan.name,
    plan.people === 2 ? t('pro.twoPeople') : null,
    t(plan.blurb),
    billing === 'yearly'
      ? t('pro.aYear', { amount: price.price })
      : t('pro.aMonth', { amount: price.price }),
    price.perMonth,
    saving ? t('pro.savePercent', { percent: saving }) : null,
    ...plan.features.map((feature) => t(feature, featureParams())),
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
        <View style={styles.nameSide}>
          <View style={[styles.radio, selected && styles.radioOn]}>
            {selected ? <Check size={14} color={colors.white} strokeWidth={3} /> : null}
          </View>
          <View style={styles.flex}>
            <View style={styles.nameRow}>
              <AppText variant="h2">{plan.name}</AppText>
              {plan.people === 2 ? (
                <View style={styles.peoplePill}>
                  <Users size={12} color={colors.ink} strokeWidth={sizes.iconStroke} />
                  <AppText variant="small">{t('pro.twoPeople')}</AppText>
                </View>
              ) : null}
            </View>
            <AppText variant="caption" color="inkMuted">
              {t(plan.blurb)}
            </AppText>
          </View>
        </View>
        <View style={large ? styles.priceLarge : styles.priceBox}>
          <AppText>
            <AppText variant="money">{price.price}</AppText>
            <AppText variant="caption" color="inkMuted">
              {' '}
              {price.per}
            </AppText>
          </AppText>
          {price.perMonth ? (
            <AppText variant="caption" color="inkMuted">
              {price.perMonth}
            </AppText>
          ) : null}
          {saving ? (
            <View style={styles.saveTag}>
              <AppText variant="small" color="amberInk">
                {t('pro.savePercent', { percent: saving })}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
      {extras.length ? (
        <View style={styles.features}>
          {extras.map((feature) => (
            <View key={feature} style={styles.feature}>
              <Check
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
              <AppText variant="caption" style={styles.flex}>
                {t(feature, featureParams())}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    flexShrink: 1,
    backgroundColor: colors.linen,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
  },
  content: { padding: screenPadding, gap: space.md },
  top: { flexDirection: 'row', justifyContent: 'flex-end' },
  plansBlock: { gap: space.xl },
  section: { gap: space.md },
  hero: { gap: space.sm, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  heroMark: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginTop: space.xs,
    backgroundColor: colors.mintWash,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  flexShrink: { flexShrink: 1 },
  featureCard: { gap: space.md },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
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
  cardTopLarge: { flexDirection: 'column', gap: space.sm },
  nameSide: { flex: 1, flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  radio: {
    width: 24,
    height: 24,
    marginTop: 2,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.evergreen, backgroundColor: colors.evergreen },
  flex: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  peoplePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.harvest,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  priceBox: { alignItems: 'flex-end', gap: 2 },
  priceLarge: { gap: 2, paddingLeft: 24 + space.md },
  saveTag: {
    marginTop: space.xs,
    alignSelf: 'flex-end',
    backgroundColor: colors.amberWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  features: {
    gap: space.sm,
    paddingLeft: 24 + space.md,
  },
  feature: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  links: { flexDirection: 'row', justifyContent: 'space-between' },
  linksCentered: { flexDirection: 'row', justifyContent: 'center' },
  legal: { flexDirection: 'row', justifyContent: 'center', gap: space.lg },
  link: { paddingHorizontal: space.lg },
});

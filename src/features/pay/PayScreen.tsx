import { router } from 'expo-router';
import { Calculator } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  MissingBox,
  MoneyInput,
  NavHeader,
  Screen,
  StepTitle,
  TextField,
} from '@/components';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { PAY_LIMITS, type PayBasis } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { colors, radius, sizes, space } from '@/theme';

import {
  payMissing,
  payMissingText,
  payQuestions,
  readPayForm,
  startPayForm,
  toPayParams,
  type PayForm,
} from './logic';
import { t, useT } from '@/lib/i18n';

function bases(): { value: PayBasis; label: string }[] {
  return [
    { value: 'hourly', label: t('pay.byTheHour') },
    { value: 'yearly', label: t('pay.salary') },
  ];
}

// French types 37,5 for 37.5: the comma stays as typed.
const digits = (text: string) => text.replace(/[^0-9.,]/g, '');

type Missing = ReturnType<typeof payMissing>;

/**
 * Pay calculator, step 1 (design: MonthFin-pay-calculator-flow.pdf). How they're paid (by the
 * hour or a yearly salary, nothing picked for them), the amount, the hours they work a week
 * (typed, no guess), overtime for hourly pay; a year is always 52 weeks.
 * A calculator only: nothing is saved, so leaving never asks.
 */
export function PayScreen() {
  useT();
  const [form, setForm] = useState<PayForm>(() => startPayForm());
  const { problem, problemField, input } = readPayForm(form);
  // What's missing, shown once "See my pay" is tapped (the button is never greyed out).
  const [missing, setMissing] = useState<Missing>([]);
  const hourly = form.basis === 'hourly';
  const amountLabel =
    form.basis === null ? t('pay.yourPayAmount') : hourly ? t('pay.payAnHour') : t('pay.salary');

  const change = (changes: Partial<PayForm>) => {
    setForm({ ...form, ...changes });
    setMissing([]);
  };

  function seeMyPay() {
    if (input) {
      router.push({ pathname: '/pay/result', params: toPayParams(input) });
      return;
    }
    if (problem) return; // Already shown, with its box outlined.
    setMissing(payMissing(form));
  }

  const message = problem ?? (missing.length > 0 ? payMissingText(form, missing[0]) : null);

  return (
    <Screen
      floatFooter
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floating={
        <AskCoachButton title={t('pay.askCoach')} questions={payQuestions({ kind: 'start' })} />
      }
      footer={
        <>
          <Button label={t('pay.seeMyPay')} onPress={seeMyPay} />
          <AppText variant="caption" color="inkMuted" align="center" style={styles.footerNote}>
            {t('pay.onlyCalculator')}
          </AppText>
        </>
      }
    >
      <NavHeader
        title={t('pay.title')}
        left={{ label: t('common.back'), onPress: () => goBack('/') }}
      />

      <Rise order={0}>
        <Card tone="mint" style={styles.intro}>
          <View style={styles.introIcon} importantForAccessibility="no-hide-descendants">
            <Calculator size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          </View>
          <AppText style={styles.flex}>{t('pay.intro')}</AppText>
        </Card>
      </Rise>

      <Rise order={1}>
        <View style={styles.field}>
          <StepTitle n={1} title={t('pay.howPaid')} />
          <MissingBox missing={missing.includes('basis')}>
            <GlassSwitch
              options={bases()}
              value={form.basis}
              onChange={(basis) => {
                if (basis === form.basis) return;
                // The first pick keeps what they typed; switching later empties the amount,
                // which means something else for the other way of being paid.
                change({ basis, amountCents: form.basis === null ? form.amountCents : null });
              }}
              accessibilityLabel={t('pay.howPaid')}
            />
          </MissingBox>
        </View>
      </Rise>

      <Rise order={2}>
        <View style={styles.group}>
          <StepTitle n={2} title={t('pay.yourNumbers')} />
          <View style={styles.field}>
            <AppText variant="label" color="inkMuted">
              {amountLabel}
            </AppText>
            <MoneyInput
              size="field"
              cents={form.amountCents}
              placeholder={form.basis === 'yearly' ? 6000000 : 2300}
              onChange={(amountCents) => change({ amountCents })}
              accessibilityLabel={amountLabel}
              error={missing.includes('amount')}
            />
          </View>

          <TextField
            label={t('pay.hoursAWeek')}
            placeholder={t('pay.hoursExample')}
            value={form.hours}
            onChangeText={(hours) => change({ hours: digits(hours) })}
            keyboardType="decimal-pad"
            inputMode="decimal"
            maxLength={5}
            hint={t('pay.hoursHint')}
            error={missing.includes('hours') || problemField === 'hours'}
          />

          {hourly ? (
            <TextField
              label={t('pay.overtime')}
              placeholder={t('pay.overtimeExample')}
              value={form.overtime}
              onChangeText={(overtime) => change({ overtime: digits(overtime) })}
              keyboardType="decimal-pad"
              inputMode="decimal"
              maxLength={4}
              hint={t('pay.overtimeHint', { max: PAY_LIMITS.overtime })}
              error={problemField === 'overtime'}
            />
          ) : null}
        </View>
      </Rise>

      {message ? (
        <AppText color="overInk" accessibilityLiveRegion="polite">
          {message}
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The note by the floating button: on its own white card, so the page under it doesn't show through.
  footerNote: {
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    overflow: 'hidden',
  },
  flex: { flex: 1 },
  field: { gap: space.sm },
  group: { gap: space.lg },
  intro: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  introIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

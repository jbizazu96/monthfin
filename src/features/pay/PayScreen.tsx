import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, MoneyInput, NavHeader, Screen, TextField } from '@/components';
// Its own import: the animation library would load in every test that uses the components.
import { GlassSwitch } from '@/components/GlassSwitch';
import { PAY_LIMITS, type PayBasis } from '@/lib/money';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { goBack } from '@/lib/navigation';
import { colors, radius, space } from '@/theme';

import { readPayForm, startPayForm, toPayParams, type PayForm, payQuestions } from './logic';
import { t, useT } from '@/lib/i18n';

function bases(): { value: PayBasis; label: string }[] {
  return [
    { value: 'hourly', label: t('pay.byTheHour') },
    { value: 'yearly', label: t('pay.salary') },
  ];
}

// French types 37,5 for 37.5: the comma stays as typed.
const digits = (text: string) => text.replace(/[^0-9.,]/g, '');

/**
 * Pay calculator, step 1 (design: MonthFin-pay-calculator-flow.pdf). Hourly rate or yearly
 * salary (hourly first), the hours they work a week (typed, no guess), overtime for hourly pay;
 * a year is always 52 weeks.
 * A calculator only: nothing is saved, so leaving never asks.
 */
export function PayScreen() {
  useT();
  const [form, setForm] = useState<PayForm>(() => startPayForm());
  const { problem, problemField, input } = readPayForm(form);
  // What's missing, shown once "See my pay" is tapped (the button is never greyed out).
  const [missing, setMissing] = useState<'amount' | 'hours' | null>(null);
  const hourly = form.basis === 'hourly';

  const change = (changes: Partial<PayForm>) => {
    setForm({ ...form, ...changes });
    setMissing(null);
  };

  function seeMyPay() {
    if (input) {
      router.push({ pathname: '/pay/result', params: toPayParams(input) });
      return;
    }
    if (problem) return; // Already shown, with its box outlined.
    setMissing(!form.amountCents ? 'amount' : 'hours');
  }

  return (
    <Screen
      floatFooter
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
      <AppText color="inkMuted">{t('pay.intro')}</AppText>

      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          {t('pay.howPaid')}
        </AppText>
        <GlassSwitch
          options={bases()}
          value={form.basis}
          // The amount means something else for the other way of being paid, so it empties.
          onChange={(basis) =>
            basis !== form.basis && setForm({ ...form, basis, amountCents: null })
          }
          accessibilityLabel={t('pay.howPaid')}
        />
      </View>

      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          {hourly ? t('pay.payAnHour') : t('pay.salary')}
        </AppText>
        <MoneyInput
          size="field"
          cents={form.amountCents}
          placeholder={hourly ? 2300 : 6000000}
          onChange={(amountCents) => change({ amountCents })}
          accessibilityLabel={hourly ? t('pay.payAnHour') : t('pay.salary')}
          error={missing === 'amount'}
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
        error={missing === 'hours' ? t('pay.typeHours') : problemField === 'hours'}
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

      {problem || missing === 'amount' ? (
        <AppText color="overInk" accessibilityLiveRegion="polite">
          {problem ?? (hourly ? t('pay.typeHourly') : t('pay.typeSalary'))}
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
  field: { gap: space.xs + 2 },
});

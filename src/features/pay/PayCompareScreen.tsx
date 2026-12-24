import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, MoneyInput, NavHeader, Screen } from '@/components';
import { useRecurring } from '@/lib/firebase';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { useLargeText } from '@/lib/hooks/useLargeText';
import type { PayFrequency } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { space } from '@/theme';
import type { Cents } from '@/types';

import {
  FREQUENCIES,
  frequencyLabel,
  fromPayParams,
  paycheckFrequency,
  toPayParams,
  payQuestions,
} from './logic';
import { t, useT } from '@/lib/i18n';

/**
 * Pay calculator, step 3 (optional): instead of estimating taxes, the take-home from one real
 * paycheck: just what they received.
 */
export function PayCompareScreen() {
  useT();
  const params = useLocalSearchParams<Record<string, string>>();
  const input = fromPayParams(params);
  const large = useLargeText();
  const session = useHousehold();
  const recurring = useRecurring(session?.household.id ?? '');
  // Starts on how often their own paycheck comes (set in onboarding), until they pick one.
  const [picked, setPicked] = useState<PayFrequency | null>(null);
  const frequency = picked ?? paycheckFrequency(recurring ?? [], session?.user.uid ?? '');
  const [takeHome, setTakeHome] = useState<Cents | null>(null);
  // Shown once Compare is tapped without an amount (the button is never greyed out).
  const [missing, setMissing] = useState(false);

  if (!input) {
    return (
      <Screen>
        <NavHeader
          title={t('pay.compareTitle')}
          left={{ label: t('common.back'), onPress: () => goBack('/pay') }}
        />
        <AppText color="inkMuted">{t('pay.typeFirst')}</AppText>
      </Screen>
    );
  }

  return (
    <Screen
      floatFooter
      floating={
        <AskCoachButton title={t('pay.askCoach')} questions={payQuestions({ kind: 'compare' })} />
      }
      footer={
        <>
          <Button
            label={t('pay.compare')}
            onPress={() => {
              if (!takeHome) {
                setMissing(true);
                return;
              }
              router.push({
                pathname: '/pay/keep',
                params: { ...toPayParams(input), freq: frequency, take: String(takeHome) },
              });
            }}
          />
          <Button
            variant="dangerText"
            label={t('pay.cancel')}
            accessibilityHint={t('pay.goesHome')}
            onPress={() => router.dismissTo('/')}
          />
        </>
      }
    >
      <NavHeader
        title={t('pay.compareTitle')}
        left={{ label: t('common.back'), onPress: () => goBack('/pay') }}
      />
      <AppText color="inkMuted">{t('pay.compareIntro')}</AppText>

      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          {t('pay.howOften')}
        </AppText>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {FREQUENCIES.map((option) => (
            <View key={option} style={large ? styles.full : styles.cell}>
              <Chip
                shape="tile"
                label={frequencyLabel(option)}
                selected={option === frequency}
                onPress={() => setPicked(option)}
              />
            </View>
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <AppText variant="label" color="inkMuted">
          {t('pay.received')}
        </AppText>
        <MoneyInput
          size="field"
          cents={takeHome}
          placeholder={187000}
          onChange={(cents) => {
            setTakeHome(cents);
            setMissing(false);
          }}
          error={missing}
          accessibilityLabel={t('pay.received')}
        />
        {missing ? (
          <AppText color="overInk" accessibilityLiveRegion="polite">
            {t('pay.typeReceived')}
          </AppText>
        ) : null}
        <AppText variant="caption" color="inkMuted">
          {t('pay.netPay')}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs + 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Two a row.
  cell: { flexBasis: '45%', flexGrow: 1 },
  full: { flexBasis: '100%' },
});

import { router, useLocalSearchParams } from 'expo-router';
import { Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  Chip,
  MissingBox,
  MoneyInput,
  NavHeader,
  Screen,
  StepTitle,
} from '@/components';
import { AskCoachButton } from '@/features/coach/AskCoachButton';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { useLargeText } from '@/lib/hooks/useLargeText';
import type { PayFrequency } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { colors, sizes, space } from '@/theme';
import type { Cents } from '@/types';

import { FREQUENCIES, frequencyLabel, fromPayParams, payQuestions, toPayParams } from './logic';
import { t, useT } from '@/lib/i18n';

/**
 * Pay calculator, step 3 (optional): instead of estimating taxes, the take-home from one real
 * paycheck. How often it comes and what they received are both theirs to pick and type
 * (Josue's rule: nothing is picked for them); Compare outlines whatever is missing.
 */
export function PayCompareScreen() {
  useT();
  const params = useLocalSearchParams<Record<string, string>>();
  const input = fromPayParams(params);
  const large = useLargeText();
  const [frequency, setFrequency] = useState<PayFrequency | null>(null);
  const [takeHome, setTakeHome] = useState<Cents | null>(null);
  // Shown once Compare is tapped with something missing (the button is never greyed out).
  const [missing, setMissing] = useState<{ often: boolean; amount: boolean }>({
    often: false,
    amount: false,
  });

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

  function compare() {
    if (!input) return;
    if (!frequency || !takeHome) {
      setMissing({ often: !frequency, amount: !takeHome });
      return;
    }
    router.push({
      pathname: '/pay/keep',
      params: { ...toPayParams(input), freq: frequency, take: String(takeHome) },
    });
  }

  return (
    <Screen
      floatFooter
      backdrop={<WashBackdrop color={colors.mintWash} />}
      floating={
        <AskCoachButton title={t('pay.askCoach')} questions={payQuestions({ kind: 'compare' })} />
      }
      footer={
        <>
          <Button label={t('pay.compare')} onPress={compare} />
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

      <Rise order={0}>
        <Card tone="mint" style={styles.intro}>
          <View style={styles.introIcon} importantForAccessibility="no-hide-descendants">
            <Wallet size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
          </View>
          <AppText style={styles.flex}>{t('pay.compareIntro')}</AppText>
        </Card>
      </Rise>

      <Rise order={1}>
        <View style={styles.field}>
          <StepTitle n={1} title={t('pay.howOften')} />
          <MissingBox missing={missing.often}>
            <View style={styles.grid} accessibilityRole="radiogroup">
              {FREQUENCIES.map((option) => (
                <View key={option} style={large ? styles.full : styles.cell}>
                  <Chip
                    shape="tile"
                    label={frequencyLabel(option)}
                    selected={option === frequency}
                    onPress={() => {
                      setFrequency(option);
                      setMissing((m) => ({ ...m, often: false }));
                    }}
                  />
                </View>
              ))}
            </View>
          </MissingBox>
        </View>
      </Rise>

      <Rise order={2}>
        <View style={styles.field}>
          <StepTitle n={2} title={t('pay.received')} />
          <MoneyInput
            size="field"
            cents={takeHome}
            placeholder={187000}
            onChange={(cents) => {
              setTakeHome(cents);
              setMissing((m) => ({ ...m, amount: false }));
            }}
            error={missing.amount}
            accessibilityLabel={t('pay.received')}
          />
          <AppText variant="caption" color="inkMuted">
            {t('pay.netPay')}
          </AppText>
        </View>
      </Rise>

      {missing.often || missing.amount ? (
        <AppText color="overInk" accessibilityLiveRegion="polite">
          {missing.often ? t('pay.pickOften') : t('pay.typeReceived')}
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: space.sm },
  intro: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  introIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Two a row.
  cell: { flexBasis: '45%', flexGrow: 1 },
  full: { flexBasis: '100%' },
});

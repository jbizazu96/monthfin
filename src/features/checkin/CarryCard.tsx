import { CalendarArrowRight } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AmountSheet, AppText, Button, Card, RowIcon } from '@/components';
import { t, useT } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { space } from '@/theme';
import type { Cents } from '@/types';

import type { CarryPick } from './logic';

/**
 * The check-in plan's "Money left from December" card (Josue's request): carry what's left
 * into the month being planned. It adds to that month's money left and is never income.
 * Nothing is picked for the person; the pick is written with "Save January plan", and the
 * carried amount can be changed later in Edit entry (All entries).
 */
export function CarryCard({
  month,
  nextMonth,
  availableCents,
  existingCents,
  monthStillOpen,
  pick,
  onPick,
}: {
  /** The month checked in ("December"). */
  month: string;
  /** The month being planned ("January"). */
  nextMonth: string;
  /** What the checked-in month has left, carry included (can be below zero). */
  availableCents: Cents;
  /** What is already carried into the planned month, or null. */
  existingCents: Cents | null;
  monthStillOpen: boolean;
  pick: CarryPick;
  onPick: (pick: CarryPick) => void;
}) {
  useT();
  const [typing, setTyping] = useState(false);
  const money = (cents: Cents) => formatMoney(cents, { whole: cents % 100 === 0 });
  const left = Math.max(0, availableCents);
  const typed = pick?.kind === 'amount' ? pick.cents : null;

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <RowIcon icon={CalendarArrowRight} tint="teal" />
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          {t('carry.cardTitle', { month })}
        </AppText>
      </View>
      <AppText>
        {existingCents !== null
          ? t('carry.cardExisting', { amount: money(existingCents), month: nextMonth })
          : t('carry.cardBody', { month, amount: money(left), next: nextMonth })}
      </AppText>
      {monthStillOpen && left > 0 ? (
        <AppText variant="caption" color="inkMuted">
          {t('carry.cardOpen', { month })}
        </AppText>
      ) : null}

      {left > 0 && left !== existingCents ? (
        <Button
          variant={pick?.kind === 'all' ? 'primary' : 'secondary'}
          label={t('carry.carryAll', { amount: money(left) })}
          onPress={() => onPick({ kind: 'all' })}
        />
      ) : null}
      <Button
        variant={typed !== null ? 'primary' : 'secondary'}
        label={
          typed !== null
            ? t('carry.carryTyped', { amount: money(typed) })
            : t(existingCents !== null ? 'carry.changeAmount' : 'carry.carryOther')
        }
        onPress={() => setTyping(true)}
      />
      <Button
        variant={pick?.kind === 'none' ? 'danger' : 'dangerSecondary'}
        label={t(existingCents !== null ? 'carry.stopCarry' : 'carry.noCarry')}
        onPress={() => onPick({ kind: 'none' })}
      />
      <AppText variant="caption" color="inkMuted">
        {t('carry.cardEdit', { month: nextMonth })}
      </AppText>

      <AmountSheet
        visible={typing}
        title={t('carry.sheetTitle', { month: nextMonth })}
        startCents={typed ?? existingCents ?? (left > 0 ? left : undefined)}
        hint={left > 0 ? t('carry.sheetHint', { month, amount: money(left) }) : undefined}
        onCancel={() => setTyping(false)}
        onSave={(cents) => {
          setTyping(false);
          onPick({ kind: 'amount', cents });
        }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});

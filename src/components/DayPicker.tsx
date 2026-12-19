import { addDays } from 'date-fns';
import { ScrollView, StyleSheet, View } from 'react-native';

import { formatDate, parseDateKey, toDateKey } from '@/lib/money';
import { t, useT } from '@/lib/i18n';
import { space } from '@/theme';
import type { DateKey } from '@/types';

import { AppText } from './AppText';
import { Chip } from './Chip';

interface Props {
  label: string;
  value: DateKey;
  onChange: (value: DateKey) => void;
  today: DateKey;
  /** How many days to offer, today included. */
  days: number;
  /** 'ahead' (default): today and later. 'back': today and earlier, for things that happened. */
  direction?: 'ahead' | 'back';
}

function dayLabel(date: Date, key: DateKey, today: DateKey): string {
  if (key === today) return t('dates.today');
  if (key === toDateKey(addDays(parseDateKey(today), -1))) return t('dates.yesterday');
  return formatDate(date, t('dates.dayShort'));
}

/** A row of days to pick from. Simple and needs no date-picker library. */
export function DayPicker({ label, value, onChange, today, days, direction = 'ahead' }: Props) {
  // Re-render in a new language (the day names come from `t`).
  useT();
  const start = parseDateKey(today);
  const step = direction === 'ahead' ? 1 : -1;
  const options = Array.from({ length: days }, (_, index) => addDays(start, index * step));
  return (
    <View style={styles.container}>
      <AppText variant="caption" color="inkMuted">
        {label}
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {options.map((date) => {
          const key = toDateKey(date);
          return (
            <Chip
              key={key}
              label={dayLabel(date, key, today)}
              accessibilityLabel={formatDate(date, t('dates.dayLong'))}
              selected={key === value}
              onPress={() => onChange(key)}
            />
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xs + 2 },
  row: { gap: space.sm, paddingRight: space.lg },
});

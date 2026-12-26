import { addMonths, isAfter, isBefore, startOfMonth } from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDate, formatMonth, parseDateKey, toDateKey, toMonthKey } from '@/lib/money';
import { t, useT } from '@/lib/i18n';
import { colors, radius, screenPadding, sizes, space } from '@/theme';
import type { DateKey } from '@/types';

import { AppText } from './AppText';
import { monthGrid } from './calendarGrid';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { useRevealWhenMissing } from './revealMissing';

interface Props {
  label: string;
  value: DateKey | null;
  onChange: (value: DateKey) => void;
  /** Shown when nothing is picked yet, e.g. "Pick a date". */
  placeholder?: string;
  /** Earliest and latest dates that can be picked (inclusive). */
  min?: DateKey;
  max?: DateKey;
  /** Extra line under the box, e.g. "Every month on the 15th". */
  hint?: string;
  /** A message under the box, or true for the red outline only (the message is elsewhere). */
  error?: string | boolean | null;
}

/** A box that opens a month calendar. Needs no date-picker library. */
export function DateField({ label, value, onChange, placeholder, min, max, hint, error }: Props) {
  // Re-render in a new language; the texts below come from `t`.
  useT();
  const [open, setOpen] = useState(false);
  const shown = value ? formatDate(parseDateKey(value), t('dates.day')) : null;
  const revealRef = useRevealWhenMissing(!!error);
  return (
    <View ref={revealRef} style={styles.container}>
      <AppText variant="label" color="inkMuted">
        {label}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown ?? t('components.notPicked')}`}
        accessibilityHint={t('components.opensCalendar')}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.box, !!error && styles.errorBox, pressed && styles.pressed]}
      >
        <AppText color={shown ? 'ink' : 'placeholder'} style={styles.flex}>
          {shown ?? placeholder ?? t('components.pickDate')}
        </AppText>
        <CalendarDays
          size={sizes.iconSmall}
          color={colors.evergreen}
          strokeWidth={sizes.iconStroke}
        />
      </Pressable>
      {typeof error === 'string' && error ? (
        <AppText variant="caption" color="overInk" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" color="inkMuted">
          {hint}
        </AppText>
      ) : null}
      <Modal
        visible={open}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        {open ? (
          <CalendarSheet
            title={label}
            value={value}
            min={min}
            max={max}
            onPick={(date) => {
              onChange(date);
              setOpen(false);
            }}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </Modal>
    </View>
  );
}

interface SheetProps {
  title: string;
  value: DateKey | null;
  min?: DateKey;
  max?: DateKey;
  onPick: (value: DateKey) => void;
  onClose: () => void;
}

function CalendarSheet({ title, value, min, max, onPick, onClose }: SheetProps) {
  const insets = useSafeAreaInsets();
  const minDate = min ? parseDateKey(min) : null;
  const maxDate = max ? parseDateKey(max) : null;
  const [month, setMonth] = useState(() =>
    startOfMonth(value ? parseDateKey(value) : (minDate ?? new Date())),
  );
  const canGoBack = !minDate || isAfter(month, startOfMonth(minDate));
  const canGoAhead = !maxDate || isBefore(month, startOfMonth(maxDate));
  const outOfRange = (date: Date) =>
    (minDate !== null && isBefore(date, minDate)) || (maxDate !== null && isAfter(date, maxDate));

  return (
    <View style={styles.scrim}>
      <Pressable
        style={styles.flex}
        accessibilityRole="button"
        accessibilityLabel={t('components.closeCalendar')}
        onPress={onClose}
      />
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}
        accessibilityViewIsModal
      >
        <AppText variant="h2" accessibilityRole="header">
          {title}
        </AppText>
        <View style={styles.monthRow}>
          <IconButton
            accessibilityLabel={t('components.previousMonth')}
            onPress={() => canGoBack && setMonth((m) => addMonths(m, -1))}
            icon={
              <ChevronLeft
                size={sizes.icon}
                color={canGoBack ? colors.evergreen : colors.border}
                strokeWidth={sizes.iconStroke}
              />
            }
          />
          <AppText variant="bodyStrong" accessibilityLiveRegion="polite">
            {formatMonth(toMonthKey(month))}
          </AppText>
          <IconButton
            accessibilityLabel={t('components.nextMonth')}
            onPress={() => canGoAhead && setMonth((m) => addMonths(m, 1))}
            icon={
              <ChevronRight
                size={sizes.icon}
                color={canGoAhead ? colors.evergreen : colors.border}
                strokeWidth={sizes.iconStroke}
              />
            }
          />
        </View>
        <View style={styles.week}>
          {t('dates.weekdays')
            .split(' ')
            .map((day, index) => (
              <AppText
                key={index}
                variant="caption"
                color="inkMuted"
                style={styles.weekday}
                importantForAccessibility="no"
              >
                {day}
              </AppText>
            ))}
        </View>
        {monthGrid(month).map((week, index) => (
          <View key={index} style={styles.week}>
            {week.map((date, slot) => {
              if (!date) return <View key={slot} style={styles.day} />;
              const key = toDateKey(date);
              const selected = key === value;
              const disabled = outOfRange(date);
              return (
                <Pressable
                  key={slot}
                  accessibilityRole="button"
                  accessibilityLabel={formatDate(date, t('dates.dayLong'))}
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  onPress={() => onPick(key)}
                  style={({ pressed }) => [
                    styles.day,
                    selected && styles.selected,
                    pressed && !selected && styles.pressed,
                  ]}
                >
                  <AppText
                    variant={selected ? 'bodyStrong' : 'body'}
                    color={selected ? 'white' : disabled ? 'placeholder' : 'ink'}
                    style={disabled && styles.disabledText}
                  >
                    {date.getDate()}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ))}
        <Button variant="dangerText" label={t('common.cancel')} onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xs + 2 },
  flex: { flex: 1 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: sizes.inputHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: space.lg,
  },
  errorBox: { borderColor: colors.overBar, borderWidth: sizes.errorBorder },
  pressed: { backgroundColor: colors.mintWash },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.linen,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: screenPadding,
    gap: space.sm,
  },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center' },
  day: {
    flex: 1,
    minHeight: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  selected: { backgroundColor: colors.evergreen },
  disabledText: { textDecorationLine: 'line-through', opacity: 0.6 },
});

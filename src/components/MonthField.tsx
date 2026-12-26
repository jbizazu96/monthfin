import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t, useT } from '@/lib/i18n';
import { formatMonth, toMonthKey } from '@/lib/money';
import { colors, radius, screenPadding, sizes, space } from '@/theme';
import type { MonthKey } from '@/types';

import { AppText } from './AppText';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { monthLabel, monthOptions, yearOf } from './monthPicker';
import { useRevealWhenMissing } from './revealMissing';

interface Props {
  label: string;
  /** null: nothing picked yet (Josue's rule: never pre-filled where it must be chosen). */
  value: MonthKey | null;
  onChange: (value: MonthKey) => void;
  /** Grey words in the empty box: "Pick a month". */
  placeholder?: string;
  /** Red outline: the form needs a month here. */
  error?: boolean;
  /** Earliest and latest months that can be picked (inclusive). */
  min?: MonthKey;
  max?: MonthKey;
}

/**
 * A box showing a month ("June 2027"). Tapping it opens a sheet to pick the year and the month.
 * Used for "By when?" and "When" everywhere (Josue's choice, instead of arrows).
 */
export function MonthField({ label, value, onChange, min, max, placeholder, error }: Props) {
  // Re-render in a new language; the texts below come from `t`.
  useT();
  const [open, setOpen] = useState(false);
  const empty = placeholder ?? t('components.pickMonth');
  const shown = value ? monthLabel(value) : empty;
  // "Jun 2027" in the box (it can sit next to another field); the full name for screen readers.
  const short = value ? formatMonth(value, 'MMM yyyy') : empty;
  const revealRef = useRevealWhenMissing(!!error);
  return (
    <View ref={revealRef} style={styles.container}>
      <AppText variant="label" color="inkMuted">
        {label}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}`}
        accessibilityHint={t('components.opensMonths')}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.box, error && styles.errorBox, pressed && styles.pressed]}
      >
        <AppText style={styles.flex} color={value ? 'ink' : 'placeholder'}>
          {short}
        </AppText>
        <CalendarDays
          size={sizes.iconSmall}
          color={colors.evergreen}
          strokeWidth={sizes.iconStroke}
        />
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        {open ? (
          <MonthSheet
            title={label}
            value={value}
            min={min}
            max={max}
            onPick={(month) => {
              onChange(month);
              setOpen(false);
            }}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </Modal>
    </View>
  );
}

/**
 * The same year + month sheet without the box, for a row that opens it (a goal page's
 * "By when").
 */
export function MonthPicker({ visible, ...sheet }: SheetProps & { visible: boolean }) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={sheet.onClose}
    >
      {visible ? <MonthSheet {...sheet} /> : null}
    </Modal>
  );
}

interface SheetProps {
  title: string;
  value: MonthKey | null;
  min?: MonthKey;
  max?: MonthKey;
  onPick: (value: MonthKey) => void;
  onClose: () => void;
}

function MonthSheet({ title, value, min, max, onPick, onClose }: SheetProps) {
  const insets = useSafeAreaInsets();
  // Nothing picked yet: open on the first year that can be picked (or this year).
  const [year, setYear] = useState(() => yearOf(value ?? min ?? toMonthKey(new Date())));
  const canGoBack = !min || year > yearOf(min);
  const canGoAhead = !max || year < yearOf(max);
  const options = monthOptions(year, min, max);
  return (
    <View style={styles.scrim}>
      <Pressable
        style={styles.flex}
        accessibilityRole="button"
        accessibilityLabel={t('components.close')}
        onPress={onClose}
      />
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}
        accessibilityViewIsModal
      >
        <AppText variant="h2" accessibilityRole="header">
          {title}
        </AppText>
        <View style={styles.yearRow}>
          <IconButton
            accessibilityLabel={t('components.previousYear')}
            onPress={() => canGoBack && setYear((y) => y - 1)}
            icon={
              <ChevronLeft
                size={sizes.icon}
                color={canGoBack ? colors.evergreen : colors.border}
                strokeWidth={sizes.iconStroke}
              />
            }
          />
          <AppText variant="h1" accessibilityLiveRegion="polite">
            {year}
          </AppText>
          <IconButton
            accessibilityLabel={t('components.nextYear')}
            onPress={() => canGoAhead && setYear((y) => y + 1)}
            icon={
              <ChevronRight
                size={sizes.icon}
                color={canGoAhead ? colors.evergreen : colors.border}
                strokeWidth={sizes.iconStroke}
              />
            }
          />
        </View>
        <View style={styles.grid}>
          {options.map((option) => {
            const selected = option.key === value;
            return (
              <Pressable
                key={option.key}
                accessibilityRole="button"
                accessibilityLabel={option.long}
                accessibilityState={{ selected, disabled: option.disabled }}
                disabled={option.disabled}
                onPress={() => onPick(option.key)}
                style={({ pressed }) => [
                  styles.month,
                  selected && styles.selected,
                  pressed && !selected && styles.pressed,
                ]}
              >
                <AppText
                  variant={selected ? 'bodyStrong' : 'body'}
                  color={selected ? 'white' : option.disabled ? 'placeholder' : 'ink'}
                  style={option.disabled && styles.disabledText}
                >
                  {option.short}
                </AppText>
              </Pressable>
            );
          })}
        </View>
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
  pressed: { backgroundColor: colors.mintWash },
  errorBox: { borderColor: colors.overBar, borderWidth: sizes.errorBorder },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.linen,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: screenPadding,
    gap: space.md,
  },
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  month: {
    // Three a row.
    flexBasis: '31%',
    flexGrow: 1,
    minHeight: sizes.touchTarget + space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  selected: { backgroundColor: colors.evergreen, borderColor: colors.evergreen },
  disabledText: { textDecorationLine: 'line-through', opacity: 0.6 },
});

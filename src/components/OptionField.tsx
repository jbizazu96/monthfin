import type { LucideIcon } from 'lucide-react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t, useT } from '@/lib/i18n';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { useRevealWhenMissing } from './revealMissing';

export interface Option<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

interface Props<T extends string> {
  label: string;
  /** Null until the person picks one (nothing is picked for them). */
  value: T | null;
  options: Option<T>[];
  onChange: (value: T) => void;
  /** Shown in the box before anything is picked. */
  placeholder?: string;
  /** True while the form says to pick one: the box gets an amber border. */
  error?: boolean;
}

/**
 * One box showing the choice (like Quick add's category box, Josue's choice). Tapping it opens a
 * list to pick from. Used for a loan's type and a big purchase's kind.
 */
export function OptionField<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  error,
}: Props<T>) {
  // Re-render in a new language; the texts below come from `t`.
  useT();
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value);
  const revealRef = useRevealWhenMissing(!!error && !chosen);
  return (
    <View ref={revealRef} style={styles.container}>
      <AppText variant="label" color="inkMuted">
        {label}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${chosen?.label ?? t('components.nonePicked')}`}
        accessibilityHint={t('components.opensList')}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.box,
          error && !chosen && styles.boxError,
          pressed && styles.pressed,
        ]}
      >
        {chosen?.icon ? <IconBox icon={chosen.icon} /> : null}
        <AppText
          variant={chosen ? 'bodyStrong' : 'body'}
          color={chosen ? 'ink' : 'inkMuted'}
          style={styles.flex}
        >
          {chosen?.label ?? placeholder}
        </AppText>
        <ChevronDown
          size={sizes.iconSmall}
          color={colors.evergreen}
          strokeWidth={sizes.iconStroke}
        />
      </Pressable>
      <OptionModal
        visible={open}
        title={label}
        value={value}
        options={options}
        onPick={(next) => {
          onChange(next);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}

/** The list OptionField opens, for a row elsewhere that opens it itself (Profile → Language). */
export function OptionModal<T extends string>({
  visible,
  title,
  value,
  options,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  value: T | null;
  options: Option<T>[];
  onPick: (value: T) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {visible ? (
        <OptionSheet
          title={title}
          value={value}
          options={options}
          onPick={onPick}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function IconBox({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <View
      style={styles.icon}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Icon size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
    </View>
  );
}

function OptionSheet<T extends string>({
  title,
  value,
  options,
  onPick,
  onClose,
}: {
  title: string;
  value: T | null;
  options: Option<T>[];
  onPick: (value: T) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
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
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {options.map((option, index) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityState={{ selected }}
                onPress={() => onPick(option.value)}
                style={({ pressed }) => [
                  styles.row,
                  index > 0 && styles.divider,
                  selected && styles.selected,
                  pressed && styles.pressed,
                ]}
              >
                {option.icon ? <IconBox icon={option.icon} /> : null}
                <AppText variant={selected ? 'bodyStrong' : 'body'} style={styles.flex}>
                  {option.label}
                </AppText>
                {selected ? (
                  <Check
                    size={sizes.icon}
                    color={colors.evergreen}
                    strokeWidth={sizes.iconStroke}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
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
    gap: space.md,
    minHeight: sizes.inputHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  boxError: { borderColor: colors.overBar, borderWidth: sizes.errorBorder },
  pressed: { backgroundColor: colors.mintWash },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.linen,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: screenPadding,
    gap: space.md,
    maxHeight: '85%',
  },
  list: { flexGrow: 0 },
  listContent: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  selected: { backgroundColor: colors.mintWash },
});

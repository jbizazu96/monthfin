import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { askToSave } from '@/lib/hooks/useUnsavedChanges';
import { amountTextToCents, centsToInput, formatMoney } from '@/lib/money';
import { t, useT } from '@/lib/i18n';
import { colors, radius, screenPadding, sizes, space } from '@/theme';
import type { Cents } from '@/types';

import { AmountPad } from './AmountPad';
import { AppText } from './AppText';
import { DialogHost } from './DialogHost';
import { Button } from './Button';
import { NoRevealProvider } from './revealMissing';

export interface AmountSheetProps {
  visible: boolean;
  /** Shown at the top of the popup, e.g. "Amount". */
  title?: string;
  /** Save: the new amount (always more than $0). */
  onSave: (cents: Cents) => void;
  /** Cancel (or Android back): nothing changes. */
  onCancel: () => void;
  /**
   * Start on this amount (a bill's usual amount): Save keeps it, and the first key typed
   * replaces it. Without it the popup starts at $0.00.
   */
  startCents?: Cents;
  /** A line under the amount, e.g. "Usually $1,200.00". */
  hint?: string;
  /** $0 is a fine answer once typed (a goal's starting amount). */
  allowZero?: boolean;
}

/**
 * A popup for changing an amount: the amount, a number pad, and Cancel / Save. It starts at
 * $0.00 (the current amount stays visible on the screen behind it) and the user types the new
 * one. Cancel leaves the amount as it was.
 */
export function AmountSheet({
  visible,
  title,
  onSave,
  onCancel,
  startCents,
  hint,
  allowZero,
}: AmountSheetProps) {
  // Android's back button closes through the sheet, so it can ask before losing a typed amount.
  const leaveRef = useRef(onCancel);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => leaveRef.current()}
    >
      <NoRevealProvider value={null}>
        {/* Mounted only while open, so it starts at $0.00 each time. */}
        {visible ? (
          <>
            <Sheet
              title={title ?? t('components.amount')}
              onSave={onSave}
              onCancel={onCancel}
              startCents={startCents}
              hint={hint}
              allowZero={allowZero}
              leaveRef={leaveRef}
            />
            <DialogHost />
          </>
        ) : null}
      </NoRevealProvider>
    </Modal>
  );
}

interface SheetProps extends Omit<AmountSheetProps, 'visible'> {
  title: string;
  leaveRef: MutableRefObject<() => void>;
}

function Sheet({ title, onSave, onCancel, startCents, hint, allowZero, leaveRef }: SheetProps) {
  useT();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(startCents ? centsToInput(startCents) : '');
  // True until the first key: a typed digit then replaces the amount it started on.
  const [fresh, setFresh] = useState(!!startCents);
  const [error, setError] = useState(false);
  const cents = amountTextToCents(text);

  function save(): boolean {
    // Without a starting amount, Save needs something typed; $0 only where it's allowed.
    const kept = allowZero && fresh && startCents !== undefined;
    if (allowZero ? text.trim() === '' && !kept : cents <= 0) {
      setError(true);
      return false;
    }
    onSave(cents);
    return true;
  }

  /** Cancel or back: with an amount typed, ask YES / NO to save it first. */
  function leave() {
    if (cents > 0 && cents !== startCents)
      askToSave(save, onCancel, { title: t('components.saveAmount') });
    else onCancel();
  }

  useEffect(() => {
    leaveRef.current = leave;
  });

  return (
    <View style={styles.scrim}>
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}
        accessibilityViewIsModal
      >
        <AppText variant="h2" accessibilityRole="header" align="center">
          {title}
        </AppText>
        <View style={[styles.field, error && styles.fieldError]}>
          <AppText
            variant="display"
            align="center"
            accessibilityLiveRegion="polite"
            adjustsFontSizeToFit
            numberOfLines={1}
          >
            {formatMoney(cents)}
          </AppText>
        </View>
        {error ? (
          <AppText color="overInk" align="center" accessibilityLiveRegion="polite">
            {t('components.typeAmount')}
          </AppText>
        ) : hint ? (
          <AppText variant="caption" color="inkMuted" align="center">
            {hint}
          </AppText>
        ) : null}
        <AmountPad
          value={text}
          onChange={(value) => {
            // The first key typed over a starting amount starts a new one (backspace edits it).
            setText(fresh && value.length > text.length ? value.slice(text.length) : value);
            setFresh(false);
            setError(false);
          }}
        />
        <View style={styles.buttons}>
          <Button
            label={t('common.cancel')}
            variant="dangerSecondary"
            onPress={leave}
            style={styles.button}
          />
          <Button label={t('common.save')} onPress={save} style={styles.button} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.linen,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: screenPadding,
    gap: space.md,
  },
  field: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  fieldError: { borderColor: colors.overBar, borderWidth: sizes.errorBorder },
  buttons: { flexDirection: 'row', gap: space.md },
  button: { flex: 1 },
});

import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, DialogHost, TextField } from '@/components';
import { createCategory, reportWriteError, useCategories } from '@/lib/firebase';
import { askToSave } from '@/lib/hooks/useUnsavedChanges';
import { useHousehold } from '@/lib/session';
import { colors, radius, screenPadding, space } from '@/theme';
import type { Category } from '@/types';

import { findCategory, nextOrder } from './logic';
import { t, useT } from '@/lib/i18n';
import { NoRevealProvider } from '@/components/revealMissing';

interface Props {
  visible: boolean;
  kind: Category['kind'];
  /** The new category (or an existing one with the same name), to pick it in the form. */
  onDone: (categoryId: string) => void;
  onCancel: () => void;
}

/**
 * "+ Add category" popup, for forms that pick a category when the right one isn't there yet.
 * Saving adds it (offline-safe) and hands its id back so the form picks it.
 */
export function NewCategorySheet({ visible, kind, onDone, onCancel }: Props) {
  // Android's back button goes through the sheet, so it can ask before losing a typed name.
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
        {visible ? (
          <>
            <Sheet kind={kind} onDone={onDone} onCancel={onCancel} leaveRef={leaveRef} />
            {/* "Save ...?" opens over this sheet. */}
            <DialogHost />
          </>
        ) : null}
      </NoRevealProvider>
    </Modal>
  );
}

/** The new-category form on its own, for a sheet that shows it in place of its content. */
export function NewCategoryPanel(
  props: Omit<Props, 'visible'> & { leaveRef: MutableRefObject<() => void> },
) {
  return <Sheet {...props} />;
}

function Sheet({
  kind,
  onDone,
  onCancel,
  leaveRef,
}: Omit<Props, 'visible'> & { leaveRef: MutableRefObject<() => void> }) {
  const insets = useSafeAreaInsets();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const categories = useCategories(hid) ?? [];
  const [name, setName] = useState('');
  useT();
  const [error, setError] = useState<string | null>(null);

  function save(): boolean {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('categories2.nameMissing'));
      return false;
    }
    const existing = findCategory(categories, kind, trimmed);
    if (existing) {
      onDone(existing.id);
      return true;
    }
    const { id, saved } = createCategory(hid, {
      name: trimmed,
      kind,
      order: nextOrder(categories),
    });
    saved.catch(reportWriteError('createCategory'));
    onDone(id);
    return true;
  }

  function leave() {
    if (name.trim()) askToSave(save, onCancel, { title: t('categories2.addThis') });
    else onCancel();
  }

  useEffect(() => {
    leaveRef.current = leave;
  });

  return (
    <KeyboardAvoidingView
      style={styles.scrim}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View
        style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}
        accessibilityViewIsModal
      >
        <AppText variant="h2" accessibilityRole="header">
          {t(kind === 'income' ? 'categories2.newIncome' : 'categories2.newSpending')}
        </AppText>
        <TextField
          label={t('categories2.name')}
          placeholder={t(
            kind === 'income' ? 'categories2.incomeExample' : 'categories2.spendingExample',
          )}
          value={name}
          error={!!error}
          maxLength={40}
          autoFocus
          autoCapitalize="sentences"
          returnKeyType="done"
          onSubmitEditing={() => save()}
          onChangeText={(text) => {
            setName(text);
            setError(null);
          }}
        />
        {error ? (
          <AppText color="overInk" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        <View style={styles.buttons}>
          <Button
            label={t('common.cancel')}
            variant="dangerSecondary"
            onPress={leave}
            style={styles.button}
          />
          <Button label={t('categories2.add')} onPress={() => save()} style={styles.button} />
        </View>
      </View>
    </KeyboardAvoidingView>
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
  buttons: { flexDirection: 'row', gap: space.md },
  button: { flex: 1 },
});

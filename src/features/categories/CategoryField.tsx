import { Check, ChevronDown, Plus } from 'lucide-react-native';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, CategoryIcon, DialogHost } from '@/components';
import { colors, radius, screenPadding, sizes, space } from '@/theme';
import type { Category } from '@/types';

import { NewCategoryPanel } from './NewCategorySheet';
import { t, useT } from '@/lib/i18n';
import { NoRevealProvider, useRevealWhenMissing } from '@/components/revealMissing';

interface Props {
  label?: string;
  kind: Category['kind'];
  /** The household's categories (archived ones left out by the caller). */
  categories: Category[];
  value: string | undefined;
  onChange: (categoryId: string) => void;
  /** Leave out the label above the box where space is tight (Quick add); still read aloud. */
  hideLabel?: boolean;
  /** True while the form says "Pick a category.": the box gets an amber border. */
  error?: boolean;
  /**
   * Draw something else in place of the box (Quick add's category tiles); it gets a function
   * that opens the list.
   */
  renderTrigger?: (open: () => void) => ReactNode;
}

/**
 * One box showing the chosen category (Josue's choice, instead of a tile for each one). Tapping
 * it opens a list of the categories of that kind; "Add a new category" at the bottom adds one
 * and picks it. Used wherever a category must be picked: Quick add, Edit entry, Bills form.
 */
export function CategoryField({
  label,
  kind,
  categories,
  value,
  onChange,
  error,
  hideLabel,
  renderTrigger,
}: Props) {
  useT();
  const shown = label ?? t('categories2.category');
  const [open, setOpen] = useState(false);
  // Android back: closes the list, or asks first while a new category's name is typed.
  const backRef = useRef<() => void>(() => setOpen(false));
  const options = categories.filter((c) => c.kind === kind);
  const chosen = options.find((c) => c.id === value);
  // Quick add's tiles (renderTrigger) have their own outline and scrolling.
  const revealRef = useRevealWhenMissing(!!error && !chosen && !renderTrigger);
  return (
    <View ref={revealRef} style={styles.container}>
      {renderTrigger ? renderTrigger(() => setOpen(true)) : null}
      {hideLabel || renderTrigger ? null : (
        <AppText variant="label" color="inkMuted">
          {shown}
        </AppText>
      )}
      {renderTrigger ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${shown}: ${chosen ? chosen.name : t('components.nonePicked')}`}
          accessibilityHint={t('categories2.opensList')}
          onPress={() => setOpen(true)}
          style={({ pressed }) => [
            styles.box,
            error && !chosen && styles.boxError,
            pressed && styles.pressed,
          ]}
        >
          {chosen ? <CategoryIcon type={kind} icon={chosen.icon} name={chosen.name} /> : null}
          <AppText
            variant={chosen ? 'bodyStrong' : 'body'}
            color={chosen ? 'ink' : 'inkMuted'}
            style={styles.flex}
          >
            {chosen ? chosen.name : t('categories2.pick')}
          </AppText>
          <ChevronDown
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
        </Pressable>
      )}
      <Modal
        visible={open}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => backRef.current()}
      >
        <NoRevealProvider value={null}>
          {open ? (
            <CategorySheet
              backRef={backRef}
              title={shown}
              kind={kind}
              options={options}
              value={value}
              onPick={(id) => {
                onChange(id);
                setOpen(false);
              }}
              onClose={() => setOpen(false)}
            />
          ) : null}
        </NoRevealProvider>
      </Modal>
    </View>
  );
}

function CategorySheet({
  title,
  kind,
  options,
  value,
  onPick,
  onClose,
  backRef,
}: {
  backRef: MutableRefObject<() => void>;
  title: string;
  kind: Category['kind'];
  options: Category[];
  value: string | undefined;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    // While adding, the new-category form sets it (to ask before losing a typed name).
    if (!adding) backRef.current = onClose;
  });
  if (adding) {
    // The new-category form takes the list's place; the new one is picked right away.
    return (
      <>
        <NewCategoryPanel
          kind={kind}
          leaveRef={backRef}
          onCancel={() => setAdding(false)}
          onDone={onPick}
        />
        {/* "Add this category?" opens over this sheet. */}
        <DialogHost />
      </>
    );
  }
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
        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {options.map((category) => {
            const selected = category.id === value;
            return (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                accessibilityLabel={category.name}
                accessibilityState={{ selected }}
                onPress={() => onPick(category.id)}
                style={({ pressed }) => [
                  styles.row,
                  selected && styles.selected,
                  pressed && styles.pressed,
                ]}
              >
                <CategoryIcon type={kind} icon={category.icon} name={category.name} />
                <AppText variant={selected ? 'bodyStrong' : 'body'} style={styles.flex}>
                  {category.name}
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('categories2.addNew')}
            onPress={() => setAdding(true)}
            style={({ pressed }) => [styles.row, styles.add, pressed && styles.pressed]}
          >
            <View style={styles.plus}>
              <Plus
                size={sizes.iconSmall}
                color={colors.evergreen}
                strokeWidth={sizes.iconStroke}
              />
            </View>
            <AppText variant="bodyStrong" color="evergreen" style={styles.flex}>
              {t('categories2.addNew')}
            </AppText>
          </Pressable>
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
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  selected: { backgroundColor: colors.mintWash },
  add: { borderBottomWidth: 0 },
  plus: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

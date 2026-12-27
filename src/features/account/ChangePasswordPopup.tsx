import { KeyRound } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, DialogHost } from '@/components';
import { askYesNo, showNotice } from '@/lib/dialog';
import { changePassword, changePasswordError } from '@/lib/firebase';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import { PasswordField } from '@/features/auth/PasswordField';
import { firstError, newPasswordSchema } from '@/features/auth/validation';
import { t, useT } from '@/lib/i18n';
import { NoRevealProvider } from '@/components/revealMissing';

type Errors = { current?: string; next?: string; confirm?: string; form?: string };

/** Your account: "Change password" (current password, then the new one twice). */
export function ChangePasswordPopup({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  // A new, empty form each time it opens.
  return visible ? <PasswordForm onClose={onClose} /> : null;
}

function PasswordForm({ onClose }: { onClose: () => void }) {
  useT();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const typed = current !== '' || next !== '' || confirm !== '';

  async function save(): Promise<boolean> {
    const found: Errors = {};
    if (!current) found.current = t('account.enterCurrent');
    const parsed = newPasswordSchema.safeParse(next);
    if (!parsed.success) found.next = firstError(parsed.error);
    else if (next === current) found.next = t('account.different');
    if (!found.next && confirm !== next) found.confirm = t('auth.errors.noMatch');
    setErrors(found);
    if (Object.keys(found).length > 0) return false;
    setBusy(true);
    try {
      await changePassword(current, next);
      setBusy(false);
      onClose();
      showNotice({
        tone: 'info',
        title: t('account.changed'),
        message: t('account.changedBody'),
      });
      return true;
    } catch (error) {
      setBusy(false);
      setErrors({ form: changePasswordError(error) });
      return false;
    }
  }

  // Unsaved changes (Josue's rule): leaving with something typed asks first.
  function cancel() {
    if (!typed) {
      onClose();
      return;
    }
    askYesNo({
      title: t('account.changeAsk'),
      message: t('account.changeAskBody'),
      onYes: () => void save(),
      onNo: onClose,
    });
  }

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={cancel}>
      <NoRevealProvider value={null}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.scrim}>
            <View style={styles.card} accessibilityViewIsModal>
              <ScrollView
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.icon}>
                  <KeyRound
                    size={sizes.icon}
                    color={colors.evergreen}
                    strokeWidth={sizes.iconStroke}
                  />
                </View>
                <AppText variant="h2" align="center" accessibilityRole="header">
                  {t('account.changePassword')}
                </AppText>
                <PasswordField
                  label={t('account.current')}
                  isNew={false}
                  value={current}
                  onChangeText={setCurrent}
                  error={errors.current}
                  returnKeyType="next"
                />
                <PasswordField
                  label={t('account.newPassword')}
                  isNew
                  value={next}
                  onChangeText={setNext}
                  error={errors.next}
                  hint={t('auth.passwordHint')}
                  returnKeyType="next"
                />
                <PasswordField
                  label={t('account.again')}
                  isNew
                  value={confirm}
                  onChangeText={setConfirm}
                  error={errors.confirm}
                  onSubmitEditing={() => void save()}
                />
                {errors.form ? (
                  <AppText color="amberInk" accessibilityLiveRegion="polite">
                    {errors.form}
                  </AppText>
                ) : null}
                <View style={styles.buttons}>
                  <Button label={t('account.saveNew')} onPress={() => void save()} loading={busy} />
                  <Button label={t('common.cancel')} variant="dangerSecondary" onPress={cancel} />
                </View>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
        {/* Its own popup host: "Change your password?" asks from inside this popup. */}
        <DialogHost />
      </NoRevealProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrim: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: screenPadding,
    backgroundColor: colors.scrim,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '90%',
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
  },
  content: { padding: space.xxl, gap: space.md },
  icon: {
    alignSelf: 'center',
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.mintWash,
  },
  buttons: { gap: space.sm, marginTop: space.sm },
});

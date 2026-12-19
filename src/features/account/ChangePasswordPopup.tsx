import { KeyRound } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, DialogHost } from '@/components';
import { askYesNo, showNotice } from '@/lib/dialog';
import { changePassword, changePasswordError } from '@/lib/firebase';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import { PasswordField } from '@/features/auth/PasswordField';
import { firstError, newPasswordSchema } from '@/features/auth/validation';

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
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const typed = current !== '' || next !== '' || confirm !== '';

  async function save(): Promise<boolean> {
    const found: Errors = {};
    if (!current) found.current = 'Enter your current password.';
    const parsed = newPasswordSchema.safeParse(next);
    if (!parsed.success) found.next = firstError(parsed.error);
    else if (next === current) found.next = 'Pick a password different from the current one.';
    if (!found.next && confirm !== next) found.confirm = 'The passwords don’t match.';
    setErrors(found);
    if (Object.keys(found).length > 0) return false;
    setBusy(true);
    try {
      await changePassword(current, next);
      setBusy(false);
      onClose();
      showNotice({
        tone: 'info',
        title: 'Password changed',
        message: 'Use your new password next time you log in. We also sent you an email about it.',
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
      title: 'Change your password?',
      message: 'You typed a new password. Do you want to save it?',
      onYes: () => void save(),
      onNo: onClose,
    });
  }

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={cancel}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.scrim}>
          <View style={styles.card} accessibilityViewIsModal>
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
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
                Change password
              </AppText>
              <PasswordField
                label="Current password"
                isNew={false}
                value={current}
                onChangeText={setCurrent}
                error={errors.current}
                returnKeyType="next"
              />
              <PasswordField
                label="New password"
                isNew
                value={next}
                onChangeText={setNext}
                error={errors.next}
                hint="At least 8 characters, with a letter and a number."
                returnKeyType="next"
              />
              <PasswordField
                label="Type it again"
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
                <Button label="Save new password" onPress={() => void save()} loading={busy} />
                <Button label="Cancel" variant="secondary" onPress={cancel} />
              </View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
      {/* Its own popup host: "Change your password?" asks from inside this popup. */}
      <DialogHost />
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

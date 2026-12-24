import { Eye, EyeOff } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton, TextField } from '@/components';
import { useT } from '@/lib/i18n';
import { colors, sizes } from '@/theme';

interface Props {
  /** Default "Password". */
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  hint?: string;
  isNew: boolean;
  onSubmitEditing?: () => void;
  returnKeyType?: 'go' | 'next';
  /** Example text shown while empty. */
  placeholder?: string;
  /** No label above the box (screen readers still get it); the placeholder names it. */
  hideLabel?: boolean;
}

/** Password input with a show/hide button. Uses the OS password manager hints. */
export function PasswordField({
  label,
  value,
  onChangeText,
  error,
  hint,
  isNew,
  onSubmitEditing,
  returnKeyType = 'go',
  placeholder,
  hideLabel,
}: Props) {
  const t = useT();
  const shown = label ?? t('auth.password');
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <View>
      <TextField
        label={shown}
        hideLabel={hideLabel}
        placeholder={placeholder}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        textContentType={isNew ? 'newPassword' : 'password'}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        error={error}
        hint={hint}
      />
      <View style={[styles.toggle, hideLabel && styles.toggleNoLabel]}>
        <IconButton
          accessibilityLabel={t(visible ? 'auth.hidePassword' : 'auth.showPassword', {
            label: shown.toLowerCase(),
          })}
          onPress={() => setVisible((v) => !v)}
          icon={
            <Icon size={sizes.iconSmall} color={colors.inkMuted} strokeWidth={sizes.iconStroke} />
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Sits inside the input box, under the label.
  toggle: { position: 'absolute', right: 4, top: 26 },
  toggleNoLabel: { top: 4 },
});

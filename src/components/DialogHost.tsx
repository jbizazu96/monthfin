import { useIsFocused } from 'expo-router';
import { CircleHelp, Info, Trash2, TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import {
  activateDialogHost,
  answerDialog,
  deactivateDialogHost,
  newDialogHost,
  useHostDialog,
  type Dialog,
  type DialogTone,
} from '@/lib/dialog';
import { colors, radius, screenPadding, sizes, space } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';

const TONES: Record<
  DialogTone,
  { Icon: typeof Info; fg: keyof typeof colors; bg: keyof typeof colors }
> = {
  question: { Icon: CircleHelp, fg: 'evergreen', bg: 'mintWash' },
  danger: { Icon: Trash2, fg: 'overInk', bg: 'overWash' },
  warning: { Icon: TriangleAlert, fg: 'amberInk', bg: 'amberWash' },
  info: { Icon: Info, fg: 'evergreen', bg: 'mintWash' },
};

/**
 * Where MonthFin's popup (src/lib/dialog) shows. `active`: this host's screen or sheet is the
 * one on top. Screen and the sheets include one; you don't need to add it yourself.
 */
export function DialogHost({
  active = true,
  fallback = false,
}: {
  active?: boolean;
  /** The root layout's host: used only when no screen or sheet has one on top. */
  fallback?: boolean;
}) {
  const [host] = useState(newDialogHost);
  useEffect(() => {
    if (!active) return;
    activateDialogHost(host, fallback);
    return () => deactivateDialogHost(host);
  }, [active, fallback, host]);
  const dialog = useHostDialog(host);
  return (
    <Modal
      visible={dialog !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (dialog?.dismissible) answerDialog(dialog.id, dialog.dismiss ?? dialog.cancel);
      }}
    >
      {dialog ? <DialogCard dialog={dialog} /> : null}
    </Modal>
  );
}

/** A host for a screen: on top while the screen has focus. */
export function ScreenDialogHost() {
  return <DialogHost active={useIsFocused()} />;
}

function DialogCard({ dialog }: { dialog: Dialog }) {
  const tone = TONES[dialog.tone ?? 'info'];
  const danger = dialog.tone === 'danger';
  return (
    <View style={styles.scrim}>
      {/* Tapping outside closes only dialogs that allow it (not Save ...? questions). */}
      <Pressable
        style={StyleSheet.absoluteFill}
        accessible={false}
        onPress={() => {
          if (dialog.dismissible) answerDialog(dialog.id, dialog.dismiss ?? dialog.cancel);
        }}
      />
      <View style={styles.card} accessibilityViewIsModal accessibilityLiveRegion="assertive">
        <View style={[styles.icon, { backgroundColor: colors[tone.bg] }]}>
          <tone.Icon size={sizes.icon} color={colors[tone.fg]} strokeWidth={sizes.iconStroke} />
        </View>
        <AppText variant="h2" align="center" accessibilityRole="header">
          {dialog.title}
        </AppText>
        {dialog.message ? (
          <AppText color="inkMuted" align="center">
            {dialog.message}
          </AppText>
        ) : null}
        <View style={styles.buttons}>
          <Button
            label={dialog.confirm.label}
            variant={danger ? 'danger' : 'primary'}
            onPress={() => answerDialog(dialog.id, dialog.confirm)}
          />
          {dialog.cancel ? (
            <Button
              label={dialog.cancel.label}
              // NO (and the other second answers) is red, like Cancel (Josue’s rule); next to a red
              // Delete it stays outlined green, so it doesn’t look like a second delete.
              variant={danger || dialog.choice ? 'secondary' : 'dangerSecondary'}
              onPress={() => answerDialog(dialog.id, dialog.cancel)}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: colors.card,
    borderRadius: radius.xxl,
    padding: space.xxl,
    gap: space.md,
    alignItems: 'stretch',
  },
  icon: {
    alignSelf: 'center',
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttons: { gap: space.sm, marginTop: space.sm },
});

import { StyleSheet, View } from 'react-native';

import { useLargeText } from '@/lib/hooks/useLargeText';
import { t } from '@/lib/i18n';
import { sizes, space } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';

interface Action {
  label: string;
  onPress: () => void;
  /** Red, for Delete (Josue's rule). Cancel is red by itself. */
  danger?: boolean;
  accessibilityHint?: string;
}

export interface NavHeaderProps {
  title?: string;
  left?: Action;
  right?: Action;
}

/** Top row used across flows: green text action on the left ("Back"), title, action on the right. */
export function NavHeader({ title, left, right }: NavHeaderProps) {
  // With large text the title gets its own line under the buttons, so it is never cut off.
  const large = useLargeText();
  const heading = title ? (
    <AppText
      variant="bodyStrong"
      align="center"
      accessibilityRole="header"
      style={large ? undefined : styles.title}
      numberOfLines={large ? undefined : 1}
    >
      {title}
    </AppText>
  ) : null;
  return (
    <View>
      <View style={styles.row}>
        <View style={styles.side}>
          {left ? (
            <Button
              // Cancel is red, like delete (Josue's rule).
              variant={left.label === t('common.cancel') ? 'dangerText' : 'text'}
              label={left.label}
              onPress={left.onPress}
              style={styles.action}
            />
          ) : null}
        </View>
        {large ? null : heading}
        <View style={[styles.side, styles.right]}>
          {right ? (
            <Button
              variant={right.danger || right.label === t('common.cancel') ? 'dangerText' : 'text'}
              label={right.label}
              onPress={right.onPress}
              accessibilityHint={right.accessibilityHint}
              style={styles.action}
            />
          ) : null}
        </View>
      </View>
      {large ? heading : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: sizes.touchTarget },
  side: { flex: 1, alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  // Only the room it needs (at most about half the row), so the buttons on both sides fit
  // ("Nouveau" broke over two lines with a fixed half); the sides stay equal, so it stays centered.
  title: { flexShrink: 1, maxWidth: '55%' },
  action: { paddingHorizontal: space.lg, minHeight: sizes.touchTarget },
});

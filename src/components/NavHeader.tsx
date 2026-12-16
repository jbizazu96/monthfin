import { StyleSheet, View } from 'react-native';

import { sizes } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';

interface Action {
  label: string;
  onPress: () => void;
}

export interface NavHeaderProps {
  title?: string;
  left?: Action;
  right?: Action;
}

/** Top row used across flows: green text action on the left ("Back"), title, action on the right. */
export function NavHeader({ title, left, right }: NavHeaderProps) {
  return (
    <View style={styles.row}>
      <View style={styles.side}>
        {left ? (
          <Button variant="text" label={left.label} onPress={left.onPress} style={styles.action} />
        ) : null}
      </View>
      {title ? (
        <AppText
          variant="bodyStrong"
          align="center"
          accessibilityRole="header"
          style={styles.title}
          numberOfLines={1}
        >
          {title}
        </AppText>
      ) : null}
      <View style={[styles.side, styles.right]}>
        {right ? (
          <Button
            variant="text"
            label={right.label}
            onPress={right.onPress}
            style={styles.action}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: sizes.touchTarget },
  side: { flex: 1, alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  title: { flex: 2 },
  action: { paddingHorizontal: 0, minHeight: sizes.touchTarget },
});

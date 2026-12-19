import { StyleSheet, View } from 'react-native';

import { PAGE_SIZE } from '@/lib/hooks/usePaged';
import { useT } from '@/lib/i18n';
import { space } from '@/theme';

import { Button } from './Button';

/**
 * "View more (N more)" under a list that shows 10 at a time; nothing when all are shown.
 * `showCount` false says just "View more" (when only the next page is read, the total isn't known).
 */
export function ViewMore({
  hidden,
  onPress,
  showCount = true,
}: {
  hidden: number;
  onPress: () => void;
  showCount?: boolean;
}) {
  const t = useT();
  if (hidden <= 0) return null;
  const next = Math.min(hidden, PAGE_SIZE);
  return (
    <View style={styles.wrap}>
      <Button
        variant="text"
        label={
          showCount ? t('components.viewMoreCount', { count: hidden }) : t('components.viewMore')
        }
        accessibilityHint={
          showCount ? t('components.showsMore', { count: next }) : t('components.showsOlder')
        }
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.sm },
});

import { ChevronLeft } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { colors, radius, sizes, space } from '@/theme';

import { AppText } from './AppText';
import { IconButton } from './IconButton';

export interface StepHeaderProps {
  step: number;
  total?: number;
  onBack?: () => void;
}

/** Onboarding header: back chevron, segmented progress, "Step 1 of 4". */
export function StepHeader({ step, total = 4, onBack }: StepHeaderProps) {
  const t = useT();
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        {onBack ? (
          <IconButton
            accessibilityLabel={t('common.back')}
            onPress={onBack}
            icon={
              <ChevronLeft size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />
            }
          />
        ) : (
          <View style={styles.spacer} />
        )}
        <View
          style={styles.segments}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: total, now: step }}
        >
          {Array.from({ length: total }, (_, index) => (
            <View key={index} style={[styles.segment, index < step && styles.done]} />
          ))}
        </View>
      </View>
      <AppText variant="caption" color="inkMuted">
        {t('components.step', { step, total })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: -space.md },
  spacer: { width: sizes.touchTarget },
  segments: { flex: 1, flexDirection: 'row', gap: space.sm },
  segment: { flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: colors.border },
  done: { backgroundColor: colors.evergreen },
});

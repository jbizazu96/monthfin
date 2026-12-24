import { Flag } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useT } from '@/lib/i18n';
import { formatMonth, monthInText } from '@/lib/money';
import { colors, radius, sizes, space } from '@/theme';
import type { MonthKey } from '@/types';

/**
 * The moments along the way as a timeline: a line with a dot for 25%, 50% and 75% and a harvest
 * flag for "Ready", each with its month. With large text, one per row.
 */
export function Milestones({
  milestones,
  withYear,
}: {
  milestones: { share: number; month: MonthKey }[];
  /** Month names need the year when the timeline runs past a year. */
  withYear: boolean;
}) {
  const t = useT();
  const large = useLargeText();
  return (
    <View style={large ? styles.list : styles.timeline}>
      {large ? null : <View style={styles.line} />}
      {milestones.map((m) => {
        const done = m.share === 1;
        const what = done ? t('purchase.ready') : t('purchase.percent', { percent: m.share * 100 });
        return (
          <View
            key={m.share}
            style={large ? styles.row : styles.stop}
            accessible
            accessibilityLabel={t('purchase.momentLabel', {
              what,
              month: monthInText(m.month, 'MMMM yyyy'),
            })}
          >
            <View style={[styles.dot, done && styles.dotReady]}>
              {done ? (
                <Flag size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />
              ) : (
                <AppText variant="small" color="evergreen" maxFontSizeMultiplier={1.3}>
                  {`${m.share * 100}%`}
                </AppText>
              )}
            </View>
            <View style={large ? styles.rowText : styles.stopText}>
              <AppText
                variant="label"
                color={done ? 'amberInk' : 'ink'}
                align={large ? undefined : 'center'}
              >
                {done ? t('purchase.ready') : formatMonth(m.month, withYear ? 'MMM yyyy' : 'MMM')}
              </AppText>
              {done ? (
                <AppText variant="caption" color="inkMuted" align={large ? undefined : 'center'}>
                  {formatMonth(m.month, withYear ? 'MMM yyyy' : 'MMM')}
                </AppText>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const DOT = 40;

const styles = StyleSheet.create({
  timeline: { flexDirection: 'row', justifyContent: 'space-between' },
  // Behind the dots, through their middles.
  line: {
    position: 'absolute',
    top: DOT / 2 - 1,
    left: DOT / 2,
    right: DOT / 2,
    height: 2,
    backgroundColor: colors.border,
  },
  stop: { alignItems: 'center', gap: space.xs, minWidth: DOT },
  stopText: { alignItems: 'center' },
  list: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowText: { flex: 1 },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: radius.pill,
    backgroundColor: colors.mintWash,
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotReady: { backgroundColor: colors.harvest },
});

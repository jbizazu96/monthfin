import { router } from 'expo-router';
import { CalendarHeart, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components';
import { useAskFirst } from '@/features/home/asks/useAskFirst';
import { ProSheet, useProAccess } from '@/features/pro';
import { useToday } from '@/lib/hooks/useToday';
import { hasProFeature, SUBSCRIPTIONS_LIVE } from '@/lib/plans';
import { colors, radius, sizes, space } from '@/theme';
import type { MonthKey, MonthSummary } from '@/types';

import { reviewYearFor } from './year';
import { useT } from '@/lib/i18n';

/**
 * Home, from December 15 to January 31: "Your 2026 in review" (MonthFin Pro), once that year
 * has entries. Without Pro it opens the subscription sheet.
 */
export function YearReviewCard({
  uid,
  months,
}: {
  uid: string;
  months: Record<MonthKey, MonthSummary>;
}) {
  const t = useT();
  const today = useToday();
  const access = useProAccess();
  const [upgrade, setUpgrade] = useState(false);
  const year = reviewYearFor(today);
  const logged =
    year !== null &&
    Object.entries(months).some(
      ([month, summary]) => month.startsWith(`${year}-`) && summary.entryCount > 0,
    );
  // With Pro it asks in a popup first and the card is for later. Without Pro there is only the
  // card (Josue's rule): a popup that leads to the plans would feel like an ad.
  const hasReview = !!access && hasProFeature(access, SUBSCRIPTIONS_LIVE);
  const answered = useAskFirst(
    uid,
    logged && hasReview
      ? {
          kind: 'year',
          key: `year-${year}`,
          title: t('cards.yearReview', { year }),
          message: t('cards.yearReviewBody'),
          confirmLabel: t('cards.yearReviewOpen'),
          onConfirm: open,
        }
      : null,
  );

  function open() {
    if (!hasReview) {
      setUpgrade(true);
      return;
    }
    router.push({ pathname: '/year-review', params: { year: String(year) } });
  }

  if (!logged || !access || (hasReview && !answered)) return null;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('cards.yearReview', { year })}
        accessibilityHint={t('cards.yearReviewHint')}
        onPress={open}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Card style={styles.card}>
          <View style={styles.mark}>
            <CalendarHeart
              size={sizes.iconSmall}
              color={colors.ink}
              strokeWidth={sizes.iconStroke}
            />
          </View>
          <View style={styles.text}>
            <AppText variant="bodyStrong">{t('cards.yearReview', { year })}</AppText>
            <AppText variant="caption" color="inkMuted">
              {t('cards.yearReviewBody')}
            </AppText>
          </View>
          <ChevronRight
            size={sizes.iconSmall}
            color={colors.inkMuted}
            strokeWidth={sizes.iconStroke}
          />
        </Card>
      </Pressable>
      <ProSheet visible={upgrade} reason={{ kind: 'upgrade' }} onClose={() => setUpgrade(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  mark: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  pressed: { opacity: 0.7 },
});

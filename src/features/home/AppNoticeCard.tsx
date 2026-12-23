import { Megaphone } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components';
import { noticeText, useAppConfig } from '@/lib/appConfig';
import { t, useLanguage, useT } from '@/lib/i18n';
import { colors, sizes, space } from '@/theme';

/**
 * A short message from the MonthFin team (set on the admin dashboard), for example while
 * Coach is down. Shown on Home while it's on; amber when it's a warning.
 */
export function AppNoticeCard() {
  useT();
  const config = useAppConfig();
  const language = useLanguage();
  const notice = config?.notice;
  if (!notice) return null;
  const warning = notice.tone === 'warning';
  return (
    <Card tone={warning ? 'amber' : 'mint'} style={styles.card}>
      <View style={styles.row} accessible accessibilityRole="summary">
        <Megaphone
          size={sizes.iconSmall}
          color={warning ? colors.amberInk : colors.evergreen}
          strokeWidth={sizes.iconStroke}
        />
        <View style={styles.text}>
          <AppText variant="label" color={warning ? 'amberInk' : 'evergreen'}>
            {t('notice.label')}
          </AppText>
          <AppText>{noticeText(notice, language)}</AppText>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  text: { flex: 1, gap: 2 },
});

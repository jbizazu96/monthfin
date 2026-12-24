import {
  Download,
  FileSpreadsheet,
  FileText,
  Share2,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, NavHeader, RowIcon, Screen, type RowIconTint } from '@/components';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { showNotice } from '@/lib/dialog';
import { fetchAllEntries, useAccounts, useAllCategories, useMonths } from '@/lib/firebase';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useToday } from '@/lib/hooks/useToday';
import { t, useT } from '@/lib/i18n';
import { formatMonth } from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import { shareEntriesCsv } from './exportCsv';
import { csvFileName, exportSummary } from './logic';

const COLUMNS = ['date', 'type', 'amount', 'category', 'account', 'loggedBy', 'note'] as const;

function byId<T extends { id: string; name: string }>(list: T[] | undefined) {
  return Object.fromEntries((list ?? []).map((item) => [item.id, { name: item.name }]));
}

/**
 * Profile → Account → Export data (its own page, Josue's request): what the CSV file holds,
 * where it can go, then "Export CSV" opens the share sheet. Every entry is in it, all history,
 * whatever the plan; the file is made on the phone and nothing is uploaded.
 */
export function ExportScreen() {
  useT();
  const session = useHousehold();
  const hid = session?.household.id ?? '';
  const months = useMonths(hid);
  const allCategories = useAllCategories(hid);
  const accounts = useAccounts(hid);
  const today = useToday();
  const large = useLargeText();
  const [exporting, setExporting] = useState(false);
  if (!session) return null;
  const { household } = session;
  const summary = months ? exportSummary(months) : null;

  async function exportData() {
    if (summary && summary.count === 0) {
      showNotice({
        tone: 'info',
        title: t('exportScreen.emptyTitle'),
        message: t('exportScreen.emptyBody'),
      });
      return;
    }
    setExporting(true);
    try {
      const entries = await fetchAllEntries(hid);
      await shareEntriesCsv(
        entries,
        {
          categories: byId(allCategories),
          accounts: byId(accounts),
          members: household.members,
        },
        today,
      );
    } catch {
      showNotice({
        tone: 'warning',
        title: t('profile.exportFailed'),
        message: t('activity.reportTryAgain'),
      });
    } finally {
      setExporting(false);
    }
  }

  let range = t('exportScreen.loading');
  if (summary) {
    if (!summary.first || !summary.last) range = t('exportScreen.nothingYet');
    else if (summary.first === summary.last) range = formatMonth(summary.first);
    else
      range = t('exportScreen.range', {
        from: formatMonth(summary.first, 'MMM yyyy'),
        to: formatMonth(summary.last, 'MMM yyyy'),
      });
  }

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      footer={
        <Button
          label={exporting ? t('profile.preparing') : t('exportScreen.button')}
          loading={exporting}
          icon={
            exporting ? undefined : (
              <Download
                size={sizes.iconSmall}
                color={colors.white}
                strokeWidth={sizes.iconStroke}
              />
            )
          }
          accessibilityHint={t('profile.exportLabel')}
          onPress={exporting ? () => {} : exportData}
        />
      }
      floatFooter
    >
      <NavHeader
        title={t('profile.exportData')}
        left={{ label: t('components.tabProfile'), onPress: () => goBack() }}
      />

      <Rise order={0}>
        <Card tone="green" style={[styles.hero, !large && styles.heroRow]}>
          <HeroGradient />
          <View style={styles.heroIcon} importantForAccessibility="no-hide-descendants">
            <FileSpreadsheet size={sizes.icon} color={colors.ink} strokeWidth={sizes.iconStroke} />
          </View>
          <View style={styles.flex}>
            <AppText variant="label" color="onGreenMuted">
              {t('exportScreen.heroLabel')}
            </AppText>
            <AppText variant="h1" color="white">
              {summary
                ? t('exportScreen.entries', { count: summary.count })
                : t('exportScreen.loading')}
            </AppText>
            <AppText variant="caption" color="onGreenMuted">
              {range}
            </AppText>
          </View>
        </Card>
      </Rise>

      <Rise order={1}>
        <Section icon={FileSpreadsheet} tint="green" title={t('exportScreen.inFile')}>
          <Card style={styles.fileCard}>
            <AppText variant="body" color="inkMuted">
              {t('exportScreen.inFileBody')}
            </AppText>
            <View style={styles.columns}>
              {COLUMNS.map((key) => (
                <View key={key} style={styles.column}>
                  <AppText variant="label" color="evergreen">
                    {t(`csv.${key}`)}
                  </AppText>
                </View>
              ))}
            </View>
            <View style={styles.fileName}>
              <FileText
                size={sizes.iconSmall}
                color={colors.inkMuted}
                strokeWidth={sizes.iconStroke}
              />
              <AppText variant="caption" color="inkMuted" style={styles.flex}>
                {csvFileName(today)}
              </AppText>
            </View>
          </Card>
        </Section>
      </Rise>

      <Rise order={2}>
        <Section icon={Share2} tint="blue" title={t('exportScreen.whereTitle')}>
          <Card>
            <AppText variant="body" color="inkMuted">
              {t('exportScreen.whereBody')}
            </AppText>
          </Card>
        </Section>
      </Rise>

      <Rise order={3}>
        <Card tone="mint" style={styles.note}>
          <ShieldCheck
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {t('exportScreen.note')}
          </AppText>
        </Card>
      </Rise>
    </Screen>
  );
}

/** A group with a title and a round icon. */
function Section({
  icon,
  tint,
  title,
  children,
}: {
  icon: LucideIcon;
  tint: RowIconTint;
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionTitle}>
        <RowIcon icon={icon} tint={tint} />
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  hero: { gap: space.md },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { gap: space.md },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  fileCard: { gap: space.md },
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  column: {
    backgroundColor: colors.mintWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  fileName: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: space.md,
  },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
});

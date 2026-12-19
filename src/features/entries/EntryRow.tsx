import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, CategoryIcon, Money } from '@/components';
import { entryLabels, signedAmount } from '@/features/home/logic';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { formatDate, parseDateKey } from '@/lib/money';
import { colors, space } from '@/theme';
import type { Account, Category, Entry } from '@/types';
import { useT } from '@/lib/i18n';

/** Names for showing entries: categories, accounts and household members by id. */
export interface EntryNames {
  categories: Record<string, Category>;
  accounts: Record<string, Account>;
  members: Record<string, { name: string }>;
}

/** Build EntryNames from the lists the screen already has. */
export function entryNames(
  categories: Category[],
  accounts: Account[],
  members: Record<string, { name: string }>,
): EntryNames {
  return {
    categories: Object.fromEntries(categories.map((c) => [c.id, c])),
    accounts: Object.fromEntries(accounts.map((a) => [a.id, a])),
    members,
  };
}

interface Props {
  entry: Entry;
  names: EntryNames;
  /** Draw the divider line above this row (all rows but the first in a card). */
  divider: boolean;
  /** Start the subtitle with the date ("Dec 16 · Maria"), for lists that span days. */
  showDate?: boolean;
  /** Show only, no tapping (Activity is read only). */
  readOnly?: boolean;
}

/** One entry in a card list. Tap to change or delete it (Edit entry), unless read only. */
export function EntryRow({ entry, names, divider, showDate, readOnly }: Props) {
  const { title, subtitle } = entryLabels(entry, names);
  const category = entry.categoryId ? names.categories[entry.categoryId] : undefined;
  const account = entry.accountId ? names.accounts[entry.accountId] : undefined;
  const amount = signedAmount(entry);
  const large = useLargeText();
  const t = useT();
  const line = showDate
    ? `${formatDate(parseDateKey(entry.date), t('dates.monthDay'))} · ${subtitle}`
    : subtitle;
  const content = (
    <>
      <CategoryIcon
        type={entry.type}
        icon={category?.icon}
        name={category?.name ?? account?.name}
        accountType={account?.type}
      />
      <View style={styles.text}>
        <AppText variant="bodyStrong" numberOfLines={large ? undefined : 1}>
          {title}
        </AppText>
        <AppText variant="caption" color="inkMuted" numberOfLines={large ? undefined : 1}>
          {line}
        </AppText>
      </View>
      <Money cents={amount} signed variant="bodyStrong" color={amount >= 0 ? 'evergreen' : 'ink'} />
    </>
  );
  if (readOnly) {
    return (
      <View style={[styles.row, divider && styles.divider]} accessible>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t('cards.opensEntry')}
      onPress={() => router.push({ pathname: '/entry/[id]', params: { id: entry.id } })}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 56,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  pressed: { backgroundColor: colors.mintWash },
  text: { flex: 1, gap: 2 },
});

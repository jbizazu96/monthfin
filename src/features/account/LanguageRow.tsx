import { router } from 'expo-router';
import type { ReactNode } from 'react';

import { ListRow } from '@/components';
import { useLanguage, useT } from '@/lib/i18n';
import { useHousehold } from '@/lib/session';

/**
 * Profile → Account → Language (Josue's choice: easy to find, not inside Your account). Shows the
 * language in use and opens the Language page (Same as my phone, English or Français).
 */
export function LanguageRow({ divider, left }: { divider?: boolean; left?: ReactNode }) {
  const t = useT();
  const session = useHousehold();
  const language = useLanguage();
  if (!session) return null;
  const following = !session.profile.language;
  const languageName = language === 'fr' ? t('language.french') : t('language.english');
  return (
    <ListRow
      divider={divider}
      left={left}
      title={t('language.title')}
      value={languageName}
      showChevron
      accessibilityLabel={`${t('language.title')}: ${
        following ? `${t('language.phone')}, ${languageName}` : languageName
      }`}
      onPress={() => router.push('/settings/language')}
    />
  );
}

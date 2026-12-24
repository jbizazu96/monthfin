import { type ReactNode, useState } from 'react';

import { ListRow, OptionModal } from '@/components';
import { updateMyLanguage } from '@/lib/firebase';
import { useLanguage, useT } from '@/lib/i18n';
import { useHousehold } from '@/lib/session';

type LanguageChoice = 'phone' | 'en' | 'fr';

/**
 * Profile → Account → Language (Josue's choice: easy to find, not inside Your account). Same as
 * my phone, English or Français; saved on the account right away and applied at once.
 */
export function LanguageRow({ divider, left }: { divider?: boolean; left?: ReactNode }) {
  const t = useT();
  const session = useHousehold();
  const language = useLanguage();
  const [open, setOpen] = useState(false);
  if (!session) return null;
  const choice: LanguageChoice = session.profile.language ?? 'phone';
  const languageName = language === 'fr' ? t('language.french') : t('language.english');
  const options = [
    { value: 'phone' as const, label: t('language.phone') },
    { value: 'en' as const, label: t('language.english') },
    { value: 'fr' as const, label: t('language.french') },
  ];
  return (
    <>
      <ListRow
        divider={divider}
        left={left}
        title={t('language.title')}
        value={languageName}
        showChevron
        accessibilityLabel={`${t('language.title')}: ${
          choice === 'phone' ? `${t('language.phone')}, ${languageName}` : languageName
        }`}
        onPress={() => setOpen(true)}
      />
      <OptionModal<LanguageChoice>
        visible={open}
        title={t('language.title')}
        value={choice}
        options={options}
        onPick={(next) => {
          setOpen(false);
          updateMyLanguage(session.user.uid, next === 'phone' ? null : next);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

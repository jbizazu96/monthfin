import { AtSign, Mail } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Platform } from 'react-native';

import { ListRow, RowIcon } from '@/components';
import { OptionModal, type Option } from '@/components/OptionField';
import { t, useT } from '@/lib/i18n';
import { contactSupport, showSupportAddress } from '@/lib/links';
import { installedMailApps, type MailApp } from '@/lib/mailApps';

const OTHER = 'other';

/**
 * Profile → Help → Contact us. On iPhone it asks which email app to write from (Josue's
 * request): the phone's default app, then Gmail, Outlook, Yahoo Mail or Spark when installed,
 * and Other (shows the address). Android already asks with its own app list, so the email opens
 * straight away there.
 */
export function ContactUsRow({ divider }: { divider?: boolean }) {
  useT();
  const [apps, setApps] = useState<MailApp[] | null>(null);

  const open = () => {
    if (Platform.OS !== 'ios') {
      contactSupport();
      return;
    }
    installedMailApps((url) => Linking.canOpenURL(url)).then(setApps);
  };

  const options: Option<string>[] = [
    ...(apps ?? []).map((app) => ({
      value: app.id,
      label: app.id === 'default' ? t('profile.mailDefault') : app.name,
      icon: Mail,
    })),
    { value: OTHER, label: t('profile.mailOther'), icon: AtSign },
  ];

  return (
    <>
      <ListRow
        divider={divider}
        left={<RowIcon icon={Mail} tint="blue" />}
        title={t('profile.contact')}
        value={t('profile.email')}
        showChevron
        onPress={open}
      />
      <OptionModal
        visible={apps !== null}
        title={t('profile.mailWhich')}
        value={null}
        options={options}
        onPick={(id) => {
          const app = apps?.find((a) => a.id === id);
          setApps(null);
          if (app) contactSupport(app);
          else showSupportAddress(false);
        }}
        onClose={() => setApps(null)}
      />
    </>
  );
}

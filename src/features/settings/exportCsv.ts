import type { Entry } from '@/types';

import { csvFileName, entriesCsv, type CsvNames } from './logic';
import { t } from '@/lib/i18n';

/**
 * Writes every entry to a .csv file in the app's cache folder and opens the share sheet,
 * so people can save it to Files, mail it, or open it in a spreadsheet app. The file stays
 * on the phone; nothing is uploaded unless the person picks somewhere to send it.
 *
 * The file and sharing packages are native code, loaded only when someone taps Export:
 * on a dev build made before they were added, only Export fails, not the whole Profile tab.
 */
export async function shareEntriesCsv(
  entries: Entry[],
  names: CsvNames,
  today: string,
): Promise<void> {
  const { File, Paths } = await import('expo-file-system');
  const { shareAsync } = await import('expo-sharing');
  const file = new File(Paths.cache, csvFileName(today));
  file.create({ overwrite: true });
  await file.write(entriesCsv(entries, names));
  await shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    dialogTitle: t('csv.title'),
  });
}

import { t } from '@/lib/i18n';

import { monthReportHtml, reportFileName, type MonthReport } from './logic';

/**
 * Turns the report into a PDF on the phone and opens the share sheet (Files, Mail, print...).
 * Nothing is uploaded unless the person picks somewhere to send it.
 *
 * expo-print, expo-file-system and expo-sharing are native code, loaded only when someone taps
 * the button: on a dev build made before expo-print was added, only this button fails.
 */
export async function shareMonthReport(report: MonthReport): Promise<void> {
  const { printToFileAsync } = await import('expo-print');
  const { File, Paths } = await import('expo-file-system');
  const { shareAsync } = await import('expo-sharing');
  // expo-print names the file with a random id; copy it to a name people recognize.
  const { uri } = await printToFileAsync({ html: monthReportHtml(report) });
  const printed = new File(uri);
  const named = new File(Paths.cache, reportFileName(report.month));
  printed.move(named, { overwrite: true });
  await shareAsync(named.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: t('year.share'),
  });
}

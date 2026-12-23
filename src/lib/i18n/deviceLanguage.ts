import { File, Paths } from 'expo-file-system';

import type { Language } from '@/types';

/**
 * The last language picked on this phone, kept in a small file so the Log in screen still shows
 * it after logging out or restarting the app (Josue's rule: the pick stays everywhere). The
 * account's `language` stays the real choice; this is only the phone's memory of it.
 */

const FILE_NAME = 'language.txt';

/** The remembered language, or null (none yet, "Same as my phone", or the file can't be read). */
export function readDeviceLanguage(): Language | null {
  try {
    const file = new File(Paths.document, FILE_NAME);
    if (!file.exists) return null;
    const text = file.textSync().trim();
    return text === 'en' || text === 'fr' ? text : null;
  } catch {
    return null;
  }
}

/** Remember a language on this phone; null forgets it (follow the phone again). */
export function writeDeviceLanguage(language: Language | null): void {
  try {
    const file = new File(Paths.document, FILE_NAME);
    if (language === null) {
      if (file.exists) file.delete();
      return;
    }
    if (!file.exists) file.create();
    file.write(language).catch(() => undefined);
  } catch {
    // Not remembering is fine: the account still has the choice.
  }
}

// Contact us (Josue's request): on iPhone, ask which email app to write from. Each app opens a
// new email through its own link; iOS only answers canOpenURL for the schemes listed in
// app.json (ios.infoPlist.LSApplicationQueriesSchemes), so a new app needs its scheme there too.

export type MailAppId = 'default' | 'gmail' | 'outlook' | 'yahoo' | 'spark';

export interface MailApp {
  id: MailAppId;
  /** Shown as is (app names aren't translated); the default app's name comes from the texts. */
  name: string;
  /** A link that only opens if the app is installed (asked with canOpenURL). */
  probe: string;
  compose: (to: string, subject: string) => string;
}

const q = encodeURIComponent;

export const MAIL_APPS: MailApp[] = [
  {
    id: 'default',
    name: '',
    probe: 'mailto:',
    compose: (to, subject) => `mailto:${to}?subject=${q(subject)}`,
  },
  {
    id: 'gmail',
    name: 'Gmail',
    probe: 'googlegmail://',
    compose: (to, subject) => `googlegmail://co?to=${q(to)}&subject=${q(subject)}`,
  },
  {
    id: 'outlook',
    name: 'Outlook',
    probe: 'ms-outlook://',
    compose: (to, subject) => `ms-outlook://compose?to=${q(to)}&subject=${q(subject)}`,
  },
  {
    id: 'yahoo',
    name: 'Yahoo Mail',
    probe: 'ymail://',
    compose: (to, subject) => `ymail://mail/compose?to=${q(to)}&subject=${q(subject)}`,
  },
  {
    id: 'spark',
    name: 'Spark',
    probe: 'readdle-spark://',
    compose: (to, subject) => `readdle-spark://compose?recipient=${q(to)}&subject=${q(subject)}`,
  },
];

/** The apps this phone has, in MAIL_APPS order (`canOpen` asks the phone). */
export async function installedMailApps(
  canOpen: (url: string) => Promise<boolean>,
): Promise<MailApp[]> {
  const found = await Promise.all(MAIL_APPS.map((app) => canOpen(app.probe).catch(() => false)));
  return MAIL_APPS.filter((_, i) => found[i]);
}

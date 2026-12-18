// MonthFin emails (sent through Resend): the design, the three messages, and the rules for when
// they go. Pure functions (no Firebase, no network), so they can be tested on their own.
// Privacy: emails never include amounts, balances or categories, like the phone's reminders.

/** The app's colors (src/theme/tokens.ts), for emails. */
const C = {
  evergreen: '#1F5F4A',
  evergreenDark: '#174A39',
  harvest: '#F2B544',
  ink: '#1C2421',
  inkMuted: '#4A5651',
  linen: '#F7F5F0',
  card: '#FFFFFF',
  border: '#E6E1D6',
  divider: '#EFEBE3',
  onGreenMuted: '#CFE3DA',
};

/** The content id of the logo attached to every email (see logo.ts). */
export const LOGO_CID = 'monthfin-logo';

export const SENDERS = {
  verify: 'MonthFin <verify@monthfin.com>',
  reset: 'MonthFin <reset@monthfin.com>',
  info: 'MonthFin <info@monthfin.com>',
} as const;
export const REPLY_TO = 'info@monthfin.com';

/**
 * MonthFin's own page for the links in "Confirm your email" and "Reset your password"
 * (web/auth/action, on Firebase Hosting). Move to monthfin.app once that domain points here.
 */
export const ACTION_PAGE = 'https://monthfin.web.app/auth/action';

/**
 * Firebase's link (to its plain default page) turned into a link to MonthFin's page, keeping
 * only what that page needs: mode, oobCode (the one-time code) and apiKey.
 */
export function actionLink(firebaseLink: string, page = ACTION_PAGE): string {
  const from = new URL(firebaseLink).searchParams;
  const to = new URL(page);
  for (const name of ['mode', 'oobCode', 'apiKey']) {
    const value = from.get(name);
    if (!value) throw new Error(`Firebase link without ${name}`);
    to.searchParams.set(name, value);
  }
  return to.toString();
}

export interface Email {
  subject: string;
  html: string;
  text: string;
}

/** Text safe to put in HTML (names and emails people typed). */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface Layout {
  /** Shown in the inbox list after the subject. */
  preview: string;
  title: string;
  /** Paragraphs, already escaped. */
  paragraphs: string[];
  button?: { label: string; url: string };
  /** Small print under the button (escaped). */
  note?: string;
  /** Why they got it (escaped). */
  footer: string;
}

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/**
 * The MonthFin email: a green header with the logo, a white card, one evergreen button, and a
 * short footer. Built from tables and inline styles, which every mail app understands.
 */
export function layout(content: Layout, year: number): string {
  const paragraphs = content.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:${C.inkMuted};">${p}</p>`,
    )
    .join('');
  const button = content.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;"><tr><td style="border-radius:18px;background:${C.evergreen};">
<a href="${escapeHtml(content.button.url)}" style="display:inline-block;padding:15px 30px;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:18px;">${escapeHtml(content.button.label)}</a>
</td></tr></table>`
    : '';
  const note = content.note
    ? `<p style="margin:0;font-size:13px;line-height:1.5;color:${C.inkMuted};">${content.note}</p>`
    : '';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${escapeHtml(content.title)}</title></head>
<body style="margin:0;padding:0;background:${C.linen};font-family:${FONT};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(content.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.linen};">
<tr><td align="center" style="padding:28px 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${C.card};border:1px solid ${C.border};border-radius:20px;overflow:hidden;">
<tr><td bgcolor="${C.evergreen}" style="background:${C.evergreen};background-image:linear-gradient(135deg,${C.evergreen},${C.evergreenDark});padding:28px 32px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle;padding-right:14px;"><img src="cid:${LOGO_CID}" width="52" height="52" alt="MonthFin" style="display:block;border:0;border-radius:14px;"></td>
<td style="vertical-align:middle;"><div style="font-size:26px;font-weight:700;letter-spacing:-0.5px;color:#FFFFFF;">MonthFin</div>
<div style="font-size:14px;font-weight:500;color:#FFFFFF;padding-top:2px;">Your money, one month at a time.</div></td>
</tr></table></td></tr>
<tr><td style="height:4px;background:${C.harvest};font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:32px 32px 12px;">
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.25;letter-spacing:-0.3px;color:${C.ink};">${escapeHtml(content.title)}</h1>
${paragraphs}${button}${note}
</td></tr>
<tr><td style="padding:20px 32px 28px;border-top:1px solid ${C.divider};">
<p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:${C.inkMuted};text-align:center;">${content.footer}</p>
<p style="margin:0;font-size:13px;color:${C.inkMuted};text-align:center;">&copy; ${year} MonthFin. MonthFin never connects to your bank.</p>
</td></tr>
</table></td></tr></table></body></html>`;
}

const greeting = (name: string) => (name.trim() ? `Hi ${escapeHtml(name.trim())},` : 'Hi,');

/** Sent at sign-up (verify@): the Firebase link that confirms the email address. */
export function verifyEmail(name: string, link: string, year: number): Email {
  return {
    subject: 'Confirm your email for MonthFin',
    html: layout(
      {
        preview: 'One tap to confirm your email.',
        title: 'Confirm your email',
        paragraphs: [
          `${greeting(name)} welcome to MonthFin. Tap the button to confirm this is your email address. It keeps your account safe and lets us send you payday reminders.`,
        ],
        button: { label: 'Confirm email', url: link },
        note: `Button not working? Copy this link into your browser:<br><a href="${escapeHtml(link)}" style="color:${C.evergreen};word-break:break-all;">${escapeHtml(link)}</a>`,
        footer:
          'You got this because someone signed up for MonthFin with this email. If it wasn’t you, you can ignore it.',
      },
      year,
    ),
    text: `${name.trim() ? `Hi ${name.trim()},` : 'Hi,'} welcome to MonthFin. Confirm your email address with this link:\n\n${link}\n\nIf you didn't sign up for MonthFin, you can ignore this email.`,
  };
}

/** "Forgot password?" (reset@): the Firebase link to pick a new password (works for an hour). */
export function resetEmail(name: string, email: string, link: string, year: number): Email {
  return {
    subject: 'Reset your MonthFin password',
    html: layout(
      {
        preview: 'Pick a new password. The link works for 1 hour.',
        title: 'Reset your password',
        paragraphs: [
          `${greeting(name)} we got a request to reset the password for ${escapeHtml(email)}. Tap the button to pick a new one. The link works for 1 hour.`,
        ],
        button: { label: 'Reset password', url: link },
        note: `Button not working? Copy this link into your browser:<br><a href="${escapeHtml(link)}" style="color:${C.evergreen};word-break:break-all;">${escapeHtml(link)}</a>`,
        footer: 'Didn’t ask for this? You can ignore this email. Your password stays the same.',
      },
      year,
    ),
    text: `${name.trim() ? `Hi ${name.trim()},` : 'Hi,'} reset the password for ${email} with this link (it works for 1 hour):\n\n${link}\n\nDidn't ask for this? Ignore this email; your password stays the same.`,
  };
}

/** On payday (info@): a nudge to log what came in. No amounts, ever. */
export function paydayEmail(name: string, year: number): Email {
  return {
    subject: 'It’s payday',
    html: layout(
      {
        preview: 'Log what came in, so this month’s money left is right.',
        title: name.trim() ? `Happy payday, ${name.trim()}!` : 'Happy payday!',
        paragraphs: [
          'Your paycheck is due today. Open MonthFin on your phone and log what came in, so your money left this month is right.',
          'It only takes a few seconds, and it keeps your plan for the month on track.',
        ],
        footer:
          'You get this on paydays you set up in MonthFin. To stop these emails, open MonthFin, then Profile, then Reminders, and turn off “Payday email”.',
      },
      year,
    ),
    text: `${name.trim() ? `Happy payday, ${name.trim()}!` : 'Happy payday!'} Your paycheck is due today. Open MonthFin on your phone and log what came in, so your money left this month is right.\n\nTo stop these emails: MonthFin > Profile > Reminders > Payday email.`,
  };
}

// ---------- when emails go ----------

/** Verification and reset emails allowed per person in an hour (stops inbox flooding). */
export const MAX_EMAILS_PER_HOUR = 3;
const HOUR_MS = 3600 * 1000;

/** Times of recent sends still inside the hour, or null when another one would be too many. */
export function nextSendTimes(sentMs: unknown, nowMs: number): number[] | null {
  const recent = (Array.isArray(sentMs) ? sentMs : [])
    .filter((t): t is number => typeof t === 'number' && nowMs - t < HOUR_MS)
    .slice(-MAX_EMAILS_PER_HOUR);
  if (recent.length >= MAX_EMAILS_PER_HOUR) return null;
  return [...recent, nowMs];
}

/** A plausible email address (the real check is Firebase finding the account). */
export function cleanEmail(typed: unknown): string | null {
  if (typeof typed !== 'string') return null;
  const email = typed.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/** Payday emails go out from this local hour (like the phone's payday reminder, 9 AM). */
export const PAYDAY_EMAIL_HOUR = 9;

/** 'YYYY-MM-DD' in a time zone (falls back to Chicago for an unknown zone, like quiet hours). */
export function localDateKey(nowMs: number, timeZone: string): string {
  const read = (zone: string) =>
    new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: zone,
    }).format(new Date(nowMs));
  try {
    return read(timeZone || 'America/Chicago');
  } catch {
    return read('America/Chicago');
  }
}

type Frequency = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** The payday after `day` (same rules as nextPayday in src/lib/money/income.ts). */
export function nextPayday(day: string, frequency: Frequency, dueDay?: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  switch (frequency) {
    case 'weekly':
      date.setUTCDate(date.getUTCDate() + 7);
      return key(date);
    case 'biweekly':
      date.setUTCDate(date.getUTCDate() + 14);
      return key(date);
    case 'monthly': {
      const year = m === 12 ? y + 1 : y;
      const month = m === 12 ? 0 : m;
      return key(new Date(Date.UTC(year, month, Math.min(dueDay ?? d, daysIn(year, month)))));
    }
    case 'yearly':
      return key(new Date(Date.UTC(y + 1, m - 1, Math.min(d, daysIn(y + 1, m - 1)))));
  }
}

/**
 * Whether `today` is a payday of this repeating income: its next payday, or a later one (if
 * earlier paychecks were never confirmed, the next date stays behind).
 */
export function isPayday(
  item: { nextDate?: unknown; frequency?: unknown; dueDay?: unknown },
  today: string,
): boolean {
  const frequencies = ['weekly', 'biweekly', 'monthly', 'yearly'];
  if (typeof item.nextDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.nextDate)) return false;
  if (typeof item.frequency !== 'string' || !frequencies.includes(item.frequency)) return false;
  const dueDay = typeof item.dueDay === 'number' ? item.dueDay : undefined;
  let day = item.nextDate;
  for (let i = 0; i < 1000 && day < today; i++) {
    day = nextPayday(day, item.frequency as Frequency, dueDay);
  }
  return day === today;
}

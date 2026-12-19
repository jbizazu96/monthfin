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
export const ACTION_PAGE = 'https://www.monthfin.com/auth/action';

/** The page an email's "Stop these emails" link opens (web/email/unsubscribe). */
export const UNSUBSCRIBE_PAGE = 'https://www.monthfin.com/email/unsubscribe';
/** Where mail apps send their one-click unsubscribe (the emailUnsubscribe function). */
export const UNSUBSCRIBE_ENDPOINT =
  'https://us-central1-monthfin.cloudfunctions.net/emailUnsubscribe';

/** Reminder emails people can stop, and the setting each one turns off (users/{uid}/private/reminders). */
export const UNSUBSCRIBE_KINDS = {
  payday: 'paydayEmail',
  checkin: 'checkinEmail',
  wins: 'winsEmail',
} as const;
export type UnsubscribeKind = keyof typeof UNSUBSCRIBE_KINDS;

export function isUnsubscribeKind(kind: unknown): kind is UnsubscribeKind {
  return typeof kind === 'string' && Object.hasOwn(UNSUBSCRIBE_KINDS, kind);
}

/** The link (and the one-click address) that stops one kind of reminder email for one person. */
export function unsubscribeLinks(
  uid: string,
  kind: UnsubscribeKind,
  token: string,
): { page: string; oneClick: string } {
  const query = new URLSearchParams({ u: uid, k: kind, t: token }).toString();
  return { page: `${UNSUBSCRIBE_PAGE}?${query}`, oneClick: `${UNSUBSCRIBE_ENDPOINT}?${query}` };
}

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
  /** A "Stop these emails" link under the footer (reminder emails). */
  unsubscribe?: { label: string; url: string };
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
<p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:${C.inkMuted};text-align:center;">${content.footer}</p>${
    content.unsubscribe
      ? `\n<p style="margin:0 0 6px;font-size:13px;line-height:1.5;text-align:center;"><a href="${escapeHtml(content.unsubscribe.url)}" style="color:${C.evergreen};">${escapeHtml(content.unsubscribe.label)}</a></p>`
      : ''
  }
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

const hi = (name: string) => (name.trim() ? `Hi ${name.trim()},` : 'Hi,');

/** On payday (info@): a nudge to log what came in. No amounts, ever. */
export function paydayEmail(name: string, year: number, unsubscribeUrl: string): Email {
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
          'You get this on paydays you set up in MonthFin. You can also turn it off in MonthFin: Profile, then Reminders, then “Payday email”.',
        unsubscribe: { label: 'Stop payday emails', url: unsubscribeUrl },
      },
      year,
    ),
    text: `${name.trim() ? `Happy payday, ${name.trim()}!` : 'Happy payday!'} Your paycheck is due today. Open MonthFin on your phone and log what came in, so your money left this month is right.\n\nStop payday emails: ${unsubscribeUrl}`,
  };
}

/** Month-end check-in (info@), on the 28th at 7 PM like the phone's reminder. No amounts. */
export function checkinEmail(
  name: string,
  monthLabel: string,
  nextMonthLabel: string,
  year: number,
  unsubscribeUrl: string,
): Email {
  return {
    subject: `Time for your ${monthLabel} check-in`,
    html: layout(
      {
        preview: `Look back at ${monthLabel} and plan ${nextMonthLabel}.`,
        title: 'Time for your month-end check-in',
        paragraphs: [
          `${greeting(name)} ${escapeHtml(monthLabel)} is almost over. Open MonthFin on your phone to look back at how the month went and plan ${escapeHtml(nextMonthLabel)}.`,
          'It takes about five minutes, and a little planning now makes next month easier.',
        ],
        footer:
          'You get this once a month. You can also turn it off in MonthFin: Profile, then Reminders, then “Check-in email”.',
        unsubscribe: { label: 'Stop check-in emails', url: unsubscribeUrl },
      },
      year,
    ),
    text: `${hi(name)} ${monthLabel} is almost over. Open MonthFin on your phone to look back at the month and plan ${nextMonthLabel}.\n\nStop check-in emails: ${unsubscribeUrl}`,
  };
}

/** Once, when onboarding is done (info@): what to do first. `joined`: they joined with a code. */
export function welcomeEmail(name: string, joined: boolean, year: number): Email {
  const steps = [
    'Log as you go: tap + and add an expense in a few seconds.',
    'Check Home to see how much money is left this month.',
    'At the end of the month, do the check-in to look back and plan the next one.',
    ...(joined ? [] : ['Budgeting with someone? Invite them from Profile, then Invite.']),
  ];
  return {
    subject: 'Welcome to MonthFin',
    html: layout(
      {
        preview: 'Your budget is ready. Here’s how to get the most from it.',
        title: name.trim() ? `Welcome, ${name.trim()}!` : 'Welcome to MonthFin!',
        paragraphs: [
          joined
            ? 'You’re in! You now share a budget with your household. Here’s how to get going:'
            : 'Your budget is ready. Here’s how to get going:',
          steps.map((step) => `• ${escapeHtml(step)}`).join('<br>'),
          'Questions or ideas? Just reply to this email.',
        ],
        footer: 'You got this because you set up MonthFin. We send it only once.',
      },
      year,
    ),
    text: `${name.trim() ? `Welcome, ${name.trim()}!` : 'Welcome to MonthFin!'}\n\n${steps.map((step) => `- ${step}`).join('\n')}\n\nQuestions or ideas? Just reply to this email.`,
  };
}

/** Right after a new password is saved (reset@): so a stranger's change doesn't go unnoticed. */
export function passwordChangedEmail(name: string, email: string, year: number): Email {
  return {
    subject: 'Your MonthFin password was changed',
    html: layout(
      {
        preview: 'If this was you, there’s nothing to do.',
        title: 'Your password was changed',
        paragraphs: [
          `${greeting(name)} the password for ${escapeHtml(email)} was just changed. If this was you, there’s nothing to do.`,
          'Wasn’t you? Open MonthFin, tap “Forgot password?” to pick a new password right away, and write to info@monthfin.com so we can help.',
        ],
        footer: 'We send this every time the password changes, to keep your account safe.',
      },
      year,
    ),
    text: `${hi(name)} the password for ${email} was just changed. If this was you, there's nothing to do.\n\nWasn't you? Open MonthFin, tap "Forgot password?" to pick a new password, and write to info@monthfin.com.`,
  };
}

/** After Delete account (info@): proof it's done, and a warning if it wasn't them. */
export function accountDeletedEmail(name: string, year: number): Email {
  return {
    subject: 'Your MonthFin account is deleted',
    html: layout(
      {
        preview: 'Your account and your personal data are gone.',
        title: 'Your account is deleted',
        paragraphs: [
          `${greeting(name)} your MonthFin account is deleted, along with your settings, Coach chats and other personal data. If you shared a budget, the entries you logged stay with that household.`,
          'Thanks for using MonthFin. You’re welcome back any time.',
          'Didn’t delete your account? Write to info@monthfin.com right away.',
        ],
        footer: 'This is the last email we send to this address.',
      },
      year,
    ),
    text: `${hi(name)} your MonthFin account is deleted, along with your settings, Coach chats and other personal data. If you shared a budget, the entries you logged stay with that household.\n\nDidn't delete your account? Write to info@monthfin.com right away.`,
  };
}

/** To the owner when someone joins with their invite code (info@). */
export function memberJoinedEmail(
  ownerName: string,
  memberName: string,
  householdName: string,
  year: number,
): Email {
  const member = memberName.trim() || 'Someone';
  return {
    subject: `${member} joined your MonthFin budget`,
    html: layout(
      {
        preview: `${member} used your invite code.`,
        title: `${member} joined your budget`,
        paragraphs: [
          `${greeting(ownerName)} ${escapeHtml(member)} used your invite code and now shares “${escapeHtml(householdName)}” with you. You’ll both see the same budget and entries.`,
          'Don’t know who this is? Open MonthFin, then Profile, then Invite, and tap Remove.',
        ],
        footer: 'You got this because you own this budget in MonthFin.',
      },
      year,
    ),
    text: `${hi(ownerName)} ${member} used your invite code and now shares "${householdName}" with you.\n\nDon't know who this is? Open MonthFin > Profile > Invite and tap Remove.`,
  };
}

/** "Dec 26" from 'YYYY-MM-DD' (no time zones involved). */
export function shortDate(day: string): string {
  const [, month, date] = day.split('-').map(Number);
  const names = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  return `${names[(month ?? 1) - 1] ?? ''} ${date ?? ''}`.trim();
}

/**
 * To the partner, the day after the owner's MonthFin Pro Couple plan ended: nothing changes
 * until `lastDay`, then they continue on their own free budget. Calm, no blame, no amounts.
 */
export function coupleEndedPartnerEmail(
  partnerName: string,
  ownerName: string,
  lastDay: string,
  year: number,
): Email {
  const owner = ownerName.trim() || 'Your partner';
  const until = shortDate(lastDay);
  return {
    subject: `${owner}’s MonthFin Pro Couple plan has ended`,
    html: layout(
      {
        preview: `You keep MonthFin Pro and your shared budget until ${until}.`,
        title: 'Your shared plan has ended',
        paragraphs: [
          `${greeting(partnerName)} ${escapeHtml(owner)}’s MonthFin Pro Couple plan has ended. Nothing changes for now: you keep MonthFin Pro and your shared budget until ${until}.`,
          `If ${escapeHtml(owner)} renews before then, everything carries on. If not, you’ll continue on MonthFin Free with your own budget. The entries you logged stay in the shared budget.`,
        ],
        footer: 'You got this because you share a budget in MonthFin.',
      },
      year,
    ),
    text: `${hi(partnerName)} ${owner}'s MonthFin Pro Couple plan has ended. You keep MonthFin Pro and your shared budget until ${until}.\n\nIf ${owner} renews before then, everything carries on. If not, you'll continue on MonthFin Free with your own budget. The entries you logged stay in the shared budget.`,
  };
}

/** To the owner, the same day: their partner stays until `lastDay` unless they renew. */
export function coupleEndedOwnerEmail(
  ownerName: string,
  partnerName: string,
  lastDay: string,
  year: number,
): Email {
  const partner = partnerName.trim() || 'Your partner';
  const until = shortDate(lastDay);
  return {
    subject: 'Your MonthFin Pro Couple plan has ended',
    html: layout(
      {
        preview: `${partner} keeps your shared budget until ${until}.`,
        title: 'Your Couple plan has ended',
        paragraphs: [
          `${greeting(ownerName)} your MonthFin Pro Couple plan has ended. ${escapeHtml(partner)} keeps MonthFin Pro and your shared budget until ${until}.`,
          'To keep budgeting together, renew Couple in MonthFin: Profile, then Your plan. Your budget and entries stay either way.',
        ],
        footer: 'You got this because you own this budget in MonthFin.',
      },
      year,
    ),
    text: `${hi(ownerName)} your MonthFin Pro Couple plan has ended. ${partner} keeps MonthFin Pro and your shared budget until ${until}.\n\nTo keep budgeting together, renew Couple in MonthFin: Profile > Your plan. Your budget and entries stay either way.`,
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

/** When a reset counts as a fresh password change worth an email: changed within 10 minutes. */
export const PASSWORD_CHANGE_WINDOW_MS = 10 * 60 * 1000;

/**
 * The time of a password change to tell the person about, or null. Firebase moves
 * `tokensValidAfterTime` (signs other phones out) when the password changes; at sign-up it is
 * the creation time, which doesn't count.
 */
export function freshPasswordChange(
  user: { tokensValidAfterTime?: string; creationTime?: string },
  nowMs: number,
): number | null {
  const changed = Date.parse(user.tokensValidAfterTime ?? '');
  const created = Date.parse(user.creationTime ?? '');
  if (!Number.isFinite(changed)) return null;
  if (Number.isFinite(created) && changed - created < 60 * 1000) return null;
  const age = nowMs - changed;
  return age >= -60 * 1000 && age <= PASSWORD_CHANGE_WINDOW_MS ? changed : null;
}

/** The check-in email goes out on this day of the month, from this local hour (like the phone). */
export const CHECKIN_EMAIL_DAY = 28;
export const CHECKIN_EMAIL_HOUR = 19;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * For a local date 'YYYY-MM-DD': the month to check in ('YYYY-MM'), its name and the next
 * month's name, when it's check-in day; otherwise null.
 */
export function checkinMonth(
  today: string,
): { month: string; label: string; nextLabel: string } | null {
  const [y, m, d] = today.split('-').map(Number);
  if (!y || !m || d !== CHECKIN_EMAIL_DAY) return null;
  return { month: `${y}-${pad(m)}`, label: MONTHS[m - 1], nextLabel: MONTHS[m % 12] };
}

// ---------- wins (kudos) ----------

/** A win in words, for the kudos email. The app's titles (src/features/wins/logic.ts). */
export interface WinWords {
  /** Short name, like "Halfway to Vacation". */
  title: string;
  /** One sentence. */
  line: string;
  /** Bigger wins lead the subject: goal reached 3, debt-free 3, halfway 2, others 1. */
  weight: number;
}

const monthName = (key: string): string => {
  const [y, m] = key.split('-').map(Number);
  return y && m >= 1 && m <= 12 ? `${MONTHS[m - 1]} ${y}` : '';
};

/**
 * Words for a badge id (the same ids the app saves in users/{uid}/private/wins), or null for an
 * id this doesn't know (it's then left out). `goalNames` maps goal ids to names.
 */
export function winWords(id: string, goalNames: Record<string, string>): WinWords | null {
  const streak = /^streak-(\d+)$/.exec(id);
  if (streak) {
    return {
      title: `${streak[1]}-day streak`,
      line: `You logged ${streak[1]} days in a row.`,
      weight: 1,
    };
  }
  if (id === 'checkin-1') {
    return { title: 'First check-in', line: 'You did your first monthly check-in.', weight: 1 };
  }
  const run = /^checkin-(\d+)$/.exec(id);
  if (run) {
    return {
      title: 'Steady planner',
      line: `${run[1]} monthly check-ins in a row.`,
      weight: 1,
    };
  }
  if (id === 'debt-first') {
    return { title: 'First debt paid off', line: 'One of your debts is paid off.', weight: 2 };
  }
  if (id === 'cards-paid') {
    return { title: 'Cards paid off', line: 'Every credit card is paid off.', weight: 2 };
  }
  if (id === 'debt-free') {
    return { title: 'Debt-free', line: 'No debt left. That’s huge.', weight: 3 };
  }
  const goal = /^goal-(.+)-(25|50|75|100)$/.exec(id);
  if (goal) {
    const name = (goalNames[goal[1]] ?? '').trim().slice(0, 60) || 'your goal';
    const percent = Number(goal[2]);
    if (percent === 100) {
      return { title: `${name} reached`, line: `You reached ${name}. You did it!`, weight: 3 };
    }
    if (percent === 50) {
      return {
        title: `Halfway to ${name}`,
        line: `You’re halfway to ${name}. Keep going!`,
        weight: 2,
      };
    }
    return {
      title: `${name}: ${percent}% there`,
      line: `You’re ${percent}% of the way to ${name}.`,
      weight: 1,
    };
  }
  const best = /^best-month-(\d{4}-\d{2})$/.exec(id);
  if (best && monthName(best[1])) {
    return {
      title: 'Best month',
      line: `${monthName(best[1])} was your best month yet.`,
      weight: 1,
    };
  }
  const under = /^under-plan-(\d{4}-\d{2})$/.exec(id);
  if (under && monthName(under[1])) {
    return {
      title: 'Under plan',
      line: `Every category stayed within plan in ${monthName(under[1])}.`,
      weight: 1,
    };
  }
  return null;
}

/** Badge ids in `after` that weren't in `before` (the app adds them as they're earned). */
export function newWinIds(before: unknown, after: unknown): string[] {
  const keys = (value: unknown) =>
    value && typeof value === 'object' ? Object.keys(value as Record<string, unknown>) : [];
  const had = new Set(keys(before));
  return keys(after).filter((id) => !had.has(id));
}

/** Kudos emails a person can get in a day (several wins at once share one email). */
export const MAX_WINS_EMAILS_PER_DAY = 3;

/** Kudos (info@): one email for the wins earned together. No amounts. */
export function winsEmail(
  name: string,
  wins: WinWords[],
  year: number,
  unsubscribeUrl: string,
): Email {
  const sorted = [...wins].sort((a, b) => b.weight - a.weight);
  const top = sorted[0];
  const subject =
    sorted.length === 1 || top.weight > 1
      ? `Kudos! ${top.title}`
      : `Kudos! ${sorted.length} new wins`;
  const list = sorted.map(
    (win) => `<strong>${escapeHtml(win.title)}</strong>: ${escapeHtml(win.line)}`,
  );
  return {
    subject,
    html: layout(
      {
        preview: top.line,
        title: name.trim() ? `Way to go, ${name.trim()}!` : 'Way to go!',
        paragraphs: [
          sorted.length === 1
            ? 'You just earned a new win in MonthFin:'
            : `You just earned ${sorted.length} new wins in MonthFin:`,
          list.join('<br>'),
          'Small steps add up. See all your wins in MonthFin: Profile, then Wins.',
        ],
        footer:
          'You get this when you earn a win. You can also turn it off in MonthFin: Profile, then Reminders, then “Wins email”.',
        unsubscribe: { label: 'Stop wins emails', url: unsubscribeUrl },
      },
      year,
    ),
    text: `${name.trim() ? `Way to go, ${name.trim()}!` : 'Way to go!'}\n\n${sorted.map((win) => `- ${win.title}: ${win.line}`).join('\n')}\n\nSee all your wins in MonthFin: Profile > Wins.\n\nStop wins emails: ${unsubscribeUrl}`,
  };
}

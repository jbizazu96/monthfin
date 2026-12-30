// MonthFin emails (sent through Resend): the design, the three messages, and the rules for when
// they go. Pure functions (no Firebase, no network), so they can be tested on their own.
// Privacy: emails never include amounts, balances or categories, like the phone's reminders.
// Words in English and French: words.ts.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import { fill, longDate, monthWord, shortDate, whose, words, type Lang } from './words';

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
/**
 * monthfin.app links open MonthFin (iPhone, version 1.1.0 and later; Android once its
 * assetlinks.json is published). Payday and check-in emails get an "Open MonthFin" button only
 * for people whose phone can follow them (`opensAppLinks`), since older apps send the link to the
 * website instead.
 */
export const APP_LINK = 'https://monthfin.app';
export const APP_LINKS_FROM = '1.1.0';

/** "1.2.10" >= "1.1.0", part by part (anything that isn't a version is false). */
export function versionAtLeast(version: string, min: string): boolean {
  const parse = (v: string) => (/^\d+(\.\d+)*$/.test(v) ? v.split('.').map(Number) : null);
  const a = parse(version);
  const b = parse(min);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return true;
}

/** Whether the phone MonthFin last ran on (`users/{uid}.device`) opens monthfin.app links. */
export function opensAppLinks(device: unknown): boolean {
  const d = (device ?? {}) as { app?: unknown; platform?: unknown };
  return d.platform === 'ios' && typeof d.app === 'string' && versionAtLeast(d.app, APP_LINKS_FROM);
}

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
export function layout(content: Layout, year: number, lang: Lang = 'en'): string {
  const w = words(lang).layout;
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
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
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
<div style="font-size:14px;font-weight:500;color:#FFFFFF;padding-top:2px;">${escapeHtml(w.tagline)}</div></td>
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
<p style="margin:0;font-size:13px;color:${C.inkMuted};text-align:center;">&copy; ${year} MonthFin. ${escapeHtml(w.noBank)}</p>
</td></tr>
</table></td></tr></table></body></html>`;
}

/** A paragraph: plain text (escaped for HTML here), or its own HTML and plain versions. */
type Paragraph = string | { html: string; text: string };

/** What one email says; `build` turns it into the HTML and plain-text versions. */
interface Message {
  subject: string;
  preview: string;
  title: string;
  paragraphs: Paragraph[];
  button?: { label: string; url: string };
  /** Shows the button's link under it too ("Button not working?"). */
  linkNote?: boolean;
  footer: string;
  unsubscribe?: { label: string; url: string };
}

function build(original: Message, year: number, lang: Lang): Email {
  // French spacing before ? ! : ; on every line (fill already did it for filled templates).
  const space = (text: string) => fill(text, {}, lang);
  const message: Message = {
    ...original,
    subject: space(original.subject),
    preview: space(original.preview),
    title: space(original.title),
    paragraphs: original.paragraphs.map((p) => (typeof p === 'string' ? space(p) : p)),
    footer: space(original.footer),
  };
  const link = message.button?.url;
  const note =
    message.linkNote && link
      ? `${escapeHtml(words(lang).layout.buttonNotWorking)}<br><a href="${escapeHtml(link)}" style="color:${C.evergreen};word-break:break-all;">${escapeHtml(link)}</a>`
      : undefined;
  const html = layout(
    {
      preview: message.preview,
      title: message.title,
      paragraphs: message.paragraphs.map((p) => (typeof p === 'string' ? escapeHtml(p) : p.html)),
      button: message.button,
      note,
      footer: escapeHtml(message.footer),
      unsubscribe: message.unsubscribe,
    },
    year,
    lang,
  );
  const text = [
    message.title,
    ...message.paragraphs.map((p) => (typeof p === 'string' ? p : p.text)),
    ...(link ? [link] : []),
    message.footer,
    ...(message.unsubscribe ? [`${message.unsubscribe.label}: ${message.unsubscribe.url}`] : []),
  ].join('\n\n');
  return { subject: message.subject, html, text };
}

/** "Hi Ana," / "Bonjour Ana,", or without a name. */
function hi(name: string, lang: Lang): string {
  const w = words(lang);
  return name.trim() ? fill(w.hi, { name: name.trim() }) : w.hiNoName;
}

/** A title with the person's first name, or the one without. */
const named = (name: string, withName: string, without: string, lang: Lang) =>
  name.trim() ? fill(withName, { name: name.trim() }, lang) : fill(without, {}, lang);

/** Sent at sign-up (verify@): the Firebase link that confirms the email address. */
export function verifyEmail(name: string, link: string, year: number, lang: Lang = 'en'): Email {
  const w = words(lang).verify;
  return build(
    {
      subject: w.subject,
      preview: w.preview,
      title: w.title,
      paragraphs: [fill(w.body, { hi: hi(name, lang) }, lang)],
      button: { label: w.button, url: link },
      linkNote: true,
      footer: fill(w.footer, {}, lang),
    },
    year,
    lang,
  );
}

/** "Forgot password?" (reset@): the Firebase link to pick a new password (works for an hour). */
export function resetEmail(
  name: string,
  email: string,
  link: string,
  year: number,
  lang: Lang = 'en',
): Email {
  const w = words(lang).reset;
  return build(
    {
      subject: w.subject,
      preview: w.preview,
      title: w.title,
      paragraphs: [fill(w.body, { hi: hi(name, lang), email }, lang)],
      button: { label: w.button, url: link },
      linkNote: true,
      footer: fill(w.footer, {}, lang),
    },
    year,
    lang,
  );
}

/** On payday (info@): a nudge to log what came in. No amounts, ever. */
export function paydayEmail(
  name: string,
  year: number,
  unsubscribeUrl: string,
  lang: Lang = 'en',
  openUrl?: string,
): Email {
  const w = words(lang).payday;
  return build(
    {
      subject: w.subject,
      preview: w.preview,
      title: named(name, w.title, w.titleNoName, lang),
      paragraphs: [w.body1, w.body2],
      button: openUrl ? { label: words(lang).layout.openApp, url: openUrl } : undefined,
      footer: fill(w.footer, {}, lang),
      unsubscribe: { label: w.stop, url: unsubscribeUrl },
    },
    year,
    lang,
  );
}

/**
 * Month-end check-in (info@), at 7 PM like the phone's reminder: 2 days before the month ends,
 * then (`late`) on the 1st, 3rd and 5th of the next month until it's done. No amounts.
 */
export function checkinEmail(
  name: string,
  monthLabel: string,
  nextMonthLabel: string,
  year: number,
  unsubscribeUrl: string,
  lang: Lang = 'en',
  late = false,
  openUrl?: string,
): Email {
  const w = words(lang).checkin;
  const params = {
    month: monthLabel,
    next: nextMonthLabel,
    // "du bilan de décembre", "du bilan d’octobre"
    ofMonth: lang === 'fr' ? whose(monthLabel, 'fr') : monthLabel,
    hi: hi(name, lang),
  };
  const body1 = fill(late ? w.body1Late : w.body1, params, lang);
  return build(
    {
      subject: fill(late ? w.subjectLate : w.subject, params, lang),
      preview: fill(late ? w.previewLate : w.preview, params, lang),
      title: late ? w.titleLate : w.title,
      paragraphs: [body1, w.body2],
      button: openUrl ? { label: words(lang).layout.openApp, url: openUrl } : undefined,
      footer: fill(w.footer, {}, lang),
      unsubscribe: { label: w.stop, url: unsubscribeUrl },
    },
    year,
    lang,
  );
}

/** Once, when onboarding is done (info@): what to do first. `joined`: they joined with a code. */
export function welcomeEmail(
  name: string,
  joined: boolean,
  year: number,
  lang: Lang = 'en',
  openUrl?: string,
): Email {
  const w = words(lang).welcome;
  const steps = [w.step1, w.step2, w.step3, ...(joined ? [] : [w.invite])].map((step) =>
    fill(step, {}, lang),
  );
  return build(
    {
      subject: w.subject,
      preview: w.preview,
      title: named(name, w.title, w.titleNoName, lang),
      paragraphs: [
        fill(joined ? w.joined : w.ready, {}, lang),
        {
          html: steps.map((step) => `• ${escapeHtml(step)}`).join('<br>'),
          text: steps.map((step) => `- ${step}`).join('\n'),
        },
        fill(w.reply, {}, lang),
      ],
      button: openUrl ? { label: words(lang).layout.openApp, url: openUrl } : undefined,
      footer: w.footer,
    },
    year,
    lang,
  );
}

/** Right after a new password is saved (reset@): so a stranger's change doesn't go unnoticed. */
export function passwordChangedEmail(
  name: string,
  email: string,
  year: number,
  lang: Lang = 'en',
): Email {
  const w = words(lang).passwordChanged;
  return build(
    {
      subject: w.subject,
      preview: w.preview,
      title: w.title,
      paragraphs: [fill(w.body1, { hi: hi(name, lang), email }, lang), fill(w.body2, {}, lang)],
      footer: w.footer,
    },
    year,
    lang,
  );
}

/** After Delete account (info@): proof it's done, and a warning if it wasn't them. */
export function accountDeletedEmail(name: string, year: number, lang: Lang = 'en'): Email {
  const w = words(lang).deleted;
  return build(
    {
      subject: w.subject,
      preview: w.preview,
      title: w.title,
      paragraphs: [fill(w.body1, { hi: hi(name, lang) }, lang), w.body2, fill(w.body3, {}, lang)],
      footer: w.footer,
    },
    year,
    lang,
  );
}

/** The longest answer the dashboard sends to a person's feedback. */
export const FEEDBACK_REPLY_MAX = 4000;

/** A typed reply, trimmed, or null when it is empty or too long. */
export function cleanReply(typed: unknown): string | null {
  if (typeof typed !== 'string') return null;
  const text = typed.replace(/\r\n?/g, '\n').trim();
  return text && text.length <= FEEDBACK_REPLY_MAX ? text : null;
}

/** Typed text as email paragraphs: a blank line starts a new one, a single line break stays. */
function typedParagraphs(text: string): Paragraph[] {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => ({ html: escapeHtml(block).replace(/\n/g, '<br>'), text: block }));
}

/**
 * The MonthFin team's answer to something a person sent from the app (Send feedback), from
 * info@ (replies come back there). Their own message is quoted under the answer.
 */
export function feedbackReplyEmail(
  input: { name: string; reply: string; original: string; sentOn: string | null },
  year: number,
  lang: Lang = 'en',
): Email {
  const w = words(lang).feedbackReply;
  const wrote = input.sentOn
    ? fill(w.youWrote, { date: shortDate(input.sentOn, lang) }, lang)
    : fill(w.youWroteNoDate, {}, lang);
  const original = input.original.trim();
  const quote: Paragraph = {
    html: `<span style="display:block;margin-top:8px;padding:4px 0 4px 14px;border-left:3px solid ${C.border};font-size:14px;color:${C.inkMuted};"><strong>${escapeHtml(wrote)}</strong><br>${escapeHtml(original).replace(/\n/g, '<br>')}</span>`,
    text: `${wrote}\n${original
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n')}`,
  };
  return build(
    {
      subject: w.subject,
      preview: w.preview,
      title: w.title,
      paragraphs: [
        hi(input.name, lang),
        ...typedParagraphs(input.reply),
        w.signoff,
        ...(original ? [quote] : []),
      ],
      footer: w.footer,
    },
    year,
    lang,
  );
}

/** To the owner when someone joins with their invite code (info@). */
export function memberJoinedEmail(
  ownerName: string,
  memberName: string,
  householdName: string,
  year: number,
  lang: Lang = 'en',
  openUrl?: string,
): Email {
  const w = words(lang);
  const params = {
    member: memberName.trim() || w.someone,
    household: householdName,
    hi: hi(ownerName, lang),
  };
  return build(
    {
      subject: fill(w.memberJoined.subject, params, lang),
      preview: fill(w.memberJoined.preview, params, lang),
      title: fill(w.memberJoined.title, params, lang),
      paragraphs: [fill(w.memberJoined.body1, params, lang), fill(w.memberJoined.body2, {}, lang)],
      button: openUrl ? { label: w.memberJoined.open, url: openUrl } : undefined,
      footer: w.memberJoined.footer,
    },
    year,
    lang,
  );
}

export { shortDate };

/**
 * To the partner, the day after the owner's MonthFin Pro Couple plan ended: nothing changes
 * until `lastDay`, then they continue on their own budget (with a plan of their own). Calm, no blame, no amounts.
 */
export function coupleEndedPartnerEmail(
  partnerName: string,
  ownerName: string,
  lastDay: string,
  year: number,
  lang: Lang = 'en',
): Email {
  const w = words(lang);
  const owner = ownerName.trim() || w.yourPartner;
  const params = {
    owner,
    whose: ownerName.trim() ? whose(owner, lang) : w.yourPartnerWhose,
    until: shortDate(lastDay, lang),
    hi: hi(partnerName, lang),
  };
  return build(
    {
      subject: fill(w.coupleEndedPartner.subject, params, lang),
      preview: fill(w.coupleEndedPartner.preview, params, lang),
      title: w.coupleEndedPartner.title,
      paragraphs: [
        fill(w.coupleEndedPartner.body1, params, lang),
        fill(w.coupleEndedPartner.body2, params, lang),
      ],
      footer: w.coupleEndedPartner.footer,
    },
    year,
    lang,
  );
}

/** A plan's full name in emails (the same in French). */
export function giftPlanName(plan: 'basic' | 'single' | 'couple'): string {
  return plan === 'basic'
    ? 'MonthFin Essential'
    : plan === 'couple'
      ? 'MonthFin Pro Couple'
      : 'MonthFin Pro Single';
}

/** The team gave a plan from the dashboard (Support → Give a plan): what it is and until when. */
export function planGivenEmail(
  name: string,
  plan: 'basic' | 'single' | 'couple',
  until: string,
  year: number,
  lang: Lang = 'en',
): Email {
  const w = words(lang).planGiven;
  const params = { plan: giftPlanName(plan), until: longDate(until, lang), hi: hi(name, lang) };
  return build(
    {
      subject: fill(w.subject, params, lang),
      preview: fill(w.preview, params, lang),
      title: w.title,
      paragraphs: [
        fill(w.body1, params, lang),
        fill(w.body2, params, lang),
        ...(plan === 'couple' ? [fill(w.couple, params, lang)] : []),
        fill(w.body3, params, lang),
      ],
      footer: w.footer,
    },
    year,
    lang,
  );
}

/** The plan the team gave has ended (its last day passed, or it was ended from the dashboard). */
export function giftEndedEmail(
  name: string,
  plan: 'basic' | 'single' | 'couple',
  year: number,
  lang: Lang = 'en',
): Email {
  const w = words(lang).giftEnded;
  const params = { plan: giftPlanName(plan), hi: hi(name, lang) };
  return build(
    {
      subject: fill(w.subject, params, lang),
      preview: fill(w.preview, params, lang),
      title: w.title,
      paragraphs: [fill(w.body1, params, lang), fill(w.body2, params, lang)],
      footer: w.footer,
    },
    year,
    lang,
  );
}

/** To the owner, the same day: their partner stays until `lastDay` unless they renew. */
export function coupleEndedOwnerEmail(
  ownerName: string,
  partnerName: string,
  lastDay: string,
  year: number,
  lang: Lang = 'en',
): Email {
  const w = words(lang);
  const params = {
    partner: partnerName.trim() || w.yourPartner,
    until: shortDate(lastDay, lang),
    hi: hi(ownerName, lang),
  };
  return build(
    {
      subject: w.coupleEndedOwner.subject,
      preview: fill(w.coupleEndedOwner.preview, params, lang),
      title: w.coupleEndedOwner.title,
      paragraphs: [
        fill(w.coupleEndedOwner.body1, params, lang),
        fill(w.coupleEndedOwner.body2, {}, lang),
      ],
      footer: w.coupleEndedOwner.footer,
    },
    year,
    lang,
  );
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

/**
 * The check-in email goes out 2 days before a month ends (like the phone), then on these days
 * of the next month while the check-in waits (Josue's choice: fewer emails than phone
 * reminders), from this local hour.
 */
export const CHECKIN_EMAIL_DAYS_BEFORE_END = 2;
export const CHECKIN_EMAIL_LATE_DAYS = [1, 3, 5];
export const CHECKIN_EMAIL_HOUR = 19;

/**
 * For a local date 'YYYY-MM-DD': the month to check in ('YYYY-MM'), its name, the next month's
 * name and whether that month has ended (`late`), on a check-in email day; otherwise null.
 */
export function checkinMonth(
  today: string,
  lang: Lang = 'en',
): { month: string; label: string; nextLabel: string; late: boolean } | null {
  const [y, m, d] = today.split('-').map(Number);
  if (!y || !m || !d) return null;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d === lastDay - CHECKIN_EMAIL_DAYS_BEFORE_END) {
    return {
      month: `${y}-${pad(m)}`,
      label: monthWord(m, lang),
      nextLabel: monthWord((m % 12) + 1, lang),
      late: false,
    };
  }
  if (!CHECKIN_EMAIL_LATE_DAYS.includes(d)) return null;
  const before = m === 1 ? 12 : m - 1;
  return {
    month: `${m === 1 ? y - 1 : y}-${pad(before)}`,
    label: monthWord(before, lang),
    nextLabel: monthWord(m, lang),
    late: true,
  };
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

/** "December 2026" / "décembre 2026". */
const monthName = (key: string, lang: Lang): string => {
  const [y, m] = key.split('-').map(Number);
  return y && m >= 1 && m <= 12 ? `${monthWord(m, lang)} ${y}` : '';
};

/** A sentence starts with a capital, even when it starts with a French month. */
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Words for a badge id (the same ids the app saves in users/{uid}/private/wins), or null for an
 * id this doesn't know (it's then left out). `goalNames` maps goal ids to names.
 */
export function winWords(
  id: string,
  goalNames: Record<string, string>,
  lang: Lang = 'en',
): WinWords | null {
  const w = words(lang).wins;
  const win = (title: string, line: string, weight: number, params = {}) => ({
    title: fill(title, params, lang),
    line: capital(fill(line, params, lang)),
    weight,
  });
  const streak = /^streak-(\d+)$/.exec(id);
  if (streak) return win(w.streak, w.streakLine, 1, { count: streak[1] });
  if (id === 'checkin-1') return win(w.firstCheckin, w.firstCheckinLine, 1);
  const run = /^checkin-(\d+)$/.exec(id);
  if (run) return win(w.steady, w.steadyLine, 1, { count: run[1] });
  if (id === 'debt-first') return win(w.debtFirst, w.debtFirstLine, 2);
  if (id === 'cards-paid') return win(w.cards, w.cardsLine, 2);
  if (id === 'debt-free') return win(w.debtFree, w.debtFreeLine, 3);
  const goal = /^goal-(.+)-(25|50|75|100)$/.exec(id);
  if (goal) {
    const params = {
      goal: (goalNames[goal[1]] ?? '').trim().slice(0, 60) || w.yourGoal,
      percent: Number(goal[2]),
    };
    if (params.percent === 100) return win(w.reached, w.reachedLine, 3, params);
    if (params.percent === 50) return win(w.halfway, w.halfwayLine, 2, params);
    return win(w.percent, w.percentLine, 1, params);
  }
  const best = /^best-month-(\d{4}-\d{2})$/.exec(id);
  if (best && monthName(best[1], lang)) {
    return win(w.best, w.bestLine, 1, { month: monthName(best[1], lang) });
  }
  const under = /^under-plan-(\d{4}-\d{2})$/.exec(id);
  if (under && monthName(under[1], lang)) {
    return win(w.under, w.underLine, 1, { month: monthName(under[1], lang) });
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
  lang: Lang = 'en',
): Email {
  const w = words(lang).wins;
  const sorted = [...wins].sort((a, b) => b.weight - a.weight);
  const top = sorted[0];
  const count = sorted.length;
  const sep = lang === 'fr' ? '\u00a0: ' : ': ';
  const subject =
    count === 1 || top.weight > 1
      ? fill(w.subjectOne, { title: top.title }, lang)
      : fill(w.subjectMany, { count }, lang);
  return build(
    {
      subject,
      preview: top.line,
      title: named(name, w.title, w.titleNoName, lang),
      paragraphs: [
        fill(count === 1 ? w.earnedOne : w.earnedMany, { count }, lang),
        {
          html: sorted
            .map((win) => `<strong>${escapeHtml(win.title)}</strong>${sep}${escapeHtml(win.line)}`)
            .join('<br>'),
          text: sorted.map((win) => `- ${win.title}${sep}${win.line}`).join('\n'),
        },
        w.seeAll,
      ],
      footer: w.footer,
      unsubscribe: { label: w.stop, url: unsubscribeUrl },
    },
    year,
    lang,
  );
}

// ---------- Admin emails (only to the MonthFin team; English) ----------
// Counts only, like the dashboard: never anyone's name, email or money.

/** The admin dashboard, linked from the team's emails. */
export const ADMIN_URL = 'https://admin.monthfin.com';

const ADMIN_FOOTER = "You get this as a MonthFin admin. Turn it off on the dashboard's Team page.";

const count = (value: number) => value.toLocaleString('en-US');
const counted = (value: number, one: string, many: string) =>
  `${count(value)} ${value === 1 ? one : many}`;

/** Lines of "Label: value", bold labels in the HTML. */
function labelled(rows: [string, string][]): Paragraph {
  return {
    html: rows
      .map(([label, value]) => `<strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}`)
      .join('<br>'),
    text: rows.map(([label, value]) => `- ${label}: ${value}`).join('\n'),
  };
}

function bullets(items: string[]): Paragraph {
  return {
    html: items.map(escapeHtml).join('<br>'),
    text: items.map((item) => `- ${item}`).join('\n'),
  };
}

export interface DigestNumbers {
  /** "Tuesday, December 22" */
  dayLabel: string;
  newPeople: number;
  people: number;
  onboarded: number;
  /** Logged something in the last 7 days. */
  active: number;
  coachQuestions: number;
  /** Dollars. */
  coachCost: number;
  coachFailures: number;
  emailsSent: number;
  emailsFailed: number;
  unsubscribed: number;
  /** Unexpected server errors that day, all functions. */
  serverErrors: number;
  /** Emails that bounced or were marked as spam that day. */
  bounced: number;
  complained: number;
  /** Messages sent from the app's Send feedback, still marked new. */
  newFeedback: number;
  /** Late or failed scheduled jobs, and alerts sent that day. */
  problems: string[];
}

/** Each morning: yesterday in numbers, and anything that needs a look. */
export function adminDigestEmail(d: DigestNumbers, year: number): Email {
  return build(
    {
      subject: `MonthFin yesterday: ${counted(d.newPeople, 'sign-up', 'sign-ups')}, ${counted(d.coachQuestions, 'Coach question', 'Coach questions')}`,
      preview: d.problems.length
        ? `${counted(d.problems.length, 'thing needs', 'things need')} a look.`
        : 'Everything ran on time.',
      title: 'MonthFin yesterday',
      paragraphs: [
        `Here's ${d.dayLabel} (UTC).`,
        labelled([
          ['New people', `${count(d.newPeople)} (${count(d.people)} in all)`],
          ['Finished onboarding', count(d.onboarded)],
          ['Logged in the last 7 days', count(d.active)],
          [
            'Coach',
            `${counted(d.coachQuestions, 'question', 'questions')}, about $${d.coachCost.toFixed(2)}, ${count(d.coachFailures)} not answered`,
          ],
          [
            'Emails',
            `${count(d.emailsSent)} sent, ${count(d.emailsFailed)} failed, ${count(d.unsubscribed)} unsubscribed, ${count(d.bounced)} bounced, ${count(d.complained)} marked as spam`,
          ],
          ['Server errors', count(d.serverErrors)],
          ['Feedback waiting', count(d.newFeedback)],
        ]),
        ...(d.problems.length
          ? ['Needs a look:', bullets(d.problems)]
          : ['Every scheduled job ran on time.']),
      ],
      button: { label: 'Open the dashboard', url: ADMIN_URL },
      footer: ADMIN_FOOTER,
    },
    year,
    'en',
  );
}

/** Right away, when something's wrong (Coach's cost, failures, a late job). */
export function adminAlertEmail(alerts: string[], year: number): Email {
  return build(
    {
      subject:
        alerts.length === 1 ? `MonthFin alert: ${alerts[0]}` : `MonthFin: ${alerts.length} alerts`,
      preview: alerts[0] ?? '',
      title: alerts.length === 1 ? 'Something needs a look' : 'A few things need a look',
      paragraphs: [bullets(alerts), "You'll get each alert at most once a day."],
      button: { label: 'Open the dashboard', url: ADMIN_URL },
      footer: ADMIN_FOOTER,
    },
    year,
    'en',
  );
}

/**
 * "New feedback" to the admins, right away: only its kind and how many are waiting, never the
 * text (it is read on the dashboard's Inbox).
 */
export function adminFeedbackEmail(kind: string, waiting: number, year: number): Email {
  const label =
    kind === 'problem' ? 'Something’s wrong' : kind === 'idea' ? 'An idea' : 'Something else';
  return build(
    {
      subject: `New feedback: ${label}`,
      preview: `${waiting} message${waiting === 1 ? '' : 's'} waiting in the Inbox`,
      title: 'Someone sent feedback',
      paragraphs: [
        `A new message from the app: “${label}”. ${
          waiting === 1 ? 'It is the only one waiting.' : `${waiting} messages are waiting.`
        }`,
        'Read it and reply in the dashboard’s Inbox.',
      ],
      button: { label: 'Open the Inbox', url: `${ADMIN_URL}/inbox` },
      footer: ADMIN_FOOTER,
    },
    year,
    'en',
  );
}

// ---------- Bounces and spam reports (Resend webhooks) ----------

/**
 * Reminder emails a person can live without: not sent to an address that bounced or marked us
 * as spam (keeps MonthFin's sender reputation). Account emails (confirm, reset, password
 * changed, account deleted) are always tried.
 */
export const BLOCKABLE_KINDS = ['payday', 'checkin', 'wins', 'welcome', 'member-joined'];

/** The `emailBlocks` document id of an address: a hash, so the id isn't the address itself. */
export function emailBlockKey(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

/**
 * Resend signs each webhook like Svix: an HMAC-SHA256 of "id.timestamp.body" with the secret
 * (after "whsec_", base64), sent as "v1,<base64>" (several, space separated, when the secret
 * changes). Refused when more than 5 minutes old, so an old message can't be sent again.
 */
export function webhookSignatureValid(input: {
  secret: string;
  id: string;
  timestamp: string;
  body: string;
  signatures: string;
  nowMs: number;
}): boolean {
  const seconds = Number(input.timestamp);
  if (!input.id || !Number.isFinite(seconds)) return false;
  if (Math.abs(input.nowMs / 1000 - seconds) > 5 * 60) return false;
  const key = Buffer.from(input.secret.replace(/^whsec_/, ''), 'base64');
  const expected = createHmac('sha256', key)
    .update(`${input.id}.${input.timestamp}.${input.body}`)
    .digest();
  return input.signatures.split(' ').some((part) => {
    const [version, value] = part.split(',');
    if (version !== 'v1' || !value) return false;
    const given = Buffer.from(value, 'base64');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** What a Resend webhook means for MonthFin: which addresses to stop, and why; or nothing. */
export function webhookBlock(
  payload: unknown,
): { reason: 'bounced' | 'complained'; emails: string[] } | null {
  const p = payload as {
    type?: unknown;
    data?: { to?: unknown; bounce?: { type?: unknown } };
  };
  const emails = (Array.isArray(p?.data?.to) ? p.data.to : [])
    .filter((e): e is string => typeof e === 'string' && e.includes('@'))
    .map((e) => e.trim().toLowerCase());
  if (emails.length === 0) return null;
  if (p.type === 'email.complained') return { reason: 'complained', emails };
  // Only a permanent bounce (the address doesn't exist); a full mailbox may work tomorrow.
  if (p.type === 'email.bounced' && p.data?.bounce?.type !== 'Transient') {
    return { reason: 'bounced', emails };
  }
  return null;
}

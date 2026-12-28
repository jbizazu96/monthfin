import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { Icon, type IconName } from '../components/icons';
import { AllPeople } from './AllPeople';
import {
  Avatar,
  Badge,
  ConfirmDialog,
  PageHeader,
  Paged,
  Panel,
  timeAgo,
  useToast,
  type Ask,
  useProblem,
} from '../components/parts';
import { call, errorText } from '../firebase';
import type { Action, FoundUser, Role } from '../types';

type Found = Extract<FoundUser, { found: true }>;

const RESULTS: Record<string, { text: string; tone: 'done' | 'info' }> = {
  sent: { text: 'Email sent.', tone: 'done' },
  'already confirmed': { text: 'Their email is already confirmed.', tone: 'info' },
  'no-account': { text: 'No account with that email.', tone: 'info' },
  'no-password': {
    text: 'They log in with Apple or Google, so there’s no password to reset.',
    tone: 'info',
  },
  limit: { text: 'They already got 3 of these this hour. Try again later.', tone: 'info' },
  failed: { text: 'The email couldn’t be sent. Try again.', tone: 'info' },
  cleared: { text: 'Invite-code lock cleared. They can type a code again.', tone: 'done' },
  deleted: { text: 'The account and its data are deleted.', tone: 'done' },
  paused: { text: 'Account paused. They’re logged out within the hour.', tone: 'done' },
  'turned back on': { text: 'Account turned back on. They can log in again.', tone: 'done' },
  'email block cleared': {
    text: 'Email block cleared. Reminder emails go to them again.',
    tone: 'done',
  },
  'free questions back': { text: 'Their Essential Coach questions are back.', tone: 'done' },
  'logged out everywhere': {
    text: 'Logged out everywhere. Each phone asks them to log in within the hour.',
    tone: 'done',
  },
  'took back given Pro': { text: 'The plan you gave them has ended.', tone: 'done' },
};

/** Results that carry details ("gave Pro Single until 2027-03-25", "gave Essential until …"). */
function resultText(result: string): { text: string; tone: 'done' | 'info' } {
  if (result.startsWith('gave ')) {
    const [, plan, day] = /gave (.+) until (\S+)/.exec(result) ?? [];
    return { text: `${planTitle(plan)} given until ${plainDate(day)}.`, tone: 'done' };
  }
  return RESULTS[result] ?? { text: result, tone: 'info' };
}

/** What Support calls each email. */
const EMAIL_NAMES: Record<string, string> = {
  verify: 'Confirm your email',
  reset: 'Reset your password',
  'password-changed': 'Password changed',
  payday: 'Happy payday',
  checkin: 'Month-end check-in',
  wins: 'Kudos (wins)',
  welcome: 'Welcome',
  'member-joined': 'Someone joined their budget',
  'couple-ended': 'Couple plan ended',
  'couple-ended-partner': 'Couple plan ended (partner)',
  'couple-ended-owner': 'Couple plan ended (owner)',
  'plan-given': 'A plan was given',
  'gift-ended': 'Given plan ended',
  'feedback-reply': 'Reply to their feedback',
};

const EMAIL_RESULTS: Record<string, { label: string; tone: 'mint' | 'red' | 'amber' | 'ink' }> = {
  sent: { label: 'Sent', tone: 'mint' },
  failed: { label: 'Failed', tone: 'red' },
  blocked: { label: 'Held back: block', tone: 'amber' },
  paused: { label: 'Held back: paused', tone: 'ink' },
};

const dateTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Never';

/** "Dec 21, 2026" from "2026-12-21", "December 2026" from "2026-12". */
const plainDate = (value: string) =>
  new Date(`${value.length === 7 ? `${value}-01` : value}T12:00:00Z`).toLocaleDateString(
    'en-US',
    value.length === 7
      ? { month: 'long', year: 'numeric', timeZone: 'UTC' }
      : { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' },
  );

/** Look up one person by email: account status and safe actions. Never their money. */
export function SupportPage({ role }: { role: Role }) {
  // The email searched stays in the address (?email=), so Refresh or Back keeps the person.
  const [params, setParams] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [user, setUser] = useState<FoundUser>();
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const problem = useProblem();
  const [ask, setAsk] = useState<
    (Ask & { action: Action; extra?: Record<string, unknown> }) | null
  >(null);
  const toast = useToast();

  async function find(value = email) {
    setBusy(true);
    setError('');
    try {
      setUser(await call<FoundUser>('adminFindUser', { email: value }));
    } catch (err) {
      setError(errorText(err));
      setUser(undefined);
    }
    setBusy(false);
  }

  // Opened with ?email=: look that person up once.
  useEffect(() => {
    const searched = params.get('email');
    if (searched) void find(searched);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) {
      setMissing(true);
      setError('Type the person’s email.');
      return;
    }
    setParams({ email: email.trim() }, { replace: true });
    void find(email.trim());
  }

  async function run(action: Action, extra: Record<string, unknown> = {}) {
    if (!user?.found) return;
    setAsk(null);
    setBusy(true);
    try {
      const { result } = await call<{ result: string }>('adminAction', {
        uid: user.uid,
        action,
        confirmEmail: action === 'deleteAccount' ? user.email : undefined,
        ...extra,
      });
      const shown = resultText(result);
      toast.show(shown.text, shown.tone);
      if (result === 'deleted') {
        setUser(undefined);
        setEmail('');
        setParams({}, { replace: true });
        setBusy(false);
      } else {
        await find(user.email);
      }
    } catch (err) {
      // In the dashboard's own popup (Josue's request), not a toast that slides away.
      problem.show(errorText(err));
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        icon="support"
        title="Support"
        subtitle="Find a person by email, or pick them from All people. Their budget always stays private."
      />

      <form className="card search" onSubmit={submit} noValidate role="search">
        <label className="field grow">
          <span>Their email</span>
          <span className={`input-wrap big${missing ? ' invalid' : ''}`}>
            <Icon name="search" size={20} />
            <input
              type="email"
              value={email}
              autoFocus
              onChange={(e) => {
                setEmail(e.target.value);
                if (missing) {
                  setMissing(false);
                  setError('');
                }
              }}
              placeholder="name@example.com"
              aria-invalid={missing}
            />
          </span>
        </label>
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? <span className="spinner small" aria-hidden="true" /> : null}
          {busy ? 'Looking' : 'Find'}
        </button>
        {error ? (
          <p className="form-error full" role="alert">
            <Icon name="alert" size={16} /> {error}
          </p>
        ) : null}
      </form>

      {user === undefined ? <Tips /> : null}
      {user && !user.found ? (
        <div className="card empty-state">
          <span className="empty-icon">
            <Icon name="search" size={28} />
          </span>
          <h2>No account uses that email</h2>
          <p>Check the spelling, or ask which email they signed up with.</p>
        </div>
      ) : null}
      {user?.found ? (
        <Person user={user} role={role} busy={busy} onAsk={(next) => setAsk(next)} />
      ) : null}

      <AllPeople
        onOpen={(picked) => {
          setEmail(picked);
          setMissing(false);
          setParams({ email: picked }, { replace: false });
          void find(picked);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <ConfirmDialog
        ask={ask}
        onCancel={() => setAsk(null)}
        onConfirm={() => ask && void run(ask.action, ask.extra)}
      />
      {problem.view}
      {toast.view}
    </>
  );
}

/** What Support can do, shown before a search. */
function Tips() {
  const tips: { icon: IconName; title: string; text: string }[] = [
    {
      icon: 'mail',
      title: 'Resend the confirm email',
      text: 'For someone stuck on “Check your email”.',
    },
    { icon: 'key', title: 'Send a password reset', text: 'For email-and-password accounts.' },
    {
      icon: 'unlock',
      title: 'Clear the invite-code lock',
      text: 'After 3 wrong codes, joining pauses an hour.',
    },
    { icon: 'trash', title: 'Delete an account', text: 'Owner only, and only when they ask.' },
  ];
  return (
    <div className="grid tips">
      {tips.map((tip) => (
        <div key={tip.title} className="card tip">
          <span className="tip-icon">
            <Icon name={tip.icon} size={20} />
          </span>
          <strong>{tip.title}</strong>
          <span>{tip.text}</span>
        </div>
      ))}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

/** One person's account: who they are, four fact cards, and what Support can do. */
function Person({
  user,
  role,
  busy,
  onAsk,
}: {
  user: Found;
  role: Role;
  busy: boolean;
  onAsk: (ask: Ask & { action: Action; extra?: Record<string, unknown> }) => void;
}) {
  const hasPassword = user.logins.includes('Email and password');
  const household = user.household;
  const actions: {
    action: Action;
    icon: IconName;
    title: string;
    text: string;
    button?: string;
    tone?: Ask['tone'];
    ask: Omit<Ask, 'icon' | 'tone'>;
  }[] = [];
  if (!user.emailConfirmed && hasPassword) {
    actions.push({
      action: 'sendVerify',
      icon: 'mail',
      title: 'Resend confirm email',
      text: 'A new “Confirm your email” link. Up to 3 an hour.',
      ask: {
        title: 'Resend the confirm email?',
        message: `A new “Confirm your email” link goes to ${user.email}.`,
        confirmLabel: 'Send email',
      },
    });
  }
  if (hasPassword) {
    actions.push({
      action: 'sendReset',
      icon: 'key',
      title: 'Send password reset',
      text: 'A “Reset your password” link. Up to 3 an hour.',
      ask: {
        title: 'Send a password reset?',
        message: `A “Reset your password” link goes to ${user.email}.`,
        confirmLabel: 'Send email',
      },
    });
  }
  if (user.joinLocked) {
    actions.push({
      action: 'clearJoinLock',
      icon: 'unlock',
      title: 'Clear invite-code lock',
      text: 'They typed 3 wrong codes. Let them try again now.',
      ask: {
        title: 'Clear the invite-code lock?',
        message: 'They can type an invite code again right away.',
        confirmLabel: 'Clear lock',
      },
    });
  }

  if (user.emailBlock) {
    actions.push({
      action: 'clearEmailBlock',
      icon: 'mail',
      title: 'Clear the email block',
      text:
        user.emailBlock.reason === 'complained'
          ? 'They marked a MonthFin email as spam, so reminder emails stopped. Clear it only if they ask.'
          : 'Emails to this address bounced, so reminder emails stopped. Clear it once their address works.',
      button: 'Clear',
      ask: {
        title: 'Clear the email block?',
        message: 'Payday, check-in, wins and welcome emails go to them again.',
        confirmLabel: 'Clear block',
      },
    });
  }
  if (!user.isAdmin && user.coach.agreed && user.coach.freeUsed > 0) {
    actions.push({
      action: 'resetCoachFree',
      icon: 'coach',
      title: 'Give Coach questions back',
      text: `They used ${user.coach.freeUsed}. Give them all back now, for example after Coach failed on them.`,
      button: 'Give back',
      ask: {
        title: 'Give their Coach questions back?',
        message: 'Their Essential Coach questions start again at the full number.',
        confirmLabel: 'Give back',
      },
    });
  }
  if (!user.isAdmin && !user.disabled) {
    actions.push({
      action: 'signOutEverywhere',
      icon: 'logOut',
      title: 'Log out everywhere',
      text: 'For “someone else uses my login”: every phone asks them to log in again within the hour. Nothing else changes.',
      button: 'Log out',
      ask: {
        title: 'Log them out everywhere?',
        message: `${user.email} has to log in again on every phone, within the hour. Suggest a password reset too if their password may be known.`,
        confirmLabel: 'Log out everywhere',
      },
    });
  }
  if (role === 'owner' && !user.isAdmin && user.plan?.given) {
    actions.push({
      action: 'takeBackPro',
      icon: 'card',
      title: `End the ${planName(user.plan.plan)} you gave`,
      text: `Given until ${plainDate(user.plan.expiresOn)}. They have no plan after this (read only).`,
      button: 'End it',
      tone: 'danger',
      ask: {
        title: `End their ${planName(user.plan.plan)} now?`,
        message:
          'They have no plan after this, so MonthFin is read only for them. Their budget stays as it is. They get a “Your gift has ended” email.',
        confirmLabel: 'End it',
      },
    });
  }
  if (role === 'owner' && !user.isAdmin) {
    actions.push(
      user.disabled
        ? {
            action: 'enable',
            icon: 'unlock',
            title: 'Turn the account back on',
            text: 'They can log in again with their usual login.',
            button: 'Turn on',
            ask: {
              title: 'Turn this account back on?',
              message: `${user.email} can log in to MonthFin again.`,
              confirmLabel: 'Turn on',
            },
          }
        : {
            action: 'disable',
            icon: 'lock',
            title: 'Pause the account',
            text: 'For abuse or a takeover: they can’t log in, and are logged out within the hour. Nothing is deleted.',
            button: 'Pause',
            tone: 'danger',
            ask: {
              title: 'Pause this account?',
              message: `${user.email} can’t log in until you turn it back on. Their budget stays as it is.`,
              confirmLabel: 'Pause account',
            },
          },
    );
  }

  return (
    <div className="person">
      <section className="card person-head">
        <Avatar email={user.email} size={56} />
        <div className="person-id">
          <h2>{user.email}</h2>
          <p>
            Joined {dateTime(user.createdAt)} · Last login {dateTime(user.lastLogin)}
          </p>
          <div className="badges">
            {user.emailConfirmed ? (
              <Badge tone="mint" icon="check">
                Email confirmed
              </Badge>
            ) : (
              <Badge tone="amber" icon="inbox">
                Email not confirmed
              </Badge>
            )}
            {user.onboarded ? (
              <Badge tone="mint" icon="userCheck">
                Onboarded
              </Badge>
            ) : (
              <Badge tone="harvest">Onboarding not finished</Badge>
            )}
            {user.plan && !ended(user.plan.expiresOn) ? (
              <Badge tone="green">
                {user.plan.trial ? 'Free trial' : planName(user.plan.plan)}
              </Badge>
            ) : (
              <Badge tone="ink">No plan</Badge>
            )}
            {user.joinLocked ? (
              <Badge tone="amber" icon="lock">
                Invite codes locked
              </Badge>
            ) : null}
            {user.emailBlock ? (
              <Badge tone="red" icon="mail">
                {user.emailBlock.reason === 'complained' ? 'Marked us as spam' : 'Emails bounce'}
              </Badge>
            ) : null}
            {user.disabled ? (
              <Badge tone="red" icon="xCircle">
                Paused
              </Badge>
            ) : null}
            {user.isAdmin ? (
              <Badge tone="green" icon="shield">
                Admin
              </Badge>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid facts-grid">
        <Panel icon="key" title="Account">
          <dl className="facts">
            <Fact label="Logs in with">{user.logins.join(', ') || 'Unknown'}</Fact>
            <Fact label="Email">{user.emailConfirmed ? 'Confirmed' : 'Not confirmed yet'}</Fact>
            <Fact label="Language">{user.language}</Fact>
            <Fact label="App">{user.device ? `Version ${user.device.app}` : 'Not known yet'}</Fact>
            <Fact label="Phone">{user.device?.phone ?? 'Not known yet'}</Fact>
            <Fact label="Feedback sent">
              {user.feedback ? (
                <Link to="/inbox">{`${user.feedback} message${user.feedback === 1 ? '' : 's'}`}</Link>
              ) : (
                'None'
              )}
            </Fact>
          </dl>
        </Panel>
        <Panel icon="home" title="Household">
          <dl className="facts">
            {household ? (
              <>
                <Fact label="Type">{household.type}</Fact>
                <Fact label="People">{household.people}</Fact>
                <Fact label="They are">{household.isOwner ? 'The owner' : 'A member'}</Fact>
              </>
            ) : (
              <Fact label="Household">
                {user.removedFromHousehold ? 'None (removed from one)' : 'None yet'}
              </Fact>
            )}
          </dl>
        </Panel>
        <Panel icon="card" title="Plan">
          <dl className="facts">
            {user.plan ? (
              <>
                <Fact label="Plan">
                  {planName(user.plan.plan)}
                  {user.plan.given ? ' (given by the team)' : ''}
                  {user.plan.trial ? ' (free trial)' : ''}
                  {user.plan.sandbox ? ' (store test purchase)' : ''}
                </Fact>
                {user.plan.given ? null : (
                  <Fact label="Billing">
                    {user.plan.billing === 'yearly' ? 'Yearly' : 'Monthly'}
                  </Fact>
                )}
                <Fact label={user.plan.willRenew ? 'Renews' : 'Ends'}>
                  {plainDate(user.plan.expiresOn)}
                </Fact>
              </>
            ) : (
              <Fact label="Plan">No plan</Fact>
            )}
          </dl>
        </Panel>
        <Panel icon="coach" title="Coach">
          <dl className="facts">
            <Fact label="Using Coach">{user.coach.agreed ? 'Yes' : 'No'}</Fact>
            <Fact label="Essential questions">
              {user.coach.freeMonth
                ? `${user.coach.freeUsed} in ${plainDate(user.coach.freeMonth)}`
                : 'None yet'}
            </Fact>
            <Fact label="Last day asked">
              {user.coach.today
                ? `${user.coach.todayCount} on ${plainDate(user.coach.today)}`
                : 'Never'}
            </Fact>
          </dl>
        </Panel>
      </div>

      <Panel icon="support" title="Actions" aside="Each one is written to the Team log">
        {actions.length === 0 ? (
          <p className="empty">Nothing to fix here: their account looks fine.</p>
        ) : (
          <ul className="action-list">
            {actions.map((a) => (
              <li key={a.action}>
                <span className="action-icon">
                  <Icon name={a.icon} size={20} />
                </span>
                <span className="action-text">
                  <strong>{a.title}</strong>
                  <span>{a.text}</span>
                </span>
                <button
                  type="button"
                  className="btn secondary small"
                  disabled={busy}
                  onClick={() =>
                    onAsk({ ...a.ask, action: a.action, icon: a.icon, tone: a.tone ?? 'question' })
                  }
                >
                  {a.button ?? a.title.split(' ')[0]}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {role === 'owner' && !user.isAdmin ? (
        // A plan can't be given over one they pay for in the store (or its free trial); a
        // store test purchase (TestFlight) is no money, so it can.
        user.plan && !user.plan.given && !user.plan.sandbox && !ended(user.plan.expiresOn) ? (
          <Panel icon="card" title="Give a plan">
            <p className="muted small">
              They have {planName(user.plan.plan)}
              {user.plan.trial ? ' (free trial)' : ''} from the store until{' '}
              {plainDate(user.plan.expiresOn)}, so there's nothing to give. Once it ends, you can
              give them a plan here.
            </p>
          </Panel>
        ) : (
          <GivePro given={!!user.plan?.given} busy={busy} onAsk={onAsk} />
        )
      ) : null}

      <Panel icon="mail" title="Emails to them" aside="Newest first">
        {user.emails.length === 0 ? (
          <p className="empty">No emails noted yet (kept from December 26, 2026).</p>
        ) : (
          <Paged
            id="emails"
            title={`Emails to ${user.email}`}
            items={user.emails}
            render={(rows) => (
              <ul className="email-list">
                {rows.map((e, i) => {
                  const result = EMAIL_RESULTS[e.result] ?? EMAIL_RESULTS.sent;
                  return (
                    <li key={`${e.at}-${i}`}>
                      <span className="email-name">{EMAIL_NAMES[e.kind] ?? e.kind}</span>
                      <Badge tone={result.tone}>{result.label}</Badge>
                      <time dateTime={e.at} title={new Date(e.at).toLocaleString('en-US')}>
                        {timeAgo(e.at)}
                      </time>
                    </li>
                  );
                })}
              </ul>
            )}
          />
        )}
      </Panel>

      {role === 'owner' && !user.isAdmin ? (
        <section className="card danger-zone">
          <span className="action-icon danger">
            <Icon name="trash" size={20} />
          </span>
          <span className="action-text">
            <strong>Delete this account</strong>
            <span>
              Only when they ask. A budget only they use is deleted; a shared one keeps its entries.
              This can’t be undone.
            </span>
          </span>
          <button
            type="button"
            className="btn danger"
            disabled={busy}
            onClick={() =>
              onAsk({
                action: 'deleteAccount',
                tone: 'danger',
                icon: 'trash',
                title: 'Delete this account?',
                message:
                  'Their login, profile, Coach chats and a budget only they use are deleted for good.',
                confirmLabel: 'Delete account',
                typeToConfirm: user.email,
              })
            }
          >
            Delete
          </button>
        </section>
      ) : null}

      <p className="footnote">
        <Icon name="lock" size={16} /> Their budget, entries, notes and Coach chats are private. The
        dashboard never shows them.
      </p>
    </div>
  );
}

/** Whether a plan's last day has passed. */
/** "MonthFin", "MonthFin Pro Single", "MonthFin Pro Couple". */
function planName(plan: string): string {
  if (plan === 'basic') return 'MonthFin Essential';
  return `MonthFin Pro ${plan === 'couple' ? 'Couple' : 'Single'}`;
}

/** The server's log words ("Pro Couple", "Essential") as a plan name. */
function planTitle(words: string | undefined): string {
  if (!words) return 'A plan';
  return `MonthFin ${words}`;
}

function ended(expiresOn: string): boolean {
  return expiresOn < new Date().toISOString().slice(0, 10);
}

/**
 * "Give a plan" (owner only): Essential, Single or Couple for 1, 3, 6 or 12 months, for testers,
 * friends or early users. No store and no money; it never renews, and a real purchase replaces
 * it. Not offered to someone who pays.
 */
function GivePro({
  given,
  busy,
  onAsk,
}: {
  given: boolean;
  busy: boolean;
  onAsk: (ask: Ask & { action: Action; extra?: Record<string, unknown> }) => void;
}) {
  const [plan, setPlan] = useState<'basic' | 'single' | 'couple'>('single');
  const [months, setMonths] = useState(3);
  const name = planName(plan);
  return (
    <Panel icon="card" title={given ? 'Give a plan again' : 'Give a plan'}>
      <p className="muted small">
        For testers, friends or early users: no store and no money. It never renews; a real purchase
        replaces it. {given ? 'This replaces the plan you gave before.' : ''}
      </p>
      <div className="give-pro">
        <label className="field">
          <span>Plan</span>
          <select
            className="select"
            value={plan}
            onChange={(e) => setPlan(e.target.value as 'basic' | 'single' | 'couple')}
          >
            <option value="basic">MonthFin Essential</option>
            <option value="single">MonthFin Pro Single</option>
            <option value="couple">MonthFin Pro Couple (their partner gets it too)</option>
          </select>
        </label>
        <label className="field">
          <span>For</span>
          <select
            className="select"
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
          >
            {[1, 3, 6, 12].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'month' : 'months'}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn secondary"
          disabled={busy}
          onClick={() =>
            onAsk({
              action: 'givePro',
              extra: { plan, months },
              icon: 'card',
              tone: 'question',
              title: `Give ${name}?`,
              message: `They get ${name} for ${months} ${
                months === 1 ? 'month' : 'months'
              }, right away. Nothing is charged. They get an email about it (if their email is confirmed), and another when it ends.`,
              confirmLabel: `Give ${name}`,
            })
          }
        >
          Give
        </button>
      </div>
    </Panel>
  );
}

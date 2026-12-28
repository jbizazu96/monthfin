import { useState, type FormEvent } from 'react';

import { Icon, type IconName } from '../components/icons';
import {
  Avatar,
  Badge,
  ConfirmDialog,
  Loaded,
  PageHeader,
  Panel,
  timeAgo,
  useCall,
  useProblem,
  useToast,
  type Ask,
  Paged,
} from '../components/parts';
import { call, errorText } from '../firebase';
import type { Me, Role, Team } from '../types';

const ACTIONS: Record<string, { text: string; icon: IconName }> = {
  sendVerify: { text: 'resent the confirm email to', icon: 'mail' },
  sendReset: { text: 'sent a password reset to', icon: 'key' },
  clearJoinLock: { text: 'cleared the invite-code lock of', icon: 'unlock' },
  disable: { text: 'paused the account of', icon: 'lock' },
  enable: { text: 'turned back on the account of', icon: 'unlock' },
  deleteAccount: { text: 'deleted the account of', icon: 'trash' },
  resetTwoStep: { text: 'reset the two-step login of', icon: 'shield' },
  costLimit: { text: 'changed Coach’s daily cost alert', icon: 'dollar' },
  clearEmailBlock: { text: 'cleared the email block of', icon: 'mail' },
  feedback: { text: 'updated the feedback of', icon: 'inbox' },
  feedbackReply: { text: 'replied by email to', icon: 'mail' },
  appConfig: { text: 'changed the app settings', icon: 'phone' },
  coachSettings: { text: 'changed Coach’s settings', icon: 'coach' },
  features: { text: 'changed the parts of the app', icon: 'gauge' },
  emails: { text: 'changed which emails are paused', icon: 'mail' },
  access: { text: 'changed dashboard access for', icon: 'users' },
  resetCoachFree: { text: 'gave free Coach questions back to', icon: 'coach' },
  signOutEverywhere: { text: 'logged out everywhere', icon: 'logOut' },
  givePro: { text: 'gave MonthFin Pro to', icon: 'card' },
  takeBackPro: { text: 'ended the MonthFin Pro given to', icon: 'card' },
};

const DANGER = new Set(['deleteAccount', 'disable', 'resetTwoStep', 'takeBackPro']);

/**
 * Who has access and whether each set up two-step login (the owner adds, changes and removes
 * people here), the email settings, the last dashboard logins and the last 50 admin actions.
 */
export function TeamPage({ me }: { me: Me }) {
  const { data, error, loading, updatedAt, reload } = useCall<Team>('adminTeam');
  const [ask, setAsk] = useState<(Ask & { go: () => Promise<void> }) | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const problem = useProblem();
  const owner = me.role === 'owner';

  async function resetTwoStep(uid: string) {
    setAsk(null);
    setBusy(true);
    try {
      await call('adminAction', { uid, action: 'resetTwoStep' });
      toast.show('Two-step login reset. They set up their app again at their next login.');
      reload();
    } catch (err) {
      problem.show(errorText(err));
    }
    setBusy(false);
  }

  /** Adds someone, changes their role, or removes their access (adminSetAdmin). */
  async function setAccess(email: string, role: Role | 'remove'): Promise<boolean> {
    setAsk(null);
    setBusy(true);
    let ok = false;
    try {
      const { result } = await call<{ result: string }>('adminSetAdmin', { email, role });
      toast.show(
        result.includes('password email sent')
          ? `Added. ${email} got an email to pick a password, then sets up two-step at their first login.`
          : role === 'remove'
            ? `${email} no longer has access. They’re logged out within the hour.`
            : `Saved: ${email} is ${role === 'owner' ? 'an owner' : 'support'}.`,
      );
      reload();
      ok = true;
    } catch (err) {
      problem.show(errorText(err));
    }
    setBusy(false);
    return ok;
  }

  return (
    <>
      <PageHeader
        icon="users"
        title="Team"
        subtitle="Who can open this dashboard, and everything they did."
        onReload={reload}
        loading={loading}
        updatedAt={updatedAt}
      />
      <Loaded data={data} error={error} reload={reload} stats={2}>
        {(t) => (
          <div className="grid team-grid">
            <div className="stack">
              <Panel icon="shield" title="People with access" aside={`${t.team.length}`}>
                <Paged
                  id="team"
                  title="People with access"
                  items={t.team}
                  render={(rows) => (
                    <ul className="members">
                      {rows.map((m) => (
                        <li key={m.uid}>
                          <Avatar email={m.email} />
                          <span className="member-text">
                            <strong>
                              {m.email}
                              {m.email === me.email ? <em> (you)</em> : null}
                            </strong>
                            <span>
                              {m.role === 'owner'
                                ? 'Everything, including pausing and deleting accounts'
                                : m.role === 'support'
                                  ? 'Emails and locks; no pausing or deleting'
                                  : 'Can’t log in: the role is missing'}
                            </span>
                            <span className="member-meta">
                              {m.twoStep ? (
                                <Badge tone="mint" icon="shield">
                                  Two-step on
                                </Badge>
                              ) : (
                                <Badge tone="amber" icon="alert">
                                  Two-step not set up
                                </Badge>
                              )}
                              <span>
                                {m.lastLogin
                                  ? `Last login ${timeAgo(m.lastLogin)}`
                                  : 'Never logged in'}
                              </span>
                              {owner && m.twoStep && m.email !== me.email ? (
                                <button
                                  type="button"
                                  className="link-btn"
                                  disabled={busy}
                                  onClick={() =>
                                    setAsk({
                                      go: () => resetTwoStep(m.uid),
                                      tone: 'danger',
                                      icon: 'shield',
                                      title: 'Reset their two-step login?',
                                      message: `For a lost phone: ${m.email} is logged out and sets up an authenticator app again at their next login.`,
                                      confirmLabel: 'Reset two-step',
                                    })
                                  }
                                >
                                  Reset two-step login
                                </button>
                              ) : null}
                              {owner && m.email !== me.email && m.role !== 'none' ? (
                                <>
                                  <button
                                    type="button"
                                    className="link-btn"
                                    disabled={busy}
                                    onClick={() => {
                                      const next = m.role === 'owner' ? 'support' : 'owner';
                                      setAsk({
                                        go: async () => void (await setAccess(m.email, next)),
                                        tone: 'question',
                                        icon: 'users',
                                        title:
                                          next === 'owner'
                                            ? 'Make them an owner?'
                                            : 'Make them support?',
                                        message:
                                          next === 'owner'
                                            ? `${m.email} can do everything, including pausing and deleting accounts and changing who has access.`
                                            : `${m.email} can send emails and clear locks, but not pause or delete accounts.`,
                                        confirmLabel:
                                          next === 'owner' ? 'Make owner' : 'Make support',
                                      });
                                    }}
                                  >
                                    {m.role === 'owner' ? 'Make support' : 'Make owner'}
                                  </button>
                                  <button
                                    type="button"
                                    className="link-btn danger"
                                    disabled={busy}
                                    onClick={() =>
                                      setAsk({
                                        go: async () => void (await setAccess(m.email, 'remove')),
                                        tone: 'danger',
                                        icon: 'users',
                                        title: 'Remove their access?',
                                        message: `${m.email} can’t open the dashboard anymore and is logged out within the hour. Their MonthFin login stays.`,
                                        confirmLabel: 'Remove access',
                                      })
                                    }
                                  >
                                    Remove access
                                  </button>
                                </>
                              ) : null}
                            </span>
                          </span>
                          <Badge
                            tone={
                              m.role === 'owner' ? 'green' : m.role === 'support' ? 'mint' : 'red'
                            }
                          >
                            {m.role === 'owner'
                              ? 'Owner'
                              : m.role === 'support'
                                ? 'Support'
                                : 'No role'}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                />
                {owner ? (
                  <AddPerson
                    busy={busy}
                    onAdd={(email, role) =>
                      setAsk({
                        go: async () => void (await setAccess(email, role)),
                        tone: 'question',
                        icon: 'userPlus',
                        title: `Give ${email} access?`,
                        message:
                          role === 'owner'
                            ? 'As an owner they can do everything, including pausing and deleting accounts. Without a MonthFin login yet, they get an email to pick a password.'
                            : 'As support they can send emails and clear locks. Without a MonthFin login yet, they get an email to pick a password.',
                        confirmLabel: 'Give access',
                      })
                    }
                  />
                ) : (
                  <p className="muted small">Only the owner can change who has access.</p>
                )}
              </Panel>

              <EmailSettings
                key={`${t.settings.digest}-${t.settings.coachCostLimit}`}
                settings={t.settings}
                owner={owner}
                onSaved={(text) => {
                  toast.show(text);
                  reload();
                }}
                onError={(text) => toast.show(text, 'info')}
              />

              <Panel icon="key" title="Recent logins" aside="Last 30">
                {t.logins.length === 0 ? (
                  <p className="empty">Logins with two-step show up here.</p>
                ) : (
                  <Paged
                    id="logins"
                    title="Recent logins"
                    items={t.logins}
                    render={(rows) => (
                      <ul className="logins">
                        {rows.map((login, i) => (
                          <li key={`${login.at}-${i}`}>
                            <Avatar email={login.email} size={28} />
                            <span className="login-who">
                              <strong>{login.email}</strong>
                              <span>{login.browser}</span>
                            </span>
                            <time
                              dateTime={login.at ?? undefined}
                              title={login.at ? new Date(login.at).toLocaleString('en-US') : ''}
                            >
                              {timeAgo(login.at)}
                            </time>
                          </li>
                        ))}
                      </ul>
                    )}
                  />
                )}
              </Panel>
            </div>

            <Panel icon="history" title="Recent actions" aside="Last 50">
              {t.log.length === 0 ? (
                <div className="empty-state inline">
                  <span className="empty-icon">
                    <Icon name="history" size={24} />
                  </span>
                  <p>Nothing yet. Actions from the Support page show up here.</p>
                </div>
              ) : (
                <Paged
                  id="actions"
                  title="Recent actions"
                  items={t.log}
                  render={(rows) => (
                    <ol className="timeline">
                      {rows.map((entry, i) => {
                        const action = ACTIONS[entry.action] ?? {
                          text: entry.action,
                          icon: 'activity' as const,
                        };
                        return (
                          <li key={`${entry.at}-${i}`}>
                            <span
                              className={`timeline-dot${DANGER.has(entry.action) ? ' danger' : ''}`}
                            >
                              <Icon name={action.icon} size={16} />
                            </span>
                            <span className="timeline-text">
                              <span>
                                <strong>{entry.byEmail}</strong> {action.text}
                                {entry.email ? (
                                  <>
                                    {' '}
                                    <strong>{entry.email}</strong>
                                  </>
                                ) : null}
                              </span>
                              <span className="timeline-meta">
                                <time
                                  dateTime={entry.at ?? undefined}
                                  title={entry.at ? new Date(entry.at).toLocaleString('en-US') : ''}
                                >
                                  {timeAgo(entry.at)}
                                </time>
                                <span className="dot-sep" aria-hidden="true">
                                  ·
                                </span>
                                {entry.result}
                              </span>
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                />
              )}
            </Panel>
          </div>
        )}
      </Loaded>
      <ConfirmDialog
        ask={ask}
        onConfirm={() => ask && void ask.go()}
        onCancel={() => setAsk(null)}
      />
      {toast.view}
      {problem.view}
    </>
  );
}

/** The daily summary and alerts for me, and (owner) Coach's daily cost alert. */
function EmailSettings({
  settings,
  owner,
  onSaved,
  onError,
}: {
  settings: Team['settings'];
  owner: boolean;
  onSaved: (text: string) => void;
  onError: (text: string) => void;
}) {
  const [limit, setLimit] = useState(String(settings.coachCostLimit));
  const [missing, setMissing] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(data: Record<string, unknown>, text: string) {
    setBusy(true);
    try {
      await call('adminSaveSettings', data);
      onSaved(text);
    } catch (err) {
      onError(errorText(err));
    }
    setBusy(false);
  }

  function saveLimit(event: FormEvent) {
    event.preventDefault();
    const dollars = Number(limit.replace(/[$,\s]/g, ''));
    if (!limit.trim() || !Number.isFinite(dollars) || dollars < 0 || dollars > 1000) {
      setMissing('Type an amount from $0 to $1,000 (0 turns it off).');
      return;
    }
    void save(
      { coachCostLimit: dollars },
      dollars === 0
        ? 'Coach’s cost alert is off.'
        : `Coach’s cost alert is set to $${dollars} a day.`,
    );
  }

  return (
    <Panel icon="mail" title="Emails to you">
      <button
        type="button"
        role="switch"
        aria-checked={settings.digest}
        className="setting-row"
        disabled={busy}
        onClick={() =>
          void save(
            { digest: !settings.digest },
            settings.digest
              ? 'You won’t get the daily summary or alerts.'
              : 'You’ll get the daily summary and alerts.',
          )
        }
      >
        <span className="setting-text">
          <strong>Daily summary and alerts</strong>
          <span>
            “MonthFin yesterday” each morning at 8 (Chicago time), and an email right away when
            something needs a look.
          </span>
        </span>
        <span className="switch" aria-hidden="true" />
      </button>
      {owner ? (
        <form className="setting-form" onSubmit={saveLimit} noValidate>
          <label className="field">
            <span>Alert when Coach costs more than this in a day</span>
            <span className={`input-wrap${missing ? ' invalid' : ''}`}>
              <Icon name="dollar" size={18} />
              <input
                inputMode="decimal"
                value={limit}
                onChange={(e) => {
                  setLimit(e.target.value);
                  setMissing('');
                }}
                aria-invalid={!!missing}
              />
            </span>
          </label>
          <button type="submit" className="btn secondary small" disabled={busy}>
            Save
          </button>
          {missing ? (
            <p className="form-error" role="alert">
              <Icon name="alert" size={16} /> {missing}
            </p>
          ) : null}
        </form>
      ) : null}
    </Panel>
  );
}

/** The owner's form to give someone access: their email and a role. */
function AddPerson({ busy, onAdd }: { busy: boolean; onAdd: (email: string, role: Role) => void }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('support');
  const [missing, setMissing] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = email.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
      setMissing(true);
      return;
    }
    onAdd(value, role);
    setEmail('');
  }

  return (
    <form className="add-person" onSubmit={submit} noValidate>
      <h3>
        <Icon name="userPlus" size={18} /> Give someone access
      </h3>
      <label className="field grow">
        <span>Their email</span>
        <span className={`input-wrap${missing ? ' invalid' : ''}`}>
          <Icon name="mail" size={18} />
          <input
            type="email"
            value={email}
            placeholder="name@example.com"
            onChange={(e) => {
              setEmail(e.target.value);
              setMissing(false);
            }}
            aria-invalid={missing}
          />
        </span>
        {missing ? (
          <span className="field-error" role="alert">
            Type their whole email.
          </span>
        ) : null}
      </label>
      <label className="field">
        <span>Role</span>
        <select className="select" value={role} onChange={(e) => setRole(e.target.value as Role)}>
          <option value="support">Support: emails and locks</option>
          <option value="owner">Owner: everything</option>
        </select>
      </label>
      <button type="submit" className="btn secondary" disabled={busy}>
        Give access
      </button>
      <p className="muted small full">
        Without a MonthFin login yet, they get an email to pick a password. At their first login
        they confirm their email and set up an authenticator app.
      </p>
    </form>
  );
}

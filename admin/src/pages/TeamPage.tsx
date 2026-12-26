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
  useToast,
  type Ask,
  Paged,
} from '../components/parts';
import { call, errorText } from '../firebase';
import type { Me, Team } from '../types';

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
};

const DANGER = new Set(['deleteAccount', 'disable', 'resetTwoStep']);

/**
 * Who has access (changed only in Firebase) and whether each set up two-step login, the email
 * settings, the last dashboard logins and the last 50 admin actions.
 */
export function TeamPage({ me }: { me: Me }) {
  const { data, error, loading, updatedAt, reload } = useCall<Team>('adminTeam');
  const [ask, setAsk] = useState<(Ask & { uid: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const owner = me.role === 'owner';

  async function resetTwoStep(uid: string) {
    setAsk(null);
    setBusy(true);
    try {
      await call('adminAction', { uid, action: 'resetTwoStep' });
      toast.show('Two-step login reset. They set up their app again at their next login.');
      reload();
    } catch (err) {
      toast.show(errorText(err), 'info');
    }
    setBusy(false);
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
                                      uid: m.uid,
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
                <details className="howto">
                  <summary>
                    <Icon name="userPlus" size={18} /> How to add someone
                  </summary>
                  <ol>
                    <li>
                      Firebase console → <strong>Authentication</strong> → Add user, with their
                      email and a strong password. Copy their User UID.
                    </li>
                    <li>
                      <strong>Firestore</strong> → <code>admins</code> → Add document: its ID is
                      that UID, with a field <code>role</code> = <code>support</code> (or{' '}
                      <code>owner</code>).
                    </li>
                    <li>
                      At their first login they confirm their email and set up an authenticator app.
                    </li>
                    <li>To take access away, delete that document.</li>
                  </ol>
                </details>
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
        onConfirm={() => ask && void resetTwoStep(ask.uid)}
        onCancel={() => setAsk(null)}
      />
      {toast.view}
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

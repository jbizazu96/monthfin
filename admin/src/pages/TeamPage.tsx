import { Icon, type IconName } from '../components/icons';
import { Avatar, Badge, Loaded, PageHeader, Panel, timeAgo, useCall } from '../components/parts';
import type { Me, Team } from '../types';

const ACTIONS: Record<string, { text: string; icon: IconName }> = {
  sendVerify: { text: 'resent the confirm email to', icon: 'mail' },
  sendReset: { text: 'sent a password reset to', icon: 'key' },
  clearJoinLock: { text: 'cleared the invite-code lock of', icon: 'unlock' },
  deleteAccount: { text: 'deleted the account of', icon: 'trash' },
};

/** Who has access (changed only in Firebase) and the last 50 admin actions. */
export function TeamPage({ me }: { me: Me }) {
  const { data, error, loading, updatedAt, reload } = useCall<Team>('adminTeam');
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
            <Panel icon="shield" title="People with access" aside={`${t.team.length}`}>
              <ul className="members">
                {t.team.map((m) => (
                  <li key={m.uid}>
                    <Avatar email={m.email} />
                    <span className="member-text">
                      <strong>
                        {m.email}
                        {m.email === me.email ? <em> (you)</em> : null}
                      </strong>
                      <span>
                        {m.role === 'owner'
                          ? 'Everything, including deleting accounts'
                          : m.role === 'support'
                            ? 'Everything except deleting accounts'
                            : 'Can’t log in: the role is missing'}
                      </span>
                    </span>
                    <Badge
                      tone={m.role === 'owner' ? 'green' : m.role === 'support' ? 'mint' : 'red'}
                    >
                      {m.role === 'owner' ? 'Owner' : m.role === 'support' ? 'Support' : 'No role'}
                    </Badge>
                  </li>
                ))}
              </ul>
              <details className="howto">
                <summary>
                  <Icon name="userPlus" size={18} /> How to add someone
                </summary>
                <ol>
                  <li>
                    Firebase console → <strong>Authentication</strong> → Add user, with their email
                    and a strong password. Copy their User UID.
                  </li>
                  <li>
                    <strong>Firestore</strong> → <code>admins</code> → Add document: its ID is that
                    UID, with a field <code>role</code> = <code>support</code> (or{' '}
                    <code>owner</code>).
                  </li>
                  <li>To take access away, delete that document.</li>
                </ol>
              </details>
            </Panel>

            <Panel icon="history" title="Recent actions" aside="Last 50">
              {t.log.length === 0 ? (
                <div className="empty-state inline">
                  <span className="empty-icon">
                    <Icon name="history" size={24} />
                  </span>
                  <p>Nothing yet. Actions from the Support page show up here.</p>
                </div>
              ) : (
                <ol className="timeline">
                  {t.log.map((entry, i) => {
                    const action = ACTIONS[entry.action] ?? {
                      text: entry.action,
                      icon: 'activity' as const,
                    };
                    return (
                      <li key={`${entry.at}-${i}`}>
                        <span
                          className={`timeline-dot${entry.action === 'deleteAccount' ? ' danger' : ''}`}
                        >
                          <Icon name={action.icon} size={16} />
                        </span>
                        <span className="timeline-text">
                          <span>
                            <strong>{entry.byEmail}</strong> {action.text}{' '}
                            <strong>{entry.email}</strong>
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
            </Panel>
          </div>
        )}
      </Loaded>
    </>
  );
}

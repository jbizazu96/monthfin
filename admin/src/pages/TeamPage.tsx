import { Loaded, PageTitle, useCall } from '../components/parts';
import type { Team } from '../types';

const ACTIONS: Record<string, string> = {
  sendVerify: 'Resent confirm email',
  sendReset: 'Sent password reset',
  clearJoinLock: 'Cleared invite-code lock',
  deleteAccount: 'Deleted account',
};

/** Who has access (changed only in Firebase) and the last 50 admin actions. */
export function TeamPage() {
  const { data, error, reload } = useCall<Team>('adminTeam');
  return (
    <>
      <PageTitle title="Team" onReload={reload} />
      <Loaded data={data} error={error} reload={reload}>
        {(t) => (
          <>
            <div className="card">
              <h2>People with access</h2>
              <table>
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Role</th>
                  </tr>
                </thead>
                <tbody>
                  {t.team.map((m) => (
                    <tr key={m.uid}>
                      <td>{m.email}</td>
                      <td>{m.role === 'owner' ? 'Owner' : m.role === 'support' ? 'Support' : 'No valid role'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted small-text">
                To add someone: Firebase console → Authentication → Add user (email and a strong password),
                then Firestore → admins → a document named with their User UID, with a field role =
                “support” (or “owner”). To remove someone, delete that document.
              </p>
            </div>
            <div className="card">
              <h2>Recent actions</h2>
              {t.log.length === 0 ? (
                <p className="muted">Nothing yet.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Who</th>
                      <th>What</th>
                      <th>Account</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.log.map((entry, i) => (
                      <tr key={`${entry.at}-${i}`}>
                        <td>{entry.at ? new Date(entry.at).toLocaleString('en-US') : ''}</td>
                        <td>{entry.byEmail}</td>
                        <td>{ACTIONS[entry.action] ?? entry.action}</td>
                        <td>{entry.email}</td>
                        <td>{entry.result}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}

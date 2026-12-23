import { useState, type FormEvent } from 'react';

import { call, errorText } from '../firebase';
import type { Action, FoundUser, Role } from '../types';

const RESULTS: Record<string, string> = {
  sent: 'Email sent.',
  'already confirmed': 'Their email is already confirmed.',
  'no-account': 'No account with that email.',
  'no-password': 'They log in with Apple or Google, so there’s no password to reset.',
  limit: 'They already got 3 of these this hour. Try again later.',
  failed: 'The email couldn’t be sent. Try again.',
  cleared: 'The invite-code lock is cleared. They can type a code again.',
  deleted: 'The account and its data are deleted.',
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

/** Look up one person by email: account status and safe actions. Never their money. */
export function SupportPage({ role }: { role: Role }) {
  const [email, setEmail] = useState('');
  const [user, setUser] = useState<FoundUser>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  async function search(event?: FormEvent) {
    event?.preventDefault();
    if (!email.trim()) {
      setError('Type the person’s email.');
      return;
    }
    setBusy(true);
    setError('');
    setDone('');
    try {
      setUser(await call<FoundUser>('adminFindUser', { email }));
    } catch (err) {
      setError(errorText(err));
      setUser(undefined);
    }
    setBusy(false);
  }

  async function act(action: Action, question: string) {
    if (!user?.found) return;
    let confirmEmail: string | undefined;
    if (action === 'deleteAccount') {
      const typed = window.prompt(
        `${question}\n\nThis can't be undone. Type their email to confirm:\n${user.email}`,
      );
      if (typed === null) return;
      confirmEmail = typed;
    } else if (!window.confirm(question)) {
      return;
    }
    setBusy(true);
    setDone('');
    setError('');
    try {
      const { result } = await call<{ result: string }>('adminAction', {
        uid: user.uid,
        action,
        confirmEmail,
      });
      setDone(RESULTS[result] ?? result);
      if (result === 'deleted') setUser(undefined);
      else await search();
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  }

  return (
    <>
      <h1>Support</h1>
      <form className="card search" onSubmit={search} noValidate>
        <label>
          Find a person by email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            aria-invalid={!!error && !email.trim()}
          />
        </label>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Looking…' : 'Find'}
        </button>
      </form>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {done ? (
        <p className="done" role="status">
          {done}
        </p>
      ) : null}

      {user && !user.found ? <p className="muted">No MonthFin account uses that email.</p> : null}
      {user?.found ? (
        <div className="grid lists">
          <div className="card">
            <h2>{user.email}</h2>
            <dl className="facts">
              <dt>Email</dt>
              <dd>{user.emailConfirmed ? 'Confirmed' : 'Not confirmed yet'}</dd>
              <dt>Logs in with</dt>
              <dd>{user.logins.join(', ') || 'Unknown'}</dd>
              <dt>Joined</dt>
              <dd>{dateTime(user.createdAt)}</dd>
              <dt>Last login</dt>
              <dd>{dateTime(user.lastLogin)}</dd>
              <dt>Onboarding</dt>
              <dd>{user.onboarded ? 'Finished' : 'Not finished'}</dd>
              <dt>Language</dt>
              <dd>{user.language}</dd>
              <dt>Household</dt>
              <dd>
                {user.household
                  ? `${user.household.type} · ${user.household.people} ${
                      user.household.people === 1 ? 'person' : 'people'
                    } · ${user.household.isOwner ? 'owner' : 'member'}`
                  : user.removedFromHousehold
                    ? 'None (removed from one)'
                    : 'None yet'}
              </dd>
              <dt>Plan</dt>
              <dd>
                {user.plan
                  ? `MonthFin Pro ${user.plan.plan === 'couple' ? 'Couple' : 'Single'}, ${user.plan.billing}, ${
                      user.plan.willRenew ? 'renews' : 'ends'
                    } ${user.plan.expiresOn}`
                  : 'Free'}
              </dd>
              <dt>Coach</dt>
              <dd>
                {user.coach.agreed ? 'Agreed in Meet Coach' : 'Not using it'}
                {user.coach.freeMonth ? ` · ${user.coach.freeUsed} free in ${user.coach.freeMonth}` : ''}
                {user.coach.today ? ` · ${user.coach.todayCount} on ${user.coach.today}` : ''}
              </dd>
              <dt>Invite code</dt>
              <dd>{user.joinLocked ? 'Locked after 3 wrong codes' : 'Not locked'}</dd>
              {user.disabled ? (
                <>
                  <dt>Account</dt>
                  <dd>Disabled in Firebase</dd>
                </>
              ) : null}
              {user.isAdmin ? (
                <>
                  <dt>Admin</dt>
                  <dd>Yes</dd>
                </>
              ) : null}
            </dl>
            <p className="muted small-text">
              Their budget, entries, notes and chats are private: the dashboard never shows them.
            </p>
          </div>
          <div className="card actions">
            <h2>Actions</h2>
            {!user.emailConfirmed && user.logins.includes('Email and password') ? (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => act('sendVerify', `Send a new “Confirm your email” to ${user.email}?`)}
              >
                Resend confirm email
              </button>
            ) : null}
            {user.logins.includes('Email and password') ? (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => act('sendReset', `Send a password reset email to ${user.email}?`)}
              >
                Send password reset
              </button>
            ) : null}
            {user.joinLocked ? (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => act('clearJoinLock', 'Clear the invite-code lock so they can try again?')}
              >
                Clear invite-code lock
              </button>
            ) : null}
            {role === 'owner' && !user.isAdmin ? (
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() =>
                  act(
                    'deleteAccount',
                    `Delete ${user.email}'s account? Do this only when they asked for it. Shared budgets keep their entries; a budget only they use is deleted.`,
                  )
                }
              >
                Delete account
              </button>
            ) : null}
            <p className="muted small-text">Every action is written to the Team page’s log.</p>
          </div>
        </div>
      ) : null}
    </>
  );
}

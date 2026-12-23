import {
  multiFactor,
  signOut,
  TotpMultiFactorGenerator,
  type TotpSecret,
  type User,
} from 'firebase/auth';
import { useEffect, useState, type FormEvent } from 'react';

import { Icon } from '../components/icons';
import { ThemeButton } from '../components/parts';
import { auth, call, errorText } from '../firebase';
import type { Me } from '../types';

/** "ABCD EFGH IJKL ..." so the key is easier to type into a phone. */
function groups(key: string): string {
  return key.replace(/(.{4})/g, '$1 ').trim();
}

/**
 * Two-step login (Josue's rule: every admin, with an authenticator app, never SMS). Shown after
 * logging in until it's set up: confirm the email if needed, add MonthFin Admin to an
 * authenticator app with the setup key, type its 6-digit code. From then on, Log in asks for a
 * code after the password. Also shown when a login somehow skipped the code: log in again.
 */
export function TwoStepPage({ user, me, onDone }: { user: User; me: Me; onDone: () => void }) {
  return (
    <div className="login setup">
      <ThemeButton className="login-theme" />
      <main className="login-main wide">
        <div className="login-card setup-card">
          <img className="login-logo" src="/logo.png" alt="" width={48} height={48} />
          {me.enrolled ? (
            <LogInAgain />
          ) : !me.emailConfirmed ? (
            <ConfirmEmail user={user} email={me.email} onDone={onDone} />
          ) : (
            <SetUpApp user={user} email={me.email} onDone={onDone} />
          )}
          <button type="button" className="btn ghost block" onClick={() => signOut(auth)}>
            <Icon name="logOut" size={18} /> Log out
          </button>
        </div>
      </main>
    </div>
  );
}

function LogInAgain() {
  return (
    <>
      <h1>Log in with your code</h1>
      <p className="muted">
        This login didn’t ask for your authenticator app’s code. Log out, then log in again: after
        your password, type the 6 numbers your app shows.
      </p>
    </>
  );
}

function ConfirmEmail({ user, email, onDone }: { user: User; email: string; onDone: () => void }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send() {
    setBusy(true);
    setError('');
    try {
      await call('sendVerifyEmail', { lang: 'en' });
      setSent(true);
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  }

  async function check() {
    setBusy(true);
    setError('');
    await user.reload();
    if (!user.emailVerified) {
      setError('Not confirmed yet. Open the link in the email, then try again.');
      setBusy(false);
      return;
    }
    await user.getIdToken(true);
    onDone();
  }

  return (
    <>
      <h1>Set up two-step login</h1>
      <p className="muted">
        Every MonthFin admin logs in with a password and a code from an authenticator app. First,
        confirm your email: <strong>{email}</strong>.
      </p>
      <ol className="setup-steps">
        <li>
          <span className="step-number">1</span>
          <span>
            {sent
              ? 'Sent. Open the email from MonthFin and tap Confirm my email.'
              : 'Send yourself the confirm email.'}
          </span>
        </li>
        <li>
          <span className="step-number">2</span>
          <span>Come back here and tap “I’ve confirmed it”.</span>
        </li>
      </ol>
      {error ? (
        <p className="form-error" role="alert">
          <Icon name="alert" size={16} /> {error}
        </p>
      ) : null}
      <button type="button" className="btn secondary block" onClick={send} disabled={busy}>
        <Icon name="mail" size={18} /> {sent ? 'Send it again' : 'Send the confirm email'}
      </button>
      <button type="button" className="btn primary block" onClick={check} disabled={busy}>
        {busy ? <span className="spinner small" aria-hidden="true" /> : null}
        I’ve confirmed it
      </button>
    </>
  );
}

function SetUpApp({ user, email, onDone }: { user: User; email: string; onDone: () => void }) {
  const [secret, setSecret] = useState<TotpSecret>();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    multiFactor(user)
      .getSession()
      .then((session) => TotpMultiFactorGenerator.generateSecret(session))
      .then((made) => live && setSecret(made))
      .catch((err) => live && setError(errorText(err)));
    return () => {
      live = false;
    };
  }, [user]);

  async function copy() {
    if (!secret) return;
    await navigator.clipboard.writeText(secret.secretKey);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!secret) return;
    if (!/^\d{6}$/.test(code)) {
      setMissing(true);
      setError('Type the 6 numbers your authenticator app shows.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const assertion = TotpMultiFactorGenerator.assertionForEnrollment(secret, code);
      await multiFactor(user).enroll(assertion, 'Authenticator app');
      await user.getIdToken(true);
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1>Set up two-step login</h1>
      <p className="muted">
        Every MonthFin admin logs in with a password and a code from an authenticator app (Google
        Authenticator, Microsoft Authenticator, 1Password, Apple Passwords…).
      </p>
      <ol className="setup-steps">
        <li>
          <span className="step-number">1</span>
          <span>In your authenticator app, add an account and pick “Enter a setup key”.</span>
        </li>
        <li>
          <span className="step-number">2</span>
          <span>
            <span>
              Name it <strong>MonthFin Admin</strong> and type this key (time based):
            </span>
            {secret ? (
              <span className="setup-key">
                <code>{groups(secret.secretKey)}</code>
                <button type="button" className="btn secondary small" onClick={copy}>
                  <Icon name={copied ? 'check' : 'key'} size={16} /> {copied ? 'Copied' : 'Copy'}
                </button>
              </span>
            ) : (
              <span className="setup-key">
                <span className="skeleton line" />
              </span>
            )}
            {secret ? (
              <a className="setup-link" href={secret.generateQrCodeUrl(email, 'MonthFin Admin')}>
                Or open it in an authenticator app on this device
              </a>
            ) : null}
          </span>
        </li>
        <li>
          <span className="step-number">3</span>
          <span>Type the 6 numbers it shows:</span>
        </li>
      </ol>

      <label className="field">
        <span>Code</span>
        <span className={`input-wrap${missing ? ' invalid' : ''}`}>
          <Icon name="shield" size={18} />
          <input
            className="code-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            placeholder="123456"
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
              setMissing(false);
              setError('');
            }}
            aria-invalid={missing}
          />
        </span>
      </label>
      {error ? (
        <p className="form-error" role="alert">
          <Icon name="alert" size={16} /> {error}
        </p>
      ) : null}
      <button type="submit" className="btn primary block" disabled={busy || !secret}>
        {busy ? <span className="spinner small" aria-hidden="true" /> : null}
        Turn on two-step login
      </button>
    </form>
  );
}

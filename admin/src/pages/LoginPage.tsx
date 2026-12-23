import { signInWithEmailAndPassword } from 'firebase/auth';
import { useState, type FormEvent } from 'react';

import { Icon } from '../components/icons';
import { ThemeButton } from '../components/parts';
import { auth, errorText } from '../firebase';

/**
 * Log in with an admin's email and password (made by hand in Firebase). No "Create account" and
 * no "Forgot password?": a lost password is reset by the owner in the Firebase console.
 */
export function LoginPage({ message }: { message?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(message ?? '');
  const [missing, setMissing] = useState<'email' | 'password' | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setMissing(!email.trim() ? 'email' : 'password');
      setError(!email.trim() ? 'Type your email.' : 'Type your password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <ThemeButton className="login-theme" />
      <section className="login-brand" aria-hidden="true">
        <div className="login-brand-inner">
          <img src="/logo.png" alt="" width={72} height={72} />
          <h2>MonthFin Admin</h2>
          <p>How MonthFin is doing, and help for the people who use it.</p>
          <ul>
            <li>
              <Icon name="dashboard" size={18} /> Sign-ups, households and emails
            </li>
            <li>
              <Icon name="coach" size={18} /> Coach questions and cost
            </li>
            <li>
              <Icon name="support" size={18} /> Account help by email
            </li>
            <li>
              <Icon name="lock" size={18} /> Never anyone’s budget
            </li>
          </ul>
        </div>
        <span className="login-bars">
          <span />
          <span />
        </span>
      </section>

      <main className="login-main">
        <form className="login-card" onSubmit={submit} noValidate>
          <img className="login-logo" src="/logo.png" alt="" width={48} height={48} />
          <h1>Welcome back</h1>
          <p className="muted">Log in with your MonthFin team account.</p>

          <label className="field">
            <span>Email</span>
            <span className={`input-wrap${missing === 'email' ? ' invalid' : ''}`}>
              <Icon name="mail" size={18} />
              <input
                type="email"
                autoComplete="username"
                autoFocus
                value={email}
                placeholder="you@monthfin.com"
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (missing === 'email') {
                    setMissing(null);
                    setError('');
                  }
                }}
                aria-invalid={missing === 'email'}
              />
            </span>
          </label>

          <label className="field">
            <span>Password</span>
            <span className={`input-wrap${missing === 'password' ? ' invalid' : ''}`}>
              <Icon name="key" size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (missing === 'password') {
                    setMissing(null);
                    setError('');
                  }
                }}
                aria-invalid={missing === 'password'}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((s) => !s)}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </span>
          </label>

          {error ? (
            <p className="form-error" role="alert">
              <Icon name="alert" size={16} /> {error}
            </p>
          ) : null}

          <button type="submit" className="btn primary block" disabled={busy}>
            {busy ? <span className="spinner small" aria-hidden="true" /> : null}
            {busy ? 'Logging in…' : 'Log in'}
          </button>
          <p className="login-foot">
            <Icon name="shield" size={16} /> For the MonthFin team only. Access is given in
            Firebase.
          </p>
        </form>
      </main>
    </div>
  );
}

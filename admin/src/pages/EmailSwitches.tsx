import { useState } from 'react';

import { Icon } from '../components/icons';
import { ConfirmDialog, Panel, useToast, type Ask } from '../components/parts';
import { call, errorText } from '../firebase';
import type { PausableEmail } from '../types';

/** The emails that can be stopped for everyone. Keys match PAUSABLE_EMAILS on the server. */
const EMAILS: { key: PausableEmail; name: string; what: string }[] = [
  { key: 'payday', name: 'Happy payday', what: 'On each payday, 9 AM their time.' },
  { key: 'checkin', name: 'Month-end check-in', what: 'On the 28th, from 7 PM.' },
  { key: 'wins', name: 'Kudos (wins)', what: 'When someone earns new badges.' },
  { key: 'welcome', name: 'Welcome', what: 'Once, after onboarding.' },
  { key: 'member-joined', name: 'Someone joined your budget', what: 'To the owner, on a join.' },
];

/**
 * Stop a kind of email for everyone (owner only), for one that goes out wrong or while Resend
 * has trouble. Account emails (confirm, reset, password changed, account deleted) always go.
 */
export function EmailSwitches({
  paused,
  owner,
  onSaved,
}: {
  paused: Record<PausableEmail, boolean>;
  owner: boolean;
  onSaved: () => void;
}) {
  const [stop, setStop] = useState(paused);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const toast = useToast();
  const changed = EMAILS.some((e) => stop[e.key] !== paused[e.key]);
  const pausing = EMAILS.filter((e) => !paused[e.key] && stop[e.key]);

  function submit() {
    if (pausing.length) {
      setAsk({
        tone: 'danger',
        icon: 'mail',
        title:
          pausing.length === 1
            ? `Pause the ${pausing[0].name} email?`
            : `Pause ${pausing.length} emails?`,
        message:
          'Nobody gets it until you turn it back on. Emails missed meanwhile aren’t sent later.',
        confirmLabel: 'Pause',
      });
      return;
    }
    void save();
  }

  async function save() {
    setAsk(null);
    setBusy(true);
    setMessage('');
    try {
      await call('adminSaveEmails', { paused: stop });
      toast.show('Saved. Emails follow within a minute.');
      onSaved();
    } catch (err) {
      setMessage(errorText(err));
    }
    setBusy(false);
  }

  return (
    <div className="stack">
      <Panel icon="mail" title="Emails">
        <p className="muted small">
          Pause an email for everyone if it goes out wrong. Confirm, reset, password changed and
          account deleted always go.{owner ? '' : ' Only the owner can change these.'}
        </p>
        <div className="feature-list">
          {EMAILS.map((e) => (
            <button
              key={e.key}
              type="button"
              role="switch"
              aria-checked={!stop[e.key]}
              className="setting-row"
              disabled={!owner}
              onClick={() => setStop((current) => ({ ...current, [e.key]: !current[e.key] }))}
            >
              <span className="setting-text">
                <strong>
                  {e.name}
                  {stop[e.key] ? <span className="off-tag">Paused</span> : null}
                </strong>
                <span>{e.what}</span>
              </span>
              <span className="switch" aria-hidden="true" />
            </button>
          ))}
        </div>
      </Panel>
      {message ? (
        <p className="form-error" role="alert">
          <Icon name="alert" size={16} /> {message}
        </p>
      ) : null}
      {owner ? (
        <button type="button" className="btn primary" disabled={busy || !changed} onClick={submit}>
          {busy ? <span className="spinner small" aria-hidden="true" /> : null}
          Save emails
        </button>
      ) : null}
      <ConfirmDialog ask={ask} onConfirm={() => void save()} onCancel={() => setAsk(null)} />
      {toast.view}
    </div>
  );
}

import { useState } from 'react';

import { Icon } from '../components/icons';
import { ConfirmDialog, Panel, useToast, type Ask } from '../components/parts';
import { call, errorText } from '../firebase';
import type { FeatureKey } from '../types';

/** What each switch does, in the order the app shows them. Keys match FEATURE_KEYS. */
const FEATURES: { key: FeatureKey; name: string; what: string }[] = [
  { key: 'bigPurchase', name: 'Big purchase', what: 'The tile in Home’s Plan ahead.' },
  {
    key: 'debtPlan',
    name: 'Debt payoff plan',
    what: 'The tile in Home’s Plan ahead (a saved plan’s Next win card stays).',
  },
  { key: 'loanCalculator', name: 'Loan calculator', what: 'The tile in Home’s Plan ahead.' },
  { key: 'payCalculator', name: 'Pay calculator', what: 'The tile in Home’s Plan ahead.' },
  {
    key: 'billHints',
    name: '“Is X a monthly bill?”',
    what: 'The suggestion on Home: a popup first, then a card after Later.',
  },
  {
    key: 'paydayPopup',
    name: 'Payday popup',
    what: 'The popup asking for the real paycheck. Paychecks’ Enter still works.',
  },
  {
    key: 'yearReview',
    name: 'Year in review',
    what: 'Home’s card from December 15 through January.',
  },
  {
    key: 'monthReport',
    name: 'PDF monthly report',
    what: 'The Get PDF card at the bottom of Activity.',
  },
  {
    key: 'storeReview',
    name: 'Store rating request',
    what: 'The “Rate MonthFin” ask after a happy win.',
  },
  {
    key: 'tour',
    name: 'First-open tour',
    what: 'The walk-through on Home the first time. Profile’s “Take the tour again” hides too.',
  },
];

/**
 * Turn parts of the app off for everyone (owner only), when one misbehaves after a release:
 * phones hide it within seconds, no store update needed. Data is never touched.
 */
export function FeatureSwitches({
  features,
  owner,
  onSaved,
}: {
  features: Record<FeatureKey, boolean>;
  owner: boolean;
  onSaved: () => void;
}) {
  const [on, setOn] = useState(features);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const toast = useToast();
  const changed = FEATURES.some((f) => on[f.key] !== features[f.key]);
  const turningOff = FEATURES.filter((f) => features[f.key] && !on[f.key]);

  function submit() {
    if (turningOff.length) {
      setAsk({
        tone: 'danger',
        icon: 'phone',
        title:
          turningOff.length === 1
            ? `Turn off ${turningOff[0].name}?`
            : `Turn off ${turningOff.length} parts?`,
        message:
          'It disappears from everyone’s app within seconds. Their data stays, and it comes back as soon as you turn it on again.',
        confirmLabel: 'Turn off',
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
      await call('adminSaveFeatures', { features: on });
      toast.show('Saved. Phones follow within seconds.');
      onSaved();
    } catch (err) {
      setMessage(errorText(err));
    }
    setBusy(false);
  }

  return (
    <div className="stack">
      <Panel icon="gauge" title="Parts of the app">
        <p className="muted small">
          Turn a part off for everyone if it misbehaves after a release, until a fix is out. Their
          data is never touched.{owner ? '' : ' Only the owner can change these.'}
        </p>
        <div className="feature-list">
          {FEATURES.map((f) => (
            <button
              key={f.key}
              type="button"
              role="switch"
              aria-checked={on[f.key]}
              className="setting-row"
              disabled={!owner}
              onClick={() => setOn((current) => ({ ...current, [f.key]: !current[f.key] }))}
            >
              <span className="setting-text">
                <strong>
                  {f.name}
                  {on[f.key] ? null : <span className="off-tag">Off</span>}
                </strong>
                <span>{f.what}</span>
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
          Save parts of the app
        </button>
      ) : null}
      <ConfirmDialog ask={ask} onConfirm={() => void save()} onCancel={() => setAsk(null)} />
      {toast.view}
    </div>
  );
}

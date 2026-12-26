import { useState, type FormEvent } from 'react';

import { Icon } from '../components/icons';
import {
  ConfirmDialog,
  CountList,
  Loaded,
  PageHeader,
  Panel,
  useCall,
  useToast,
  type Ask,
} from '../components/parts';
import { call, errorText } from '../firebase';
import type { AppConfig, Overview, Role } from '../types';
import { CoachControls } from './CoachControls';
import { EmailSwitches } from './EmailSwitches';
import { FeatureSwitches } from './FeatureSwitches';

const NOTICE_MAX = 200;
const VERSION = /^\d{1,4}(\.\d{1,4}){0,2}$/;

/**
 * Settings every phone reads (`config/app`): the oldest version allowed (older ones only see
 * "Time to update MonthFin") and a short notice on Home, in English and French.
 */
export function AppPage({ role }: { role: Role }) {
  const config = useCall<AppConfig>('adminAppConfig');
  const overview = useCall<Overview>('adminOverview');
  return (
    <>
      <PageHeader
        icon="phone"
        title="App"
        subtitle="Settings every phone reads: the oldest version allowed, a notice on Home, Coach, and parts of the app."
        onReload={() => {
          config.reload();
          overview.reload();
        }}
        loading={config.loading}
        updatedAt={config.updatedAt}
      />
      <Loaded data={config.data} error={config.error} reload={config.reload} stats={0}>
        {(c) => (
          <div className="grid team-grid">
            <div className="stack">
              <Settings
                key={JSON.stringify({ minVersion: c.minVersion, notice: c.notice })}
                config={c}
                owner={role === 'owner'}
                onSaved={config.reload}
              />
              <FeatureSwitches
                key={JSON.stringify(c.features)}
                features={c.features}
                owner={role === 'owner'}
                onSaved={config.reload}
              />
              <EmailSwitches
                key={`emails-${JSON.stringify(c.emails)}`}
                paused={c.emails}
                owner={role === 'owner'}
                onSaved={config.reload}
              />
            </div>
            <div className="stack">
              <CountList
                icon="cpu"
                title="Versions in use"
                items={overview.data?.appVersions ?? []}
                empty={overview.data ? 'None yet' : 'Loading…'}
                tone="mint"
              />
              <CoachControls
                key={JSON.stringify(c.coach)}
                settings={c.coach}
                models={c.models}
                notesMax={c.notesMax}
                owner={role === 'owner'}
                onSaved={config.reload}
              />
            </div>
          </div>
        )}
      </Loaded>
    </>
  );
}

function Settings({
  config,
  owner,
  onSaved,
}: {
  config: AppConfig;
  owner: boolean;
  onSaved: () => void;
}) {
  const [minVersion, setMinVersion] = useState(config.minVersion ?? '');
  const [noticeOn, setNoticeOn] = useState(!!config.notice);
  const [en, setEn] = useState(config.notice?.en ?? '');
  const [fr, setFr] = useState(config.notice?.fr ?? '');
  const [tone, setTone] = useState<'info' | 'warning'>(config.notice?.tone ?? 'info');
  const [missing, setMissing] = useState<'version' | 'en' | 'fr' | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const toast = useToast();

  function problem(): string {
    if (minVersion.trim() && !VERSION.test(minVersion.trim())) {
      setMissing('version');
      return 'Type a version like 1.2.0, or leave it empty.';
    }
    if (noticeOn && !en.trim()) {
      setMissing('en');
      return 'Type the notice in English.';
    }
    if (noticeOn && !fr.trim()) {
      setMissing('fr');
      return 'Type the notice in French.';
    }
    return '';
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const wrong = problem();
    setMessage(wrong);
    if (wrong) return;
    const next = minVersion.trim() || null;
    if (next && next !== config.minVersion) {
      setAsk({
        tone: 'danger',
        icon: 'phone',
        title: `Require version ${next}?`,
        message: `Phones with an older MonthFin will only see “Time to update MonthFin” until they update. Make sure ${next} is in both stores first.`,
        confirmLabel: 'Require it',
      });
      return;
    }
    void save();
  }

  async function save() {
    setAsk(null);
    setBusy(true);
    try {
      await call('adminSaveAppConfig', {
        minVersion: minVersion.trim() || null,
        notice: noticeOn ? { en: en.trim(), fr: fr.trim(), tone } : null,
      });
      toast.show('Saved. Phones get it within seconds.');
      onSaved();
    } catch (err) {
      setMessage(errorText(err));
    }
    setBusy(false);
  }

  const clear = (field: typeof missing) => {
    if (missing === field) {
      setMissing(null);
      setMessage('');
    }
  };

  return (
    <>
      <form className="stack" onSubmit={submit} noValidate>
        <Panel icon="shield" title="Oldest version allowed">
          <p className="muted small">
            For a bug or a change old versions can’t handle. Leave it empty to let every version in.
            {owner ? '' : ' Only the owner can change it.'}
          </p>
          <label className="field">
            <span>Minimum version</span>
            <span className={`input-wrap${missing === 'version' ? ' invalid' : ''}`}>
              <Icon name="phone" size={18} />
              <input
                value={minVersion}
                placeholder="None"
                disabled={!owner}
                onChange={(e) => {
                  setMinVersion(e.target.value);
                  clear('version');
                }}
                aria-invalid={missing === 'version'}
              />
            </span>
          </label>
        </Panel>

        <Panel icon="mail" title="Notice on Home">
          <button
            type="button"
            role="switch"
            aria-checked={noticeOn}
            className="setting-row"
            onClick={() => setNoticeOn((on) => !on)}
          >
            <span className="setting-text">
              <strong>Show a notice</strong>
              <span>A short card on everyone’s Home, for example while Coach is down.</span>
            </span>
            <span className="switch" aria-hidden="true" />
          </button>
          {noticeOn ? (
            <div className="notice-fields">
              <div className="segmented" role="radiogroup" aria-label="Look">
                {(['info', 'warning'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={tone === value}
                    className="segment"
                    onClick={() => setTone(value)}
                  >
                    {value === 'info' ? 'Info (green)' : 'Warning (amber)'}
                  </button>
                ))}
              </div>
              <NoticeField
                label="English"
                value={en}
                invalid={missing === 'en'}
                onChange={(value) => {
                  setEn(value);
                  clear('en');
                }}
              />
              <NoticeField
                label="French"
                value={fr}
                invalid={missing === 'fr'}
                onChange={(value) => {
                  setFr(value);
                  clear('fr');
                }}
              />
              {en.trim() ? (
                <div className={`notice-preview tone-${tone === 'warning' ? 'amber' : 'mint'}`}>
                  <strong>Message from the MonthFin team</strong>
                  <span>{en.trim()}</span>
                </div>
              ) : null}
            </div>
          ) : null}
        </Panel>

        {message ? (
          <p className="form-error" role="alert">
            <Icon name="alert" size={16} /> {message}
          </p>
        ) : null}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? <span className="spinner small" aria-hidden="true" /> : null}
          Save
        </button>
      </form>
      <ConfirmDialog ask={ask} onConfirm={() => void save()} onCancel={() => setAsk(null)} />
      {toast.view}
    </>
  );
}

function NoticeField({
  label,
  value,
  invalid,
  onChange,
}: {
  label: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span>
        {label}{' '}
        <em className="count">
          {value.length}/{NOTICE_MAX}
        </em>
      </span>
      <span className={`input-wrap textarea${invalid ? ' invalid' : ''}`}>
        <textarea
          rows={3}
          maxLength={NOTICE_MAX}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid}
        />
      </span>
    </label>
  );
}

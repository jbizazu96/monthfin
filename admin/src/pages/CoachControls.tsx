import { useState, type FormEvent } from 'react';

import { Icon } from '../components/icons';
import { ConfirmDialog, Panel, useToast, type Ask } from '../components/parts';
import { call, errorText } from '../firebase';
import type { CoachModel, CoachSettings, CoachTry } from '../types';

const LIMIT_MAX = 30;
const FREE_MAX = 30;
const PRO_MAX = 300;

/**
 * About what one question costs on a model, in cents: about 3,000 cached and 1,000 new input
 * tokens, and 250 output tokens (1,200 for a model that thinks before answering).
 */
function centsPerQuestion(m: CoachModel): number {
  const output = m.alwaysThinks ? 1200 : 250;
  return ((1000 * m.input + 3000 * m.cacheRead + output * m.output) / 1e6) * 100;
}

function costText(m: CoachModel): string {
  const cents = centsPerQuestion(m);
  return cents < 0.1 ? 'under 0.1 cent' : `about ${cents.toFixed(cents < 1 ? 2 : 1)} cents`;
}

/** A model picker: every Claude model, with its price and what one question costs. */
function ModelPicker({
  label,
  value,
  models,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  models: CoachModel[];
  disabled?: boolean;
  onChange: (id: string) => void;
}) {
  const picked = models.find((m) => m.id === value);
  return (
    <label className="field">
      <span>{label}</span>
      <select
        className="select"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {models.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name} · ${m.input} / ${m.output} per million tokens
          </option>
        ))}
      </select>
      {picked ? (
        <span className="muted small">
          {picked.note} One question costs {costText(picked)}.
        </span>
      ) : null}
    </label>
  );
}

/**
 * Coach's switches (owner only): on or resting (phones show "Coach is taking a short break"),
 * a daily limit that can only go below the 30 MonthFin Pro offers, MonthFin Essential's questions
 * (how many, each month or each day), and notes: facts Coach reads
 * with every question. "Try a question" asks Coach with the notes being written, on a made-up
 * household (never a real budget).
 */
export function CoachControls({
  settings,
  models,
  notesMax,
  owner,
  onSaved,
}: {
  settings: CoachSettings;
  models: CoachModel[];
  notesMax: number;
  owner: boolean;
  onSaved: () => void;
}) {
  const [on, setOn] = useState(settings.on);
  const [limit, setLimit] = useState(String(settings.dailyLimit));
  const [free, setFree] = useState(String(settings.freeLimit));
  const [period, setPeriod] = useState<'month' | 'day'>(settings.freePeriod);
  const [pro, setPro] = useState(String(settings.proLimit ?? 120));
  const [notes, setNotes] = useState(settings.notes);
  const [freeModel, setFreeModel] = useState(settings.freeModel);
  const [proModel, setProModel] = useState(settings.proModel);
  const [tryModel, setTryModel] = useState(settings.freeModel);
  const [missing, setMissing] = useState<'limit' | 'free' | 'pro' | 'question' | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [question, setQuestion] = useState('');
  const [trying, setTrying] = useState(false);
  const [tried, setTried] = useState<CoachTry | null>(null);
  const [tryError, setTryError] = useState('');
  const toast = useToast();

  const limitNumber = Number(limit);
  const limitOk = Number.isInteger(limitNumber) && limitNumber >= 1 && limitNumber <= LIMIT_MAX;
  const freeNumber = Number(free);
  const freeOk = Number.isInteger(freeNumber) && freeNumber >= 1 && freeNumber <= FREE_MAX;
  const proNumber = Number(pro);
  const proOk = Number.isInteger(proNumber) && proNumber >= 1 && proNumber <= PRO_MAX;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!limitOk) {
      setMissing('limit');
      setMessage(`Type a daily limit from 1 to ${LIMIT_MAX}.`);
      return;
    }
    if (!freeOk) {
      setMissing('free');
      setMessage(`Type how many questions, from 1 to ${FREE_MAX}.`);
      return;
    }
    if (!proOk) {
      setMissing('pro');
      setMessage(`Type MonthFin Pro's questions a month, from 1 to ${PRO_MAX}.`);
      return;
    }
    setMessage('');
    if (!on && settings.on) {
      setAsk({
        tone: 'danger',
        icon: 'coach',
        title: 'Put Coach to rest?',
        message:
          'Nobody can ask Coach until you turn it back on. The Coach tab says “Coach is taking a short break”, and the rest of MonthFin works as usual.',
        confirmLabel: 'Put to rest',
      });
      return;
    }
    void save();
  }

  async function save() {
    setAsk(null);
    setBusy(true);
    try {
      await call('adminSaveCoach', {
        on,
        dailyLimit: limitNumber,
        freeLimit: freeNumber,
        freePeriod: period,
        proLimit: proNumber,
        notes: notes.trim(),
        freeModel,
        proModel,
      });
      toast.show(on ? 'Saved. Coach uses it from the next question.' : 'Saved. Coach is resting.');
      onSaved();
    } catch (err) {
      setMessage(errorText(err));
    }
    setBusy(false);
  }

  async function tryIt() {
    if (!question.trim()) {
      setMissing('question');
      setTryError('Type a question to try.');
      return;
    }
    setTryError('');
    setTrying(true);
    setTried(null);
    try {
      setTried(
        await call<CoachTry>('adminTryCoach', { notes: notes.trim(), question, model: tryModel }),
      );
    } catch (err) {
      setTryError(errorText(err));
    }
    setTrying(false);
  }

  return (
    <>
      <form className="stack coach-controls" onSubmit={submit} noValidate>
        <Panel icon="coach" title="Coach">
          {owner ? null : <p className="muted small">Only the owner can change Coach.</p>}
          <button
            type="button"
            role="switch"
            aria-checked={on}
            className="setting-row"
            disabled={!owner}
            onClick={() => setOn((value) => !value)}
          >
            <span className="setting-text">
              <strong>{on ? 'Coach is on' : 'Coach is resting'}</strong>
              <span>
                Turn it off if answers go wrong or the cost jumps. Phones show “Coach is taking a
                short break”.
              </span>
            </span>
            <span className="switch" aria-hidden="true" />
          </button>

          <label className="field">
            <span>Questions a day, per person (1 to {LIMIT_MAX})</span>
            <span className={`input-wrap${missing === 'limit' ? ' invalid' : ''}`}>
              <Icon name="gauge" size={18} />
              <input
                inputMode="numeric"
                value={limit}
                disabled={!owner}
                onChange={(e) => {
                  setLimit(e.target.value.replace(/\D/g, ''));
                  if (missing === 'limit') {
                    setMissing(null);
                    setMessage('');
                  }
                }}
                aria-invalid={missing === 'limit'}
              />
            </span>
          </label>
          <p className="muted small">
            A brake for everyone, MonthFin Pro included: at most {LIMIT_MAX} a day.
          </p>

          <label className="field">
            <span>Coach questions on MonthFin Essential (1 to {FREE_MAX})</span>
            <span className={`input-wrap${missing === 'free' ? ' invalid' : ''}`}>
              <Icon name="gauge" size={18} />
              <input
                inputMode="numeric"
                value={free}
                disabled={!owner}
                onChange={(e) => {
                  setFree(e.target.value.replace(/\D/g, ''));
                  if (missing === 'free') {
                    setMissing(null);
                    setMessage('');
                  }
                }}
                aria-invalid={missing === 'free'}
              />
            </span>
          </label>
          <div className="segmented" role="radiogroup" aria-label="Questions come back">
            {(['month', 'day'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={period === value}
                disabled={!owner}
                className="segment"
                onClick={() => setPeriod(value)}
              >
                {value === 'month' ? 'Each month' : 'Each day'}
              </button>
            ))}
          </div>
          <p className="muted small">
            {freeOk
              ? `MonthFin Essential gets ${freeNumber} ${freeNumber === 1 ? 'question' : 'questions'} ${
                  period === 'day' ? 'a day, back at midnight' : 'a month, back on the 1st'
                }, then see the MonthFin Pro plans. `
              : ''}
            The app, Coach’s answers and the paywall follow it from the next question. Switching
            between month and day starts everyone again at the full number. The website, Terms and
            store text say 30 a month: change them too if this stays.
          </p>

          <label className="field">
            <span>Coach questions a month on MonthFin Pro (1 to {PRO_MAX})</span>
            <span className={`input-wrap${missing === 'pro' ? ' invalid' : ''}`}>
              <Icon name="gauge" size={18} />
              <input
                inputMode="numeric"
                value={pro}
                disabled={!owner}
                onChange={(e) => {
                  setPro(e.target.value.replace(/\D/g, ''));
                  if (missing === 'pro') {
                    setMissing(null);
                    setMessage('');
                  }
                }}
                aria-invalid={missing === 'pro'}
              />
            </span>
          </label>
          <p className="muted small">
            {proOk
              ? `Each MonthFin Pro person (each partner on Couple) gets ${proNumber} ${
                  proNumber === 1 ? 'question' : 'questions'
                } a month, back on the 1st, and never more than the daily limit above in one day. `
              : ''}
            The website, Terms and store text say 120 a month: change them too if this stays.
          </p>

          <ModelPicker
            label="Model for MonthFin Essential"
            value={freeModel}
            models={models}
            disabled={!owner}
            onChange={setFreeModel}
          />
          <ModelPicker
            label="Model for MonthFin Pro"
            value={proModel}
            models={models}
            disabled={!owner}
            onChange={setProModel}
          />
          <p className="muted small">
            Coach uses them from the next question. Try a question below before saving a new one:
            some models think before every answer (slower), and a model this account can’t use says
            so there. An answer with garbled accents is asked again of Claude Haiku 5.5.
          </p>

          <label className="field">
            <span>
              Notes for Coach{' '}
              <em className="count">
                {notes.length}/{notesMax}
              </em>
            </span>
            <span className="input-wrap textarea">
              <textarea
                rows={5}
                maxLength={notesMax}
                value={notes}
                disabled={!owner}
                placeholder="Facts Coach should know right now, in English. For example: MonthFin Pro launches January 5. The calendar shows the wrong week start in French; a fix is coming."
                onChange={(e) => setNotes(e.target.value)}
              />
            </span>
          </label>
          <p className="muted small">
            Coach reads these with every question and uses them when they matter. They are facts,
            not rules: they can’t change Coach’s tone or what it helps with. Coach answers in French
            from them too.
          </p>

          {owner ? (
            <div className="try-coach">
              <label className="field">
                <span>Try a question (on a made-up household)</span>
                <span className={`input-wrap${missing === 'question' ? ' invalid' : ''}`}>
                  <Icon name="coach" size={18} />
                  <input
                    value={question}
                    maxLength={500}
                    placeholder="When does MonthFin Pro start?"
                    onChange={(e) => {
                      setQuestion(e.target.value);
                      if (missing === 'question') {
                        setMissing(null);
                        setTryError('');
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void tryIt();
                      }
                    }}
                    aria-invalid={missing === 'question'}
                  />
                </span>
              </label>
              <ModelPicker
                label="Try with"
                value={tryModel}
                models={models}
                onChange={setTryModel}
              />
              <button
                type="button"
                className="btn secondary"
                disabled={trying}
                onClick={() => void tryIt()}
              >
                {trying ? <span className="spinner small" aria-hidden="true" /> : null}
                Ask Coach
              </button>
              {tryError ? (
                <p className="form-error" role="alert">
                  <Icon name="alert" size={16} /> {tryError}
                </p>
              ) : null}
              {tried ? (
                <div className="try-answer" aria-live="polite">
                  <p>{tried.answer}</p>
                  {tried.chart ? (
                    <span className="muted small">
                      With a chart: {tried.chart.title} ({tried.chart.bars.length} bars)
                    </span>
                  ) : null}
                  {tried.link ? (
                    <span className="muted small">Link under the answer: {tried.link.title}</span>
                  ) : null}
                  <span className="muted small">
                    Answered by {tried.model ?? 'the picked model'}, with the notes as typed above
                    (saved or not). It counts in Coach’s cost.
                  </span>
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
        {owner ? (
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? <span className="spinner small" aria-hidden="true" /> : null}
            Save Coach settings
          </button>
        ) : null}
      </form>
      <ConfirmDialog ask={ask} onConfirm={() => void save()} onCancel={() => setAsk(null)} />
      {toast.view}
    </>
  );
}

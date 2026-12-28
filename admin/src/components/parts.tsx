import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { call, errorText } from '../firebase';
import { chartColors, setTheme, useTheme } from '../theme';
import type { Count } from '../types';
import { Icon, type IconName } from './icons';

export type Tone = 'green' | 'harvest' | 'mint' | 'amber' | 'red' | 'ink';

/**
 * Loads one admin function's answer. Keeps the last answer on screen while refreshing, so the
 * page doesn't flash empty; `updatedAt` says when it came in.
 */
export function useCall<T>(name: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date>();
  const load = useCallback(() => {
    setError('');
    setLoading(true);
    call<T>(name)
      .then((answer) => {
        setData(answer);
        setUpdatedAt(new Date());
      })
      .catch((err) => setError(errorText(err)))
      .finally(() => setLoading(false));
  }, [name]);
  useEffect(load, [load]);
  return { data, error, loading, updatedAt, reload: load };
}

/** Grey shimmering blocks in the shape of the page while its numbers load. */
export function Skeleton({ stats = 4, chart = true }: { stats?: number; chart?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="grid stats">
        {Array.from({ length: stats }, (_, i) => (
          <div key={i} className="card skeleton-card">
            <span className="skeleton circle" />
            <span className="skeleton line short" />
            <span className="skeleton line big" />
          </div>
        ))}
      </div>
      {chart ? <div className="card chart-skeleton skeleton" /> : null}
    </div>
  );
}

/** Loading (skeleton), an error with Try again, or the page. */
export function Loaded<T>({
  data,
  error,
  reload,
  stats,
  children,
}: {
  data: T | undefined;
  error: string;
  reload: () => void;
  stats?: number;
  children: (data: T) => ReactNode;
}) {
  if (error && data === undefined) {
    return (
      <div className="card notice warn" role="alert">
        <span className="notice-icon">
          <Icon name="alert" />
        </span>
        <div>
          <strong>Couldn’t load this page</strong>
          <p>{error}</p>
          <button type="button" className="btn secondary small" onClick={reload}>
            <Icon name="refresh" size={16} /> Try again
          </button>
        </div>
      </div>
    );
  }
  if (data === undefined) return <Skeleton stats={stats} />;
  return (
    <>
      {error ? (
        <p className="inline-error" role="alert">
          <Icon name="alert" size={16} /> {error}
        </p>
      ) : null}
      {children(data)}
    </>
  );
}

const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

/** The page's title with its icon, a line under it, and Refresh. */
export function PageHeader({
  icon,
  title,
  subtitle,
  onReload,
  loading,
  updatedAt,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onReload?: () => void;
  loading?: boolean;
  updatedAt?: Date;
}) {
  return (
    <header className="page-header">
      <span className="page-icon">
        <Icon name={icon} size={24} />
      </span>
      <div className="page-heading">
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {onReload ? (
        <div className="page-actions">
          {updatedAt ? (
            <span className="updated" aria-live="polite">
              Updated {timeFormat.format(updatedAt)}
            </span>
          ) : null}
          <button
            type="button"
            className={`btn secondary small${loading ? ' spinning' : ''}`}
            onClick={onReload}
            disabled={loading}
          >
            <Icon name="refresh" size={16} />
            {loading ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      ) : null}
    </header>
  );
}

/** One big number with its icon, label and an optional note or bar. */
export function Stat({
  icon,
  tone = 'green',
  label,
  value,
  note,
  progress,
}: {
  icon: IconName;
  tone?: Tone;
  label: string;
  value: ReactNode;
  note?: string;
  progress?: number;
}) {
  return (
    <div className={`card stat tone-${tone}`}>
      <span className="stat-icon">
        <Icon name={icon} size={20} />
      </span>
      <span className="stat-label">{label}</span>
      <strong className="number stat-value">{value}</strong>
      {progress !== undefined ? (
        <span className="meter" aria-hidden="true">
          <span style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }} />
        </span>
      ) : null}
      {note ? <span className="stat-note">{note}</span> : null}
    </div>
  );
}

/** A card with a title (and icon) on top. */
export function Panel({
  icon,
  title,
  aside,
  className = '',
  children,
}: {
  icon?: IconName;
  title: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`card panel ${className}`}>
      <header className="panel-head">
        {icon ? (
          <span className="panel-icon">
            <Icon name={icon} size={18} />
          </span>
        ) : null}
        <h2>{title}</h2>
        {aside ? <span className="panel-aside">{aside}</span> : null}
      </header>
      {children}
    </section>
  );
}

/** A titled list of counts with bars and shares, biggest first. */
export function CountList({
  icon,
  title,
  items,
  empty = 'None yet',
  tone = 'green',
}: {
  icon?: IconName;
  title: string;
  items: Count[];
  empty?: string;
  tone?: Tone;
}) {
  const total = items.reduce((sum, i) => sum + i.count, 0);
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <Panel
      icon={icon}
      title={title}
      aside={total ? `${total.toLocaleString('en-US')} in all` : undefined}
    >
      {items.length === 0 ? (
        <p className="empty">{empty}</p>
      ) : (
        <Paged
          id={`count-${title}`}
          title={title}
          items={items}
          render={(shown) => (
            <ul className={`counts tone-${tone}`}>
              {shown.map((item) => (
                <li key={item.name}>
                  <span className="count-name">{item.name}</span>
                  <span className="count-value">
                    <span className="number">{item.count.toLocaleString('en-US')}</span>
                    <span className="count-share">{Math.round((item.count / total) * 100)}%</span>
                  </span>
                  <span className="track" aria-hidden="true">
                    <span className="fill" style={{ width: `${(item.count / max) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        />
      )}
    </Panel>
  );
}

/** "Dec 23" from "2026-12-23". */
export function shortDay(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function ChartTip({
  active,
  payload,
  label,
  title,
  format,
}: {
  active?: boolean;
  payload?: { value?: number | string }[];
  label?: string | number;
  title: string;
  format: (value: number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <span>{shortDay(String(label))}</span>
      <strong className="number">{format(Number(payload[0].value ?? 0))}</strong>
      <span>{title.toLowerCase()}</span>
    </div>
  );
}

/** A bar per day (the last 30 days), green with a soft fade, the daily average dashed. */
export function DayChart({
  icon,
  title,
  data,
  dataKey,
  format = (v) => v.toLocaleString('en-US', { maximumFractionDigits: 1 }),
  decimals = false,
}: {
  icon?: IconName;
  title: string;
  data: Record<string, unknown>[];
  dataKey: string;
  format?: (value: number) => string;
  /** For dollars and cents: the scale may step by less than 1. */
  decimals?: boolean;
}) {
  const gradient = `bars${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const colors = chartColors(useTheme());
  const values = data.map((d) => Number(d[dataKey]) || 0);
  const total = values.reduce((sum, v) => sum + v, 0);
  const average = data.length ? total / data.length : 0;
  return (
    <Panel
      icon={icon}
      title={title}
      className="chart"
      aside={
        <>
          <strong className="number">{format(total)}</strong> in 30 days
        </>
      }
    >
      <div className="chart-box" role="img" aria-label={`${title}: ${format(total)} in 30 days`}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data} margin={{ top: 12, right: 4, bottom: 0, left: -12 }}>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colors.barTop} />
                <stop offset="100%" stopColor={colors.barBottom} stopOpacity={0.7} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis
              dataKey="day"
              tickFormatter={shortDay}
              tick={{ fontSize: 12, fill: colors.tick }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={28}
            />
            <YAxis
              allowDecimals={decimals}
              tick={{ fontSize: 12, fill: colors.tick }}
              axisLine={false}
              tickLine={false}
              width={decimals ? 70 : 56}
              tickFormatter={(v: number) => format(v)}
            />
            <Tooltip
              cursor={{ fill: colors.cursor, radius: 6 }}
              content={<ChartTip title={title} format={format} />}
            />
            {average > 0 ? (
              <ReferenceLine y={average} stroke={colors.average} strokeDasharray="4 4" />
            ) : null}
            <Bar
              dataKey={dataKey}
              fill={`url(#${gradient})`}
              radius={[6, 6, 2, 2]}
              maxBarSize={22}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {average > 0 ? (
        <p className="chart-legend">
          <span className="legend-dash" aria-hidden="true" /> Daily average {format(average)}
        </p>
      ) : null}
    </Panel>
  );
}

/** A round badge with the first letter of an email, its color picked from the email. */
export function Avatar({ email, size = 40 }: { email: string; size?: number }) {
  const tones: Tone[] = ['green', 'harvest', 'mint', 'amber'];
  const hash = [...email].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  return (
    <span
      className={`avatar tone-${tones[hash % tones.length]}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      aria-hidden="true"
    >
      {(email.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}

/** A small rounded label: "Owner", "Confirmed", "Locked". */
export function Badge({
  tone = 'mint',
  icon,
  children,
}: {
  tone?: Tone;
  icon?: IconName;
  children: ReactNode;
}) {
  return (
    <span className={`badge tone-${tone}`}>
      {icon ? <Icon name={icon} size={14} /> : null}
      {children}
    </span>
  );
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", "Dec 20". */
export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return '';
  const minutes = Math.round((now - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export interface Ask {
  /** warning: something didn't work (one OK button, amber icon). */
  tone: 'question' | 'danger' | 'warning';
  icon: IconName;
  title: string;
  message: string;
  confirmLabel: string;
  /** For deleting: the text to type again before the red button works. */
  typeToConfirm?: string;
  /** Only the main button (an FYI, like an action that didn't work): no Cancel. */
  notice?: boolean;
}

/**
 * The app's popup, on the web: a centered white card with a round icon, title, message and
 * stacked buttons. A native <dialog>, so focus stays inside and Escape cancels.
 */
export function ConfirmDialog({
  ask,
  onConfirm,
  onCancel,
}: {
  ask: Ask | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState('');
  const [missing, setMissing] = useState(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (ask && !dialog.open) {
      setTyped('');
      setMissing(false);
      dialog.showModal();
    } else if (!ask && dialog.open) {
      dialog.close();
    }
  }, [ask]);

  function confirm() {
    if (ask?.typeToConfirm && typed.trim().toLowerCase() !== ask.typeToConfirm.toLowerCase()) {
      setMissing(true);
      return;
    }
    onConfirm();
  }

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onCancel();
      }}
    >
      {ask ? (
        <form
          className="dialog-body"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            confirm();
          }}
        >
          <span className={`dialog-icon ${ask.tone}`}>
            <Icon name={ask.icon} size={26} />
          </span>
          <h2 id={titleId}>{ask.title}</h2>
          <p>{ask.message}</p>
          {ask.typeToConfirm ? (
            <label className="field">
              <span>
                Type <strong>{ask.typeToConfirm}</strong> to confirm
              </span>
              <input
                type="email"
                value={typed}
                autoFocus
                autoComplete="off"
                onChange={(e) => {
                  setTyped(e.target.value);
                  setMissing(false);
                }}
                aria-invalid={missing}
              />
              {missing ? (
                <span className="field-error" role="alert">
                  Type their email exactly as shown.
                </span>
              ) : null}
            </label>
          ) : null}
          <div className="dialog-buttons">
            <button
              type="submit"
              className={`btn ${ask.tone === 'danger' ? 'danger-fill' : 'primary'}`}
              autoFocus={!ask.typeToConfirm}
            >
              {ask.confirmLabel}
            </button>
            {ask.notice ? null : (
              <button type="button" className="btn secondary" onClick={onCancel}>
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : null}
    </dialog>
  );
}

/**
 * When an action doesn't work: the reason in the dashboard's own popup (amber icon, one OK),
 * not a toast that slides away (Josue's request). Render `view` once on the page.
 */
export function useProblem() {
  const [problem, setProblem] = useState<Ask | null>(null);
  const view = (
    <ConfirmDialog
      ask={problem}
      onCancel={() => setProblem(null)}
      onConfirm={() => setProblem(null)}
    />
  );
  return {
    show: (message: string) =>
      setProblem({
        tone: 'warning',
        icon: 'alert',
        title: 'That didn’t work',
        message,
        confirmLabel: 'OK',
        notice: true,
      }),
    view,
  };
}

/** A short message that slides in at the bottom and leaves on its own after 5 seconds. */
export function useToast() {
  const [toast, setToast] = useState<{ text: string; tone: 'done' | 'info'; key: number } | null>(
    null,
  );
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const view = toast ? (
    <div key={toast.key} className={`toast ${toast.tone}`} role="status">
      <Icon name={toast.tone === 'done' ? 'check' : 'alert'} size={20} />
      <span>{toast.text}</span>
      <button type="button" className="icon-btn" aria-label="Close" onClick={() => setToast(null)}>
        <Icon name="x" size={16} />
      </button>
    </div>
  ) : null;
  return {
    show: (text: string, tone: 'done' | 'info' = 'done') =>
      setToast({ text, tone, key: Date.now() }),
    view,
  };
}

/** "81%", or "under 1%" for a small share that isn't zero. */
export function percent(part: number, whole: number): string {
  if (!whole) return '0%';
  const value = Math.round((part / whole) * 100);
  return value === 0 && part > 0 ? 'under 1%' : `${value}%`;
}

/** The side menu's "Dark mode" row: a switch, with the moon or sun. */
export function ThemeSwitch({ folded }: { folded: boolean }) {
  const dark = useTheme() === 'dark';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      className="side-item theme-switch"
      data-tip={dark ? 'Dark mode on' : 'Dark mode off'}
      aria-label={folded ? 'Dark mode' : undefined}
      title="Dark mode"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      <Icon name={dark ? 'moon' : 'sun'} />
      <span className="side-label">Dark mode</span>
      <span className="switch" aria-hidden="true" />
    </button>
  );
}

/** A round sun or moon button (the log in page, which has no side menu). */
export function ThemeButton({ className = '' }: { className?: string }) {
  const dark = useTheme() === 'dark';
  return (
    <button
      type="button"
      className={`icon-btn ${className}`}
      aria-label={dark ? 'Use light mode' : 'Use dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  );
}

/** How many rows a list shows at first, and how many more each "View more" adds. */
export const PAGE_STEP = 10;

/**
 * Any list on the dashboard: the first 10, "View more" adds 10 below, and "See all" opens a page
 * with every row (kept in the address as ?all=<id>, so the browser's Back closes it too).
 * `render` draws the rows it's given, the same way for the card and the full page.
 */
export function Paged<T>({
  id,
  title,
  items,
  render,
}: {
  id: string;
  title: string;
  items: T[];
  render: (shown: T[]) => ReactNode;
}) {
  const [count, setCount] = useState(PAGE_STEP);
  const [params, setParams] = useSearchParams();
  const allOpen = params.get('all') === id;
  // A list that changes size (a filter, a tab, a reload) starts again at 10.
  useEffect(() => setCount(PAGE_STEP), [items.length]);

  function setAll(open: boolean) {
    const next = new URLSearchParams(params);
    if (open) next.set('all', id);
    else next.delete('all');
    setParams(next, { replace: !open });
  }

  const left = items.length - count;
  return (
    <>
      {render(items.slice(0, count))}
      {items.length > PAGE_STEP ? (
        <div className="view-more">
          {left > 0 ? (
            <button
              type="button"
              className="btn secondary small"
              onClick={() => setCount((c) => c + PAGE_STEP)}
            >
              <Icon name="chevronDown" size={16} /> View more ({Math.min(left, PAGE_STEP)} of{' '}
              {left.toLocaleString('en-US')} more)
            </button>
          ) : null}
          <button type="button" className="btn ghost small" onClick={() => setAll(true)}>
            See all {items.length.toLocaleString('en-US')}
          </button>
        </div>
      ) : null}
      {allOpen ? (
        <AllPage title={title} count={items.length} onClose={() => setAll(false)}>
          {render(items)}
        </AllPage>
      ) : null}
    </>
  );
}

/** The "See all" page: every row of one list, over the dashboard, with Back on top. */
function AllPage({
  title,
  count,
  onClose,
  children,
}: {
  title: string;
  count: number;
  onClose: () => void;
  children: ReactNode;
}) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  return createPortal(
    <div className="all-page" role="dialog" aria-modal="true" aria-label={title}>
      <div className="all-page-inner">
        <header className="all-page-head">
          <button ref={back} type="button" className="btn secondary small" onClick={onClose}>
            <Icon name="chevronLeft" size={16} /> Back
          </button>
          <h1>{title}</h1>
          <span className="all-page-count">{count.toLocaleString('en-US')} in all</span>
        </header>
        <div className="card panel">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

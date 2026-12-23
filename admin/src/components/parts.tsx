import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { call, errorText } from '../firebase';
import type { Count } from '../types';

/** Loads one admin function's answer: undefined while loading, with the error and Reload. */
export function useCall<T>(name: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setError('');
    setData(undefined);
    call<T>(name)
      .then(setData)
      .catch((err) => setError(errorText(err)));
  }, [name]);
  useEffect(load, [load]);
  return { data, error, reload: load };
}

/** Loading, an error with Try again, or the page. */
export function Loaded<T>({
  data,
  error,
  reload,
  children,
}: {
  data: T | undefined;
  error: string;
  reload: () => void;
  children: (data: T) => ReactNode;
}) {
  if (error) {
    return (
      <div className="card warn" role="alert">
        <p>{error}</p>
        <button type="button" className="secondary" onClick={reload}>
          Try again
        </button>
      </div>
    );
  }
  if (data === undefined) return <p className="muted">Loading…</p>;
  return <>{children(data)}</>;
}

export function PageTitle({ title, onReload }: { title: string; onReload?: () => void }) {
  return (
    <div className="page-title">
      <h1>{title}</h1>
      {onReload ? (
        <button type="button" className="secondary small" onClick={onReload}>
          Refresh
        </button>
      ) : null}
    </div>
  );
}

/** One big number with its label. */
export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className="card stat">
      <span className="muted">{label}</span>
      <strong className="number">{value}</strong>
      {note ? <span className="muted small-text">{note}</span> : null}
    </div>
  );
}

/** A titled list of counts with bars, biggest first. */
export function CountList({
  title,
  items,
  empty = 'None yet',
}: {
  title: string;
  items: Count[];
  empty?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="card">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="counts">
          {items.map((item) => (
            <li key={item.name}>
              <span>{item.name}</span>
              <span className="number">{item.count}</span>
              <span className="track" aria-hidden="true">
                <span className="fill" style={{ width: `${(item.count / max) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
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

/** A bar per day (the last 30 days), in MonthFin green. */
export function DayChart({
  title,
  data,
  dataKey,
  format = (v) => String(v),
}: {
  title: string;
  data: Record<string, unknown>[];
  dataKey: string;
  format?: (value: number) => string;
}) {
  const total = data.reduce((sum, d) => sum + (Number(d[dataKey]) || 0), 0);
  return (
    <div className="card chart">
      <h2>
        {title} <span className="muted">· {format(total)} in 30 days</span>
      </h2>
      <div className="chart-box" role="img" aria-label={`${title}: ${format(total)} in 30 days`}>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid vertical={false} stroke="#EFEBE3" />
            <XAxis
              dataKey="day"
              tickFormatter={shortDay}
              tick={{ fontSize: 11, fill: '#4A5651' }}
              interval="preserveStartEnd"
              minTickGap={24}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: '#4A5651' }}
              tickFormatter={(v: number) => format(v)}
            />
            <Tooltip
              labelFormatter={(day) => shortDay(String(day))}
              formatter={(v) => [format(Number(v)), title]}
            />
            <Bar dataKey={dataKey} fill="#1F5F4A" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

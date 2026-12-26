import { useMemo, useState } from 'react';

import { Icon } from '../components/icons';
import { Avatar, Badge, Paged, Panel, timeAgo } from '../components/parts';
import { call, errorText } from '../firebase';
import type { UserRow } from '../types';

type Show =
  | 'all'
  | 'unconfirmed'
  | 'onboarding'
  | 'onboarded'
  | 'trial'
  | 'basic'
  | 'pro'
  | 'none'
  | 'paused';
type Order = 'newest' | 'oldest' | 'lastLogin';

const SHOW: { value: Show; label: string; keep: (u: UserRow) => boolean }[] = [
  { value: 'all', label: 'Everyone', keep: () => true },
  { value: 'unconfirmed', label: 'Email not confirmed', keep: (u) => !u.confirmed },
  {
    value: 'onboarding',
    label: 'Onboarding not finished',
    keep: (u) => u.confirmed && !u.onboarded,
  },
  { value: 'onboarded', label: 'Onboarded', keep: (u) => u.onboarded },
  { value: 'trial', label: 'In free trial', keep: (u) => u.plan === 'trial' },
  { value: 'basic', label: 'Essential', keep: (u) => u.plan === 'basic' },
  { value: 'pro', label: 'MonthFin Pro', keep: (u) => u.plan === 'single' || u.plan === 'couple' },
  { value: 'none', label: 'No plan', keep: (u) => u.plan === null },
  { value: 'paused', label: 'Paused', keep: (u) => u.paused },
];

const ORDERS: Record<Order, { label: string; compare: (a: UserRow, b: UserRow) => number }> = {
  newest: {
    label: 'Newest first',
    compare: (a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
  },
  oldest: {
    label: 'Oldest first',
    compare: (a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''),
  },
  lastLogin: {
    label: 'Last login',
    compare: (a, b) => (b.lastLogin ?? '').localeCompare(a.lastLogin ?? ''),
  },
};

/**
 * Support's "All people": everyone who has an account, loaded when asked for, with filters.
 * Account status only; tapping a person opens them in Support like a search.
 */
export function AllPeople({ onOpen }: { onOpen: (email: string) => void }) {
  const [users, setUsers] = useState<UserRow[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [order, setOrder] = useState<Order>('newest');

  async function load() {
    setLoading(true);
    setError('');
    try {
      setUsers((await call<{ users: UserRow[] }>('adminListUsers')).users);
    } catch (err) {
      setError(errorText(err));
    }
    setLoading(false);
  }

  const shown = useMemo(() => {
    if (!users) return [];
    const needle = text.trim().toLowerCase();
    const keep = SHOW.find((s) => s.value === show)?.keep ?? (() => true);
    return users
      .filter((u) => keep(u) && (!needle || u.email.toLowerCase().includes(needle)))
      .sort(ORDERS[order].compare);
  }, [users, text, show, order]);

  return (
    <Panel
      icon="users"
      title="All people"
      aside={
        users ? (
          <button
            type="button"
            className={`btn ghost small${loading ? ' spinning' : ''}`}
            onClick={() => void load()}
            disabled={loading}
          >
            <Icon name="refresh" size={16} /> Refresh
          </button>
        ) : undefined
      }
    >
      {users === undefined ? (
        <div className="empty-state inline">
          <span className="empty-icon">
            <Icon name="users" size={24} />
          </span>
          <p>See everyone with an account, with filters. Account status only, never budgets.</p>
          <button
            type="button"
            className="btn secondary"
            onClick={() => void load()}
            disabled={loading}
          >
            {loading ? <span className="spinner small" aria-hidden="true" /> : null}
            {loading ? 'Loading' : 'Show everyone'}
          </button>
          {error ? (
            <p className="form-error" role="alert">
              <Icon name="alert" size={16} /> {error}
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div className="people-filters" role="search">
            <label className="field grow">
              <span>Email contains</span>
              <span className="input-wrap">
                <Icon name="search" size={18} />
                <input
                  type="search"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="name or gmail.com"
                />
              </span>
            </label>
            <label className="field">
              <span>Show</span>
              <select value={show} onChange={(e) => setShow(e.target.value as Show)}>
                {SHOW.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label} ({users.filter(s.keep).length})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Order</span>
              <select value={order} onChange={(e) => setOrder(e.target.value as Order)}>
                {(Object.keys(ORDERS) as Order[]).map((key) => (
                  <option key={key} value={key}>
                    {ORDERS[key].label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {shown.length === 0 ? (
            <p className="empty">Nobody matches these filters.</p>
          ) : (
            <Paged
              id="people"
              title="All people"
              items={shown}
              render={(rows) => (
                <ul className="people-list">
                  {rows.map((u) => (
                    <li key={u.uid}>
                      <button
                        type="button"
                        className="person-row"
                        onClick={() => onOpen(u.email)}
                        disabled={!u.email}
                        aria-label={`Open ${u.email || 'this account'} in Support`}
                      >
                        <Avatar email={u.email || '?'} size={36} />
                        <span className="person-text">
                          <strong>{u.email || 'No email (Apple private relay?)'}</strong>
                          <span>
                            Joined {timeAgo(u.createdAt) || 'date unknown'} · Last login{' '}
                            {u.lastLogin ? timeAgo(u.lastLogin) : 'never'}
                            {u.language ? ` · ${u.language}` : ''}
                          </span>
                        </span>
                        <span className="badges">
                          {!u.confirmed ? <Badge tone="amber">Not confirmed</Badge> : null}
                          {u.confirmed && !u.onboarded ? (
                            <Badge tone="harvest">Onboarding</Badge>
                          ) : null}
                          {u.plan ? (
                            <Badge tone="green">
                              {u.plan === 'trial'
                                ? 'Trial'
                                : u.plan === 'basic'
                                  ? 'Essential'
                                  : 'Pro'}
                            </Badge>
                          ) : null}
                          {u.paused ? <Badge tone="red">Paused</Badge> : null}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            />
          )}
        </>
      )}
    </Panel>
  );
}

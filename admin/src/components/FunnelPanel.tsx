import type { CSSProperties } from 'react';

import type { Funnel } from '../types';
import { Icon } from './icons';
import { Loaded, Paged, Panel, percent, shortDay, useCall } from './parts';

const n = (value: number) => value.toLocaleString('en-US');

const COLUMNS: { key: 'confirmed' | 'onboarded' | 'logged' | 'active'; label: string }[] = [
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'onboarded', label: 'Onboarded' },
  { key: 'logged', label: 'Logged' },
  { key: 'active', label: 'Active now' },
];

/** Where people drop off between signing up and logging every week, and by sign-up week. */
export function FunnelPanel() {
  const { data, error, reload } = useCall<Funnel>('adminFunnel');
  return (
    <Loaded data={data} error={error} reload={reload} stats={0}>
      {(f) => {
        const top = Math.max(1, f.steps[0]?.count ?? 0);
        return (
          <div className="grid two funnel-grid">
            <Panel
              icon="activity"
              title="From sign-up to every week"
              aside={
                f.stillLogging.of
                  ? `${percent(f.stillLogging.count, f.stillLogging.of)} still logging after 4 weeks`
                  : undefined
              }
            >
              <ol className="funnel">
                {f.steps.map((step, i) => {
                  const before = i === 0 ? step.count : f.steps[i - 1].count;
                  return (
                    <li key={step.name}>
                      <span className="funnel-name">{step.name}</span>
                      <span className="funnel-value">
                        <span className="number">{n(step.count)}</span>
                        {i > 0 ? (
                          <span className="count-share">
                            {percent(step.count, before)} of the step before
                          </span>
                        ) : null}
                      </span>
                      <span className="track" aria-hidden="true">
                        <span className="fill" style={{ width: `${(step.count / top) * 100}%` }} />
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="footnote">
                <Icon name="clock" size={14} /> “Active now”: logged something in the last 7 days.
                “Still logging”: signed up 4+ weeks ago and active now ({n(f.stillLogging.count)} of{' '}
                {n(f.stillLogging.of)}).
              </p>
            </Panel>

            <Panel icon="history" title="By sign-up week" aside="Share of that week’s sign-ups">
              <div className="cohort-wrap">
                <Paged
                  id="weeks"
                  title="By sign-up week"
                  items={f.weeks}
                  render={(rows) => (
                    <table className="cohorts">
                      <thead>
                        <tr>
                          <th scope="col">Week of</th>
                          <th scope="col">Signed up</th>
                          {COLUMNS.map((c) => (
                            <th key={c.key} scope="col">
                              {c.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((week) => (
                          <tr key={week.week}>
                            <th scope="row">{shortDay(week.week)}</th>
                            <td className="number">{n(week.signedUp)}</td>
                            {COLUMNS.map((c) => {
                              const share = week.signedUp ? week[c.key] / week.signedUp : 0;
                              return (
                                <td
                                  key={c.key}
                                  className={`heat${share >= 0.5 ? ' strong' : ''}`}
                                  style={{ '--heat': share } as CSSProperties}
                                  title={`${n(week[c.key])} of ${n(week.signedUp)}`}
                                >
                                  {week.signedUp ? percent(week[c.key], week.signedUp) : '–'}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                />
              </div>
            </Panel>
          </div>
        );
      }}
    </Loaded>
  );
}

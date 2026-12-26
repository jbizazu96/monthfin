import { Link } from 'react-router-dom';

import { FunnelPanel } from '../components/FunnelPanel';
import { Icon } from '../components/icons';
import {
  Badge,
  CountList,
  DayChart,
  Loaded,
  PageHeader,
  Panel,
  percent,
  Stat,
  timeAgo,
  useCall,
  Paged,
} from '../components/parts';
import type { JobHealth, Overview } from '../types';

const EMAIL_NAMES: Record<string, string> = {
  verify: 'Confirm email',
  reset: 'Reset password',
  'password-changed': 'Password changed',
  payday: 'Happy payday',
  checkin: 'Month-end check-in',
  wins: 'Wins (kudos)',
  welcome: 'Welcome',
  'member-joined': 'Member joined',
  'account-deleted': 'Account deleted',
  'couple-ended-partner': 'Couple ended (partner)',
  'couple-ended-owner': 'Couple ended (owner)',
  'admin-digest': 'Daily summary (admins)',
  'admin-alert': 'Alerts (admins)',
};

const STATUS: Record<
  JobHealth['status'],
  { label: string; tone: 'mint' | 'amber' | 'red' | 'ink' }
> = {
  ok: { label: 'On time', tone: 'mint' },
  late: { label: 'Late', tone: 'amber' },
  failed: { label: 'Failed', tone: 'red' },
  waiting: { label: 'No run yet', tone: 'ink' },
};

/** Firestore's daily backup, as a health row. */
function backupRow(backup: Overview['backup']): JobHealth {
  const hours = backup?.lastAt ? (Date.now() - Date.parse(backup.lastAt)) / 3_600_000 : null;
  return {
    name: 'backup',
    label: 'Firestore backup',
    schedule: backup ? (backup.on ? 'Every day, kept 7 days' : 'Not turned on') : 'Couldn’t check',
    status:
      !backup || !backup.on ? 'late' : hours === null ? 'waiting' : hours > 36 ? 'late' : 'ok',
    lastRunAt: backup?.lastAt ?? null,
  };
}

/** Each scheduled job: when it last ran and whether it's on time. */
function HealthPanel({ jobs }: { jobs: JobHealth[] }) {
  const bad = jobs.filter((j) => j.status === 'late' || j.status === 'failed').length;
  return (
    <Panel
      icon="gauge"
      title="System health"
      aside={bad ? `${bad} need${bad === 1 ? 's' : ''} a look` : 'All good'}
    >
      <Paged
        id="jobs"
        title="System health"
        items={jobs}
        render={(rows) => (
          <ul className="health">
            {rows.map((job) => {
              const status = STATUS[job.status];
              return (
                <li key={job.name}>
                  <span className={`health-dot tone-${status.tone}`} aria-hidden="true" />
                  <span className="health-name">
                    <strong>{job.label}</strong>
                    <span>
                      {job.schedule}
                      {job.lastRunAt ? ` · last run ${timeAgo(job.lastRunAt)}` : ''}
                    </span>
                  </span>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </li>
              );
            })}
          </ul>
        )}
      />
      <p className="footnote">
        <Icon name="mail" size={14} /> A late or failed job, Coach’s cost over its limit, or many
        failures email the team right away (once a day each). Set it on the Team page.
      </p>
    </Panel>
  );
}
const named = (items: Overview['emailsSent']) =>
  items.map((i) => ({ ...i, name: EMAIL_NAMES[i.name] ?? i.name }));

function greeting(now = new Date()): string {
  const hour = now.getHours();
  const part = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const day = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  return `${part}. Here’s MonthFin on ${day}.`;
}

const share = (part: number, whole: number) => (whole ? part / whole : 0);
const sum = (items: { count: number }[]) => items.reduce((total, i) => total + i.count, 0);
const n = (value: number) => value.toLocaleString('en-US');

/** People, households and emails: counts only. */
export function OverviewPage() {
  const { data, error, loading, updatedAt, reload } = useCall<Overview>('adminOverview');
  return (
    <>
      <PageHeader
        icon="dashboard"
        title="Overview"
        subtitle={greeting()}
        onReload={reload}
        loading={loading}
        updatedAt={updatedAt}
      />
      <Loaded data={data} error={error} reload={reload} stats={5}>
        {(o) => {
          const lastWeek = sum(o.signups.slice(-7));
          const sent = sum(o.emailsSent);
          const failed = sum(o.emailsFailed);
          return (
            <>
              <div className="grid stats">
                <Stat
                  icon="users"
                  label="People"
                  value={n(o.people)}
                  note={`${n(lastWeek)} new in the last 7 days`}
                />
                <Stat
                  icon="userCheck"
                  tone="mint"
                  label="Finished onboarding"
                  value={n(o.onboarded)}
                  progress={share(o.onboarded, o.people)}
                  note={`${percent(o.onboarded, o.people)} of people`}
                />
                <Stat
                  icon="activity"
                  tone="harvest"
                  label="Logged this week"
                  value={n(o.activeThisWeek)}
                  progress={share(o.activeThisWeek, o.onboarded)}
                  note={`${percent(o.activeThisWeek, o.onboarded)} of onboarded people`}
                />
                <Stat
                  icon="inbox"
                  tone={o.waitingEmail ? 'amber' : 'mint'}
                  label="Waiting on “Check your email”"
                  value={n(o.waitingEmail)}
                  note={o.waitingEmail ? 'Support can resend the link' : 'Nobody is stuck'}
                />
                <Stat icon="home" label="Budgets shared by 2" value={n(o.sharedHouseholds)} />
                <Link to="/inbox" className="stat-link">
                  <Stat
                    icon="inbox"
                    tone={o.newFeedback ? 'harvest' : 'mint'}
                    label="Feedback waiting"
                    value={n(o.newFeedback)}
                    note={o.newFeedback ? 'Open the Inbox' : 'All answered'}
                  />
                </Link>
              </div>

              <DayChart icon="userPlus" title="Sign-ups per day" data={o.signups} dataKey="count" />

              <h2 className="section-title">
                Using MonthFin <span>last 30 days, counted from Dec 26, 2026</span>
              </h2>
              <div className="grid charts-two">
                <DayChart
                  icon="activity"
                  title="People who logged something"
                  data={o.activity}
                  dataKey="people"
                />
                <DayChart
                  icon="history"
                  title="Entries logged"
                  data={o.activity}
                  dataKey="entries"
                />
              </div>

              <h2 className="section-title">
                Where people drop off <span>everyone so far</span>
              </h2>
              <FunnelPanel />

              <div className="grid lists">
                <CountList icon="home" title="Households" items={o.households} />
                <CountList icon="globe" title="Language" items={o.languages} tone="harvest" />
                <CountList
                  icon="phone"
                  title="Phones with notifications"
                  items={o.phones}
                  tone="mint"
                />
                <CountList icon="key" title="How they log in" items={o.logins} />
                <CountList icon="cpu" title="App version" items={o.appVersions} tone="mint" />
              </div>

              <HealthPanel jobs={[...o.health, backupRow(o.backup)]} />
              <h2 className="section-title">
                App crashes <span>“Something went wrong” shown, last 30 days</span>
              </h2>
              <div className="grid charts-two">
                <DayChart
                  icon="alert"
                  title="Crashes per day"
                  data={o.crashesPerDay}
                  dataKey="count"
                />
                <CountList
                  icon="phone"
                  title="By phone and version"
                  items={o.crashes}
                  empty="No crashes: nothing went wrong"
                  tone="red"
                />
              </div>
              <p className="footnote">
                <Icon name="mail" size={14} /> 5 crashes in a day email the team. Counted from the
                next app build (older builds don’t report). Only the phone and version: never what
                they were doing.
              </p>
              <div className="grid lists">
                <CountList
                  icon="alert"
                  title="Server errors, last 7 days"
                  items={o.serverErrors}
                  empty="No errors"
                  tone="red"
                />
                <CountList
                  icon="bellOff"
                  title="Reminder emails held back"
                  items={named(o.blocked)}
                  empty="None: no address bounced"
                  tone="ink"
                />
                <CountList
                  icon="bellOff"
                  title="Emails held back: paused"
                  items={named(o.paused)}
                  empty="None paused (App page)"
                  tone="ink"
                />
              </div>

              <h2 className="section-title">
                Emails <span>last 30 days</span>
              </h2>
              <div className="grid stats compact">
                <Stat icon="send" label="Sent" value={n(sent)} />
                <Stat
                  icon="xCircle"
                  tone={failed ? 'red' : 'mint'}
                  label="Failed"
                  value={n(failed)}
                  note={sent + failed ? `${percent(failed, sent + failed)} of tries` : undefined}
                />
                <Stat
                  icon="bellOff"
                  tone="ink"
                  label="Unsubscribed"
                  value={n(sum(o.unsubscribed))}
                />
                <Stat
                  icon="mail"
                  tone={o.bounced ? 'amber' : 'mint'}
                  label="Bounced"
                  value={n(o.bounced)}
                  note="Address doesn’t exist"
                />
                <Stat
                  icon="alert"
                  tone={o.complained ? 'red' : 'mint'}
                  label="Marked as spam"
                  value={n(o.complained)}
                />
              </div>
              <div className="grid lists">
                <CountList icon="send" title="Sent, by email" items={named(o.emailsSent)} />
                <CountList
                  icon="xCircle"
                  title="Failed, by email"
                  items={named(o.emailsFailed)}
                  empty="No failures"
                  tone="red"
                />
                <CountList
                  icon="bellOff"
                  title="Unsubscribed, by email"
                  items={named(o.unsubscribed)}
                  empty="Nobody"
                  tone="ink"
                />
              </div>
            </>
          );
        }}
      </Loaded>
    </>
  );
}

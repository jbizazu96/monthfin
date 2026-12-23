import {
  CountList,
  DayChart,
  Loaded,
  PageHeader,
  percent,
  Stat,
  useCall,
} from '../components/parts';
import type { Overview } from '../types';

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
};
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
              </div>

              <DayChart icon="userPlus" title="Sign-ups per day" data={o.signups} dataKey="count" />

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

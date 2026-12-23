import { CountList, DayChart, Loaded, PageTitle, Stat, useCall } from '../components/parts';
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

/** People, households and emails: counts only. */
export function OverviewPage() {
  const { data, error, reload } = useCall<Overview>('adminOverview');
  return (
    <>
      <PageTitle title="Overview" onReload={reload} />
      <Loaded data={data} error={error} reload={reload}>
        {(o) => (
          <>
            <div className="grid stats">
              <Stat label="People" value={o.people} note="Admins not counted" />
              <Stat
                label="Finished onboarding"
                value={o.onboarded}
                note={o.people ? `${Math.round((o.onboarded / o.people) * 100)}% of people` : ''}
              />
              <Stat label="Waiting on “Check your email”" value={o.waitingEmail} />
              <Stat label="Logged something this week" value={o.activeThisWeek} />
              <Stat label="Budgets shared by 2" value={o.sharedHouseholds} />
            </div>
            <DayChart title="Sign-ups per day" data={o.signups} dataKey="count" />
            <div className="grid lists">
              <CountList title="Households" items={o.households} />
              <CountList title="Language" items={o.languages} />
              <CountList title="Phones (with notifications on)" items={o.phones} />
              <CountList title="How they log in" items={o.logins} />
            </div>
            <h2 className="section">Emails, last 30 days</h2>
            <div className="grid lists">
              <CountList title="Sent" items={named(o.emailsSent)} />
              <CountList title="Failed" items={named(o.emailsFailed)} empty="No failures" />
              <CountList title="Unsubscribed" items={named(o.unsubscribed)} empty="Nobody" />
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}

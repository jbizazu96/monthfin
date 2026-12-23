// What the admin Cloud Functions return (functions/src/index.ts, "Admin dashboard").
// Counts and account status only: never anyone's money.

export type Role = 'owner' | 'support';

export interface Me {
  email: string;
  role: Role;
  /** This login used the authenticator app code. */
  twoStep: boolean;
  /** An authenticator app is set up. */
  enrolled: boolean;
  /** Setting one up needs a confirmed email. */
  emailConfirmed: boolean;
}

export type JobStatus = 'ok' | 'late' | 'failed' | 'waiting';

export interface JobHealth {
  name: string;
  label: string;
  schedule: string;
  status: JobStatus;
  lastRunAt: string | null;
}

export interface Count {
  name: string;
  count: number;
}

export interface Overview {
  people: number;
  signups: { day: string; count: number }[];
  waitingEmail: number;
  onboarded: number;
  activeThisWeek: number;
  logins: Count[];
  languages: Count[];
  phones: Count[];
  appVersions: Count[];
  households: Count[];
  sharedHouseholds: number;
  emailsSent: Count[];
  emailsFailed: Count[];
  unsubscribed: Count[];
  health: JobHealth[];
}

export interface FunnelWeek {
  /** The Monday the week starts (UTC). */
  week: string;
  signedUp: number;
  confirmed: number;
  onboarded: number;
  logged: number;
  active: number;
}

export interface Funnel {
  steps: Count[];
  /** Signed up 4+ weeks ago and logged in the last 7 days. */
  stillLogging: { of: number; count: number };
  weeks: FunnelWeek[];
}

export interface CoachStats {
  perDay: {
    day: string;
    questions: number;
    failures: number;
    retries: number;
    cost: number;
    byModel: Record<string, number>;
  }[];
  questions: number;
  failures: number;
  cost: number;
  agreed: number;
  askedEver: number;
  stopped: number;
  atDailyLimit: number;
  dailyLimit: number;
}

export type FoundUser =
  | { found: false }
  | {
      found: true;
      uid: string;
      email: string;
      emailConfirmed: boolean;
      logins: string[];
      createdAt: string;
      lastLogin: string | null;
      disabled: boolean;
      isAdmin: boolean;
      onboarded: boolean;
      language: string;
      device: { app: string; phone: string } | null;
      household: { type: string; people: number; isOwner: boolean } | null;
      removedFromHousehold: boolean;
      plan: { plan: string; billing: string; expiresOn: string; willRenew: boolean } | null;
      coach: {
        agreed: boolean;
        freeUsed: number;
        freeMonth: string | null;
        today: string | null;
        todayCount: number;
      };
      joinLocked: boolean;
    };

export type Action =
  | 'sendVerify'
  | 'sendReset'
  | 'clearJoinLock'
  | 'disable'
  | 'enable'
  | 'deleteAccount'
  | 'resetTwoStep';

export interface Team {
  team: {
    uid: string;
    email: string;
    role: Role | 'none';
    twoStep: boolean;
    lastLogin: string | null;
  }[];
  log: {
    at: string | null;
    byEmail: string;
    action: Action | 'costLimit';
    email: string;
    result: string;
  }[];
  logins: { at: string | null; email: string; browser: string }[];
  settings: { digest: boolean; coachCostLimit: number };
}

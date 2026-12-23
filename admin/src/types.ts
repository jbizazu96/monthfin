// What the admin Cloud Functions return (functions/src/index.ts, "Admin dashboard").
// Counts and account status only: never anyone's money.

export type Role = 'owner' | 'support';

export interface Me {
  email: string;
  role: Role;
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
  households: Count[];
  sharedHouseholds: number;
  emailsSent: Count[];
  emailsFailed: Count[];
  unsubscribed: Count[];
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

export type Action = 'sendVerify' | 'sendReset' | 'clearJoinLock' | 'deleteAccount';

export interface Team {
  team: { uid: string; email: string; role: Role | 'none' }[];
  log: { at: string | null; byEmail: string; action: Action; email: string; result: string }[];
}

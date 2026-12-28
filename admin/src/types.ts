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
  /** Firestore's daily backups; null when they couldn't be checked. */
  backup: { on: boolean; lastAt: string | null } | null;
  /** Unexpected server errors over the last 7 days, by function. */
  serverErrors: Count[];
  bounced: number;
  complained: number;
  /** Reminder emails not sent because the address bounced or marked us as spam. */
  blocked: Count[];
  newFeedback: number;
  /** Reminder emails held back because the kind is paused (App page). */
  paused: Count[];
  /** Entries logged and people who logged, per day (counted from Dec 26, 2026). */
  activity: { day: string; entries: number; people: number }[];
  /** "Something went wrong" shown in the app, per day and by phone and version. */
  crashesPerDay: { day: string; count: number }[];
  crashes: Count[];
}

export type FeedbackKind = 'problem' | 'idea' | 'other';

export interface FeedbackItem {
  id: string;
  kind: FeedbackKind;
  text: string;
  status: 'new' | 'done';
  createdAt: string | null;
  email: string;
  language: string;
  device: { app: string; phone: string } | null;
  /** Answers sent from the dashboard (adminReplyFeedback), oldest first. */
  replies: { text: string; at: string | null; byEmail: string }[];
}

export interface Inbox {
  items: FeedbackItem[];
  newCount: number;
}

export interface CoachSettings {
  on: boolean;
  dailyLimit: number;
  /** MonthFin Essential's Coach questions: how many, and whether they come back each month or day. */
  freeLimit: number;
  freePeriod: 'month' | 'day';
  /** MonthFin Pro's Coach questions a month (each partner on Couple). */
  proLimit: number;
  notes: string;
  /** Coach's Claude model for MonthFin Essential and for MonthFin Pro. */
  freeModel: string;
  proModel: string;
}

/** A Claude model Coach can use: dollars per million tokens. */
export interface CoachModel {
  id: string;
  name: string;
  input: number;
  output: number;
  cacheRead: number;
  /** Thinks before every answer (slower, more output tokens). */
  alwaysThinks: boolean;
  note: string;
}

export type PausableEmail = 'payday' | 'checkin' | 'wins' | 'welcome' | 'member-joined';

export type FeatureKey =
  | 'bigPurchase'
  | 'debtPlan'
  | 'loanCalculator'
  | 'payCalculator'
  | 'billHints'
  | 'paydayPopup'
  | 'yearReview'
  | 'monthReport'
  | 'storeReview'
  | 'tour';

export interface AppConfig {
  minVersion: string | null;
  notice: { en: string; fr: string; tone: 'info' | 'warning' } | null;
  coach: CoachSettings;
  notesMax: number;
  features: Record<FeatureKey, boolean>;
  /** Email kinds stopped for everyone. */
  emails: Record<PausableEmail, boolean>;
  models: CoachModel[];
}

/** "Try a question" on the App page: Coach's answer on a made-up household. */
export interface CoachTry {
  answer: string;
  chart: { kind: 'bar' | 'pie'; title: string; bars: unknown[] } | null;
  link: { title: string } | null;
  /** The model that answered ("Haiku 5.5"). */
  model?: string;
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
      plan: {
        plan: string;
        billing: string;
        expiresOn: string;
        willRenew: boolean;
        /** Given by the team from Support, not bought. */
        given: boolean;
        /** In the store's 2-week free trial. */
        trial: boolean;
        /** A store test purchase (TestFlight): no money. */
        sandbox: boolean;
      } | null;
      /** Their last emails, newest first (kept from Dec 26, 2026). */
      emails: { kind: string; at: string; result: 'sent' | 'failed' | 'blocked' | 'paused' }[];
      coach: {
        agreed: boolean;
        freeUsed: number;
        freeMonth: string | null;
        today: string | null;
        todayCount: number;
      };
      joinLocked: boolean;
      emailBlock: { reason: 'bounced' | 'complained'; at: string | null } | null;
      feedback: number;
    };

export type Action =
  | 'sendVerify'
  | 'sendReset'
  | 'clearJoinLock'
  | 'disable'
  | 'enable'
  | 'deleteAccount'
  | 'resetTwoStep'
  | 'clearEmailBlock'
  | 'resetCoachFree'
  | 'signOutEverywhere'
  | 'givePro'
  | 'takeBackPro';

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
    action:
      | Action
      | 'costLimit'
      | 'feedback'
      | 'feedbackReply'
      | 'appConfig'
      | 'coachSettings'
      | 'features'
      | 'emails'
      | 'access';
    email: string;
    result: string;
  }[];
  logins: { at: string | null; email: string; browser: string }[];
  settings: { digest: boolean; coachCostLimit: number };
}

export interface SubscriptionStats {
  overview: {
    active: number;
    /** MonthFin Essential (one person, no Pro). */
    basic: number;
    single: number;
    couple: number;
    monthly: number;
    yearly: number;
    renewing: number;
    cancelled: number;
    endingSoon: number;
    endedRecently: number;
    monthlyRevenueCents: number;
    tests: number;
    /** Plans the team gave that are still running. */
    given: number;
    /** In the 2-week free trial (counted in active, not in revenue). */
    trials: number;
  };
  perDay: {
    day: string;
    started: number;
    renewed: number;
    cancelled: number;
    ended: number;
    billingIssues: number;
    tests: number;
  }[];
  started: number;
  renewed: number;
  cancelled: number;
  ended: number;
  billingIssues: number;
}

/** One person in Support's "All people" list (adminListUsers): account status only. */
export interface UserRow {
  uid: string;
  email: string;
  createdAt: string | null;
  lastLogin: string | null;
  confirmed: boolean;
  onboarded: boolean;
  paused: boolean;
  /** Their own plan today; trial = in the store's free trial. */
  plan: 'trial' | 'basic' | 'single' | 'couple' | null;
  language: 'English' | 'French' | null;
}

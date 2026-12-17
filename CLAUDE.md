# MonthFin: instructions for Claude Code

MonthFin is a mobile money app for families (iOS and Android). People type in their own expenses, income, debts, debt payments and savings; there is **no bank connection, ever**. The app does the math (money left this month, spending by category, debt left, savings) and builds a monthly habit: log quickly, check in at month end, plan next month.

Owner: Josue (new to React Native and Expo; explain non-obvious choices briefly in PR descriptions or comments, and prefer simple, conventional code over clever code).

Website: monthfin.com (later). App domain: monthfin.app. Bundle ID / package: `app.monthfin`.

Design source: `design/` folder (MonthFin-mockups.pdf and one PNG per mockup page, `page-NN-<screens>.png`; each page holds 2-4 screens). When building a screen, open its page and match it.

---

## Stack

| Area | Choice | Notes |
| --- | --- | --- |
| Framework | Expo (SDK 58+), React Native, TypeScript (strict) | Use `npx expo install` to add packages so versions match the SDK |
| Navigation | Expo Router (file-based) | Tabs: Home, Activity, Profile. Modals for Quick add and flows |
| Auth | `@react-native-firebase/auth` | Email/password first; Apple and Google sign-in later |
| Database | `@react-native-firebase/firestore` | Native offline cache is the local store. No SQLite |
| State | React Context for session/household; Firestore listeners (`onSnapshot`) for data via small hooks | Add Zustand only if Context becomes painful |
| Forms | Controlled inputs + `zod` for validation | |
| Charts | `victory-native` (Skia) | Bar: income vs spending. Line: debt and savings balance |
| Notifications | `expo-notifications` (local, scheduled on device) | Daily nudge, bill due, month-end check-in, over-budget heads-up. Quiet hours move them to the end of the quiet window |
| Push | `@react-native-firebase/messaging` | Only "partner activity" (someone else logs a big expense). Sent by the `notifyPartner` function; never includes amounts or categories. iOS needs an APNs key in Firebase (paid Apple Developer account) |
| Files and sharing | `expo-file-system`, `expo-sharing` | CSV export: write to the cache folder, open the share sheet |
| Server code | Cloud Functions v2 in `functions/` (Node 22, TypeScript) | Callable: `createInvite`, `joinHousehold`, `deleteAccount`. Trigger: `notifyPartner` (on new entries). Called with `fetch` from `src/lib/firebase/functions.ts` |
| Dates | `date-fns` | Months are `YYYY-MM` strings in the household's local time |
| Fonts | `@expo-google-fonts/space-grotesk`, `@expo-google-fonts/inter` | |
| Icons | `lucide-react-native` (stroke icons, 2px) | No emoji in UI |
| Tests | Jest + `@testing-library/react-native` | Required for everything in `src/lib/money/` |
| Builds | Local `npx expo run:ios` / `run:android`; EAS for device and store builds | Expo Go does NOT work (native Firebase) |

Do not add: Redux, a UI kit (NativeBase, Tamagui, Paper), Plaid or any bank link, analytics SDKs, or a backend server. Ask before adding any dependency not listed here.

## Commands

```sh
npx expo start                 # dev server; press i / a
npx expo run:ios               # rebuild iOS dev build (after native changes)
npx expo run:android           # rebuild Android dev build
npx expo prebuild --clean      # regenerate ios/ and android/ (they are gitignored)
npx tsc --noEmit               # type check
npx jest                       # tests
npx expo-doctor                # dependency health
```

Never edit files inside `ios/` or `android/` by hand. Native config goes in `app.json` / config plugins.

---

## Folder structure

```
app/                         # Expo Router routes only (thin; render screens from src/)
  _layout.tsx                # fonts, providers, auth gate
  (auth)/welcome.tsx, sign-up.tsx, join.tsx
  (onboarding)/household.tsx, income.tsx, debts.tsx, budget.tsx, goal.tsx, reminders.tsx, ready.tsx
  (tabs)/_layout.tsx, index.tsx (Home), activity.tsx, profile.tsx
  add.tsx                    # Quick add (modal)
  checkin/recap.tsx, plan.tsx, done.tsx
  debts/[id].tsx, debts/[id]/pay.tsx
  goals/index.tsx, goals/[id]/deposit.tsx
  bills/index.tsx, bills/new.tsx
  category/[id].tsx, entry/[id].tsx
  settings/categories.tsx, settings/reminders.tsx, settings/invite.tsx
src/
  components/                # shared UI (Button, Card, Money, ProgressBar, ListRow, Chip, AmountPad, TabBar, Fab)
  features/<feature>/        # screen components + hooks per feature: home, activity, add, checkin, debts, goals, bills, budget, onboarding, profile
  lib/firebase/              # firestore paths, converters, typed hooks (useMonth, useEntries...)
  lib/money/                 # pure calculation functions + tests (no React, no Firebase)
  lib/notifications/
  theme/                     # tokens.ts (colors, type, spacing, radius), fonts
  types/                     # shared TypeScript types matching the data model
design/                      # mockup PDF + PNGs (reference only)
```

If the template put routes in `src/app/`, keep that location and adapt the paths above.

---

## Design system (from the mockups)

Tone: warm, calm, encouraging. Over budget is **amber, never red**: a nudge, not a scolding. Wins get a small celebration.

Exception (Josue's choice): money that goes **below zero** uses `overRed` with a "-": the shortfall on the onboarding Ready page, and negative "money left" on Home. Category over-budget and late bills stay amber.

```ts
// src/theme/tokens.ts
export const colors = {
  evergreen: '#1F5F4A',   // brand, primary buttons, on-track
  evergreenDark: '#174A39',
  evergreen700: '#2A6E57', // chips on green backgrounds
  harvest: '#F2B544',     // progress, highlights, celebration CTA
  amberInk: '#A35F00',    // over-budget TEXT (passes contrast)
  amberBar: '#C9861A',    // over-budget bar fill
  amberWash: '#FFF3D6',   // warning backgrounds
  ink: '#1C2421',         // main text
  inkMuted: '#4A5651',    // secondary text
  linen: '#F7F5F0',       // app background
  card: '#FFFFFF',
  border: '#E6E1D6',
  divider: '#EFEBE3',
  track: '#ECE8DF',       // empty progress tracks, segmented control bg
  mintWash: '#E4EFE9',    // savings, selected states, info boxes
  onGreenMuted: '#CFE3DA',
  overRed: '#FF8A80',     // below-zero money, ONLY on evergreen backgrounds (too light for linen/white)
};
// Also: categoryColors (8 bg/fg pairs, each 4.5:1) for category icons; see src/theme/tokens.ts.
export const radius = { sm: 10, md: 14, lg: 16, xl: 20, xxl: 24, button: 18, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 }; // screen side padding 20-24
export const type = {
  display: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 44, letterSpacing: -1 }, // hero money
  h1: { fontFamily: 'SpaceGrotesk_600SemiBold', fontSize: 30, letterSpacing: -0.5 },
  h2: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  body: { fontFamily: 'Inter_400Regular', fontSize: 15 },
  bodyStrong: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  caption: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
};
```

Rules:
- Money amounts use Space Grotesk; everything else Inter. Use tabular figures where amounts line up.
- Primary button: evergreen fill, white text, height 56, radius 18. Secondary: white with evergreen 1px border. Celebration CTA: harvest fill, ink text.
- Cards: white, 1px `border`, radius 16, padding 14-16. Lists inside cards use `divider` lines.
- Floating + button (Fab): 60x60, radius 20, evergreen, bottom-right above the tab bar, on every tab.
- Touch targets at least 44x44. Text contrast at least 4.5:1 (use `amberInk`, not `harvest`, for text).
- Support Dynamic Type sensibly; never let text be cut off. Respect safe areas.
- Logo: rounded square evergreen, white calendar outline, harvest line climbing inside.

## Screens (see design/ PNGs, numbered in flow order)

1 Brand · 2-10 Onboarding (Welcome, Create account, Who it's for, Income [step 1], Debts [2], Budget [3], First goal [4], Reminders, All set) · 11 Home · 12 Quick add · 13 Activity · 14 Profile · 15-17 Monthly check-in · 18-20 Debt flow · 21-23 Goals · 24-25 Bills · 26-27 Category and entry · 28-29 Invite and join · 30-31 Settings.

---

## Data model (Firestore)

All money is **integer cents** (`amountCents: number`). Never store floats for money. Currency is USD only for now.

```
users/{uid}                         { name, email, householdId, createdAt }
households/{hid}                    { name, ownerId, memberIds: string[], members: {uid: {name, role}}, currency: 'USD', createdAt }
households/{hid}/categories/{id}    { name, kind: 'expense'|'income', icon, order, quick: boolean, archived }
households/{hid}/budgets/{YYYY-MM}  { plannedCents: { [categoryId]: number } }
households/{hid}/accounts/{id}      { name, type: 'debt'|'credit_card'|'savings', openingBalanceCents, openedOn, interestRate?, minPaymentCents? }
households/{hid}/entries/{id}       { type, amountCents, date: 'YYYY-MM-DD', month: 'YYYY-MM', categoryId?, accountId?, memberId, note?, createdAt, updatedAt }
households/{hid}/recurring/{id}     { template: Entry fields, frequency: 'weekly'|'biweekly'|'monthly'|'yearly', dueDay?, nextDate, remind: boolean }
households/{hid}/goals/{id}         { name, type: 'save'|'pay_off', targetCents, targetDate, accountId? }
households/{hid}/months/{YYYY-MM}   { incomeCents, spentCents, savedCents, debtPaidCents, newDebtCents, byCategory: {[id]: cents}, entryCount }
households/{hid}/invites/{code}     { householdId, createdBy, expiresAt }   # a copy for members; the function uses the top-level one
invites/{code}                      { householdId, createdBy, expiresAt }   # lookup by code; functions only
users/{uid}/private/streak          { current, best, lastLoggedOn }
users/{uid}/private/reminders       { daily, dailyHour, dailyMinute, bills, checkin, paydays, budgetAlerts, partner, partnerMinCents, quiet, quietStartHour, quietEndHour, timeZone }
users/{uid}/private/alerts          { month, levels: {[categoryId]: 'near'|'over'} }   # heads-ups already sent
users/{uid}/pushTokens/{fcmToken}   { platform, updatedAt }
```

Entry `type`: `expense | income | debt_payment | savings_deposit | savings_withdrawal | new_debt | adjustment`.

**Month summary rule:** every create, edit or delete of an entry must update `months/{YYYY-MM}` in the **same batched write** using `FieldValue.increment` (for an edit: subtract the old values, add the new; if the month changed, touch both months). Home and Activity read the month doc, not all entries. Keep this logic in one place: `src/lib/firebase/entries.ts`.

Account balances: computed from `openingBalanceCents` plus that account's entries (fine at this scale). If it gets slow, add a `balanceCents` field maintained the same way as the month doc.

### Firestore security rules

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function signedIn() { return request.auth != null; }
    function isMember(hid) {
      return signedIn() && request.auth.uid in get(/databases/$(db)/documents/households/$(hid)).data.memberIds;
    }
    match /users/{uid}/{document=**} {
      allow read, write: if signedIn() && request.auth.uid == uid;
    }
    match /households/{hid} {
      allow create: if signedIn() && request.resource.data.ownerId == request.auth.uid
                    && request.resource.data.memberIds == [request.auth.uid];
      allow read, update: if isMember(hid);
      match /{sub=**} {
        allow read, write: if isMember(hid);
      }
    }
  }
}
```

Joining a household (adding a uid to `memberIds` with an invite code) must not be possible for non-members under these rules. **Done:** a callable Cloud Function (Blaze plan) checks the invite code and adds the member server-side.

Invite codes: 6 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no 0/O/1/I/L), shown as `MF-7KQ2PX`, valid 48 hours, max 8 members. The partner creates an account, then taps "I have an invite code" on "Who is this budget for?".

Cloud Functions (`functions/`): pure rules in `functions/src/logic.ts` with `node:test` tests (`npm --prefix functions test` after `npm --prefix functions run build`). Deploy with `firebase deploy --only functions --project monthfin`. The app's Jest ignores `functions/`.

---

## Calculations (src/lib/money/, pure functions, 100% tested)

- `income = sum(income)` for the month.
- `spending = sum(expense) + sum(debt_payment)` (debt payments are cash out).
- `moneyLeft = income - spending - savings_deposit + savings_withdrawal`.
- `new_debt` (a loan received) raises that debt and is **not income**.
- `savings_deposit` is **not spending**; it moves money to savings.
- Per category: `actual - planned`; over budget when > 0; heads-up at 80%.
- `debtBalance(account) = opening + new_debt - debt_payment ± adjustment`; `totalDebt` = sum over debt and credit card accounts.
- `savingsBalance(account) = opening + deposits - withdrawals`.
- `savingsRate = (income - spending) / income` (guard divide by zero).
- Debt-free date: amortize with the account's optional interest rate and monthly payment; return `null` if the payment does not cover interest. Also support "what if I pay $X more" and avalanche vs snowball ordering.
- Goal pace: `(target - saved) / monthsLeft`; on track if planned monthly contribution >= pace.
- Biweekly income: use real dates (some months have 3 paychecks), never "2 per month".
- Format with `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })`. Round only when displaying.

---

## Conventions

- TypeScript strict; no `any`. Shared types in `src/types/`. Firestore converters give typed documents.
- Function components and hooks only. Screen files in `app/` stay thin.
- Styles: `StyleSheet.create` with tokens from `src/theme`. No hard-coded colors or font sizes outside `theme/`.
- All Firestore paths through helpers in `src/lib/firebase/paths.ts`.
- Every write works offline (Firestore queues it). Never block the UI waiting for the server; do not `await` writes before navigating.
- Accessibility: every touchable has `accessibilityRole` and a label; icon-only buttons need `accessibilityLabel`.
- Unsaved changes (Josue's rule, everywhere): any form where the user typed or changed something must ask "Save ...?" with **YES** (save, then leave) and **NO** (discard, then leave) before it is left by Cancel, Back, swipe, Android back or switching tabs. Use `useUnsavedChanges` / `askToSave` from `src/lib/hooks/useUnsavedChanges.ts`; popups ask from their Cancel and `onRequestClose`. Just opening a form is not a change. Sign in / sign up are exempt.
- Copy: plain, friendly, short. Say "money left", not "net cash flow". No guilt language.
- Never log or send financial data to third parties. No analytics in the MVP.
- Commits: small, one feature each, message in the imperative ("Add Quick add amount pad").
- Before saying a task is done: `npx tsc --noEmit` and `npx jest` pass, and the screen was checked on both iOS and Android.

---

## Build order (milestones)

1. **Foundation**: theme tokens, fonts, Expo Router layout with the three tabs and the Fab, placeholder screens, ESLint/Prettier.
2. **UI kit**: Button, Card, ListRow, Money, ProgressBar, Chip, SegmentedControl, AmountPad, EmptyState. A hidden `/dev/components` screen showing them all.
3. **Money logic**: `src/lib/money/` functions and Jest tests (no UI).
4. **Auth and household**: Welcome, Create account (email), create household, auth gate in `_layout.tsx`.
5. **Onboarding steps 1-4 and Ready**: income → recurring items; debts → accounts; budget → categories + budget doc; goal → goal doc; reminders → schedule notifications.
6. **Quick add + entries**: write path with month summary batch; Home reading the month doc; Today list.
7. **Activity**: month picker, income vs spending bar chart (12 months of month docs), category plan vs actual, Category detail, Edit entry.
8. **Debts**: debt detail with balance line and payoff date, log payment, payment saved screen.
9. **Goals and savings**: goals list, deposit, goal reached.
10. **Bills and recurring**: bills list, mark paid, add recurring item, due reminders.
11. **Monthly check-in**: recap, plan next month (copy budget forward, suggestions), done + badge; month-end notification.
12. **Profile and settings**: categories management, reminders, invite partner / join household, export CSV, delete account.
13. **Streaks and badges.**
14. **Polish and release**: empty states, loading and error states, accessibility pass, app icon and splash, EAS builds, store listings.

Later (not MVP): AI chat via a Cloud Function calling the Claude API with the month summary; Apple and Google sign-in; CSV import; other currencies; monthfin.com website.

---

## When unsure

- Product questions (what a screen should do, money rules): check this file and `design/`; if still unclear, ask Josue instead of guessing.
- Library or API questions: check the current docs (docs.expo.dev, rnfirebase.io, firebase.google.com) rather than memory; APIs change between SDK versions.

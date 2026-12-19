# MonthFin: instructions for Claude Code

MonthFin is a mobile money app for families (iOS and Android). People type in their own expenses, income, debts, debt payments and savings; there is **no bank connection, ever**. The app does the math (money left this month, spending by category, debt left, savings) and builds a monthly habit: log quickly, check in at month end, plan next month.

Owner: Josue (new to React Native and Expo; explain non-obvious choices briefly in PR descriptions or comments, and prefer simple, conventional code over clever code).

Website: monthfin.com (later). App domain: monthfin.app. Bundle ID / package: `app.monthfin`.

Design source: `design/` folder (MonthFin-mockups.pdf and one PNG per mockup page, `page-NN-<screens>.png`; each page holds 2-4 screens). When building a screen, open its page and match it. Later designs have their own PDF: `MonthFin-big-purchase-and-debt-payoff.pdf` (flow A Big purchase planner: done; flow B Debt payoff strategies: done), `MonthFin-pay-calculator-flow.pdf` (Pay calculator: done, without the tile's "New" badge). **Coach** (AI chat tab): `MonthFin-Coach-workflow.pdf`, being built now (see "Coach" below).

---

## Stack

| Area | Choice | Notes |
| --- | --- | --- |
| Framework | Expo (SDK 58+), React Native, TypeScript (strict) | Use `npx expo install` to add packages so versions match the SDK |
| Navigation | Expo Router (file-based) | Tabs: Home, Activity, Coach, Profile (no Fab on Coach; on Android the tab bar hides while the keyboard is open there). Tapping a tab's button opens Home, Activity and Profile at the top, not where they were scrolled (`Screen startOnTop`, Josue's rule; coming back from a page opened on top keeps the place); Coach opens a new chat. `GestureHandlerRootView` wraps the app (swipe rows). Modals for Quick add and flows |
| Auth | `@react-native-firebase/auth`, `expo-apple-authentication`, `@react-native-google-signin/google-signin` | Email/password, Sign in with Apple, Google |
| Database | `@react-native-firebase/firestore` | Native offline cache is the local store. No SQLite |
| State | React Context for session/household; Firestore listeners (`onSnapshot`) for data via small hooks | Add Zustand only if Context becomes painful |
| Forms | Controlled inputs + `zod` for validation | |
| Charts | `victory-native` (Skia) | Bar: income vs spending. Line: debt and savings balance |
| Notifications | `expo-notifications` (local, scheduled on device) | Daily nudge (dated for the next 30 days, skipping days already logged, so a month of nudges even if the app isn't opened), bill due (2, 3 or 5 days before; 2 by default), payday, month-end check-in, over-budget heads-up. Quiet hours move them to the end of the quiet window. iOS keeps at most 64 scheduled: daily 30 + bills 20 + paydays 10 + check-in 1 (a test guards the sum). Text lives in `reminderContent`; a tap opens `data.url` (daily → Quick add, bill → Bills, check-in → recap, heads-up → that category). Test each from `/dev/components` ("Test notifications") |
| Push | `@react-native-firebase/messaging` | Only "partner activity" (someone else logs a big expense). Sent by the `notifyPartner` function; never includes amounts or categories. Tapping it opens All entries (`data.url`, handled in `useNotificationLinks`). Works on the Android emulator (Google Play image); not on the iPhone simulator without an APNs key. iOS needs an APNs key in Firebase (paid Apple Developer account) |
| AI (Coach) | Claude API, called **only** from the `askCoach` Cloud Function; key in Secret Manager (`ANTHROPIC_API_KEY`, already stored) | Model `claude-haiku-5-5` (cheap; move to `claude-sonnet-5-5` only if answers aren't good enough). See "Coach" |
| Email | Resend, called **only** from Cloud Functions with `fetch` (no package); key in Secret Manager (`RESEND_API_KEY`) | Senders: verify@monthfin.com (confirm email), reset@monthfin.com (password reset, password changed), info@monthfin.com (payday, check-in, wins, welcome, member joined, account deleted; reply-to for all). Reminder emails (payday, check-in, wins) carry a "Stop … emails" link and one-click `List-Unsubscribe` headers. Design and texts in `functions/src/email.ts` (app colors, logo inline as `cid:monthfin-logo` from `functions/src/logo.ts`). Never amounts. Logs keep only the kind of email |
| Store rating | `expo-store-review` | Loaded only when needed (`src/lib/review`), so builds without it don't crash. Asks after a happy win (goal reached, debt paid off, 30/100-day streak, under plan), at most every 120 days (`users/{uid}/private/review`); Profile → Rate MonthFin opens the store page once `ios.appStoreUrl` / `android.playStoreUrl` are in app.json |
| Files and sharing | `expo-file-system`, `expo-sharing`, `expo-print` | CSV export: write to the cache folder, open the share sheet. `expo-print` makes the MonthFin Pro PDF monthly report (`src/features/report/shareReport.ts`: HTML to PDF, renamed "MonthFin December 2026.pdf", then the share sheet; loaded only when tapped) |
| Server code | Cloud Functions v2 in `functions/` (Node 22, TypeScript) | Callable: `createInvite`, `joinHousehold`, `removeMember`, `deleteAccount`, `askCoach`, `sendVerifyEmail`, `sendPasswordReset` and `passwordChanged` (no sign-in needed). HTTP: `emailUnsubscribe` (POST only). Triggers: `notifyPartner` (on new entries), `welcomeEmails` (users/{uid} gets `onboardedAt`), `winsEmails` (new badges in users/{uid}/private/wins). Scheduled: `cleanCoachChats` (nightly), `coupleEndings` (every morning: a Couple plan that ended gets two calm emails, then the partner moves to their own free budget after 7 days), `paydayEmails` (hourly), `checkinEmails` (hourly on the 28th and 29th UTC). Called with `fetch` from `src/lib/firebase/functions.ts` |
| Dates | `date-fns` | Months are `YYYY-MM` strings in the household's local time |
| Fonts | `@expo-google-fonts/space-grotesk`, `@expo-google-fonts/inter` | |
| Icons | `lucide-react-native` (stroke icons, 2px) | No emoji in UI |
| Tests | Jest + `@testing-library/react-native` | Required for everything in `src/lib/money/` |
| Builds | Local `npx expo run:ios` / `run:android`; EAS for device and store builds (`eas.json`: `development`, `preview` = installable Android APK, `production` = store, build numbers kept by EAS) | Expo Go does NOT work (native Firebase) |

Do not add: Redux, a UI kit (NativeBase, Tamagui, Paper), Plaid or any bank link, analytics SDKs, or a backend server. Ask before adding any dependency not listed here. Coach will need (ask Josue when its step comes): `@anthropic-ai/sdk` and `zod` in `functions/`; `@react-native-firebase/app-check` (and possibly `@react-native-firebase/functions`) in the app, which are native (new dev builds); RevenueCat later.

## Commands

```sh
npx expo start                 # dev server; press i / a
npx expo run:ios               # rebuild iOS dev build (after native changes)
npx expo run:android           # rebuild Android dev build
npx expo prebuild --clean      # regenerate ios/ and android/ (they are gitignored)
npx tsc --noEmit               # type check
npx expo lint                  # ESLint
npx prettier --write src       # format
npx jest                       # tests
npx expo-doctor                # dependency health

npx eas-cli build --platform android --profile preview      # APK to install on a phone (EAS account: jbizazu)
npx eas-cli build --platform all --profile production       # store builds (iOS needs the paid Apple account)
npx eas-cli submit --platform android|ios                   # upload the last production build to the store

npm --prefix functions run build && npm --prefix functions test     # Cloud Functions build + tests
firebase deploy --only functions --project monthfin                  # deploy functions
firebase deploy --only firestore:rules --project monthfin            # deploy security rules
node scripts/build-site.mjs                                          # rebuild guides, Home's guide cards and the sitemap
firebase deploy --only hosting --project monthfin                    # deploy web/ (website, guides, email link pages)
```

Never edit files inside `ios/` or `android/` by hand. Native config goes in `app.json` / config plugins.

A new native package (anything added with `npx expo install` that has native code) needs a new dev build on both platforms; until then the app shows "Cannot find native module". On this Mac there are no code-signing certificates: if `npx expo run:ios` asks for signing, pick the simulator from its device menu (or build with `xcodebuild ... -destination "id=<simulator id>"` and `xcrun simctl install`).

---

## Folder structure

```
src/app/                     # Expo Router routes only (thin: `export { XScreen as default } from '@/features/...'`)
  _layout.tsx                # fonts, providers, auth gate (Stack.Protected by session status); register new routes here
  +native-intent.tsx         # app start / reload always opens Home, even when launched from a link
  (auth)/sign-in.tsx, sign-up.tsx, join.tsx (explains: create an account, then "I have an invite code")
  verify-email.tsx           # "Check your email": the only page while an email-and-password account hasn't confirmed its email (status needsEmail)
  (onboarding)/household.tsx (Who is it for; "I have an invite code"), join.tsx (type the code), people.tsx,
               income.tsx, debts.tsx, budget.tsx, goal.tsx, reminders.tsx, ready.tsx
  (tabs)/_layout.tsx (tab bar, payday popup, AlertsWatcher, WinsWatcher, Toast), index.tsx (Home), activity.tsx, profile.tsx
               coach.tsx (Coach tab: Meet Coach, then the chat; params q = a question (sent only when this app's `openCoach` asked for it; from any other link it only fills the question box), thread = open a chat or 'new', at = makes each link unique)
  coach/history.tsx          # Past chats (swipe left to delete; screen readers get a Delete action; "Let Coach see notes"; "Stop using Coach")
  add.tsx                    # Quick add (modal)
  entries.tsx                # all entries
  entry/[id].tsx             # edit entry (modal)
  category/[id].tsx          # category detail
  checkin/recap.tsx, plan.tsx, done.tsx
  debts/[id]/index.tsx (detail), edit.tsx, paid.tsx
  accounts.tsx               # Debts and savings (from Profile)
  paychecks.tsx              # Paychecks (from Profile and the Bills page note): each paycheck's paydays in a month (MonthField), Last / Next, "Enter"
  wins.tsx                   # Wins: streak + all badges (from Profile, Home streak tag, toast)
  goals/index.tsx, new.tsx, [id]/deposit.tsx, [id]/reached.tsx   # Delete a goal (after asking) from the Goals list (trash), the goal page (under Add) or the debt page (pay-off goals). Deleted everywhere (Josue's rule): a savings goal takes its savings account and repeating deposits with it (past deposits stay in their months); a pay-off goal's debt stays. Home and Debts and savings remove savings accounts left without a goal
  bills/index.tsx, new.tsx (?kind=debt|income opens on that type), [id].tsx
  loan-calculator.tsx        # modal, from Home "Plan ahead"
  pay/index.tsx, result.tsx, compare.tsx, keep.tsx   # Pay calculator: enter pay, your pay, compare with a paycheck, what you keep (params carry the inputs)
  purchase/new.tsx, check.tsx, plan.tsx  # Big purchase planner: step 1, "Can we afford it?", step 2 (params carry the draft)
  debt-plan/compare.tsx, index.tsx       # Debt payoff plan: snowball vs avalanche (the tool opens here); payoff order (?strategy&extra = preview to save, none = the saved plan)
  plan.tsx                   # Your plan (MonthFin Pro): from Profile → Account
  year-review.tsx            # Year in review (MonthFin Pro, ?year=): from Home's card Dec 15 – Jan 31
  pro/welcome.tsx            # after buying MonthFin Pro (?plan=single|couple)
  settings/categories.tsx, reminders.tsx, invite.tsx, account.tsx (Your account: name, email, how you log in, Change password popup)
  dev/components.tsx         # component gallery + test notifications (dev builds only)
src/
  components/                # shared UI: AppText, Button, Card, ListRow, CheckRow, Checkbox, Chip, IconButton, Money,
                             # MoneyInput (typed amounts with thousands commas), AmountPad, AmountSheet, DateField,
                             # MonthField (a box that opens a year + 12-month sheet; every "When" / "By when?" month, onboarding included),
                             # OptionField (a box that opens a list to pick one: loan type, big purchase kind, payoff extra),
                             # MissingBox (red outline around a group with no box of its own: choice chips, the big amount),
                             # DayPicker, ProgressBar, SegmentedControl, EmptyState, NavHeader, StepHeader, Screen,
                             # TabBar, Fab, CategoryIcon, Logo, Toast (celebration banner), Loading / LoadingScreen
                             # (spinner while data loads), ErrorScreen (shown by the root ErrorBoundary),
                             # DialogHost (where popups show; already inside Screen and the sheets)
  features/<feature>/        # screens + hooks + pure logic.ts (tested in __tests__/): accounts, activity, add, alerts,
                             # auth, bills, categories, checkin, coach, debtPlan, debts, dev, entries, goals, home, loan, onboarding, purchase,
                             # paydays, pro, profile, report (PDF monthly report, year in review), settings, wins
  lib/firebase/              # paths, converters, typed hooks (hooks.ts), writes per area (entries.ts, debts.ts,
                             # settings.ts, alerts.ts...), functions.ts (calls Cloud Functions), push.ts (FCM token)
  lib/money/                 # pure calculation functions + tests (no React, no Firebase), 100% coverage enforced
  lib/notifications/         # local reminders, quiet hours (quiet.ts), over-budget heads-up rules (budgetAlerts.ts)
  lib/hooks/                 # useToday, useUnsavedChanges, useLargeText (phone text size >= 1.3)
  lib/coach/                 # Coach: limits (constants.ts), buildCoachSummary (summary.ts) + tests, 100% coverage
  lib/plans/                 # MonthFin Pro: PRO_PLANS, SUBSCRIPTIONS_LIVE, COUPLE_GRACE_DAYS (constants.ts), prices (planPrice, yearly saving, billingNote), who has Pro (access.ts: proAccess, inviteBlock, upgradeOffer, hasProFeature) + tests, 100% coverage
  lib/streak/                # logging streak rules (logDay, liveStreak; one forgiven day a week) + tests
  lib/toast/                 # showToast(title, body): queue shown by <Toast />
  lib/dialog/                # the one popup for questions, warnings and confirmations (see Conventions)
  lib/links.ts               # PRIVACY_URL, TERMS_URL (www.monthfin.com/privacy, /terms), Contact us (mailto info@), app version
  lib/review/                # store rating: when to ask (logic.ts + tests), maybeAskForReview, rateMonthFin
  lib/navigation.ts          # goBack(fallback): use instead of router.back() on pages a link can open
  lib/session/               # SessionProvider: user, profile, household, status
  theme/                     # tokens.ts (colors, type, spacing, radius), fonts
  types/                     # shared TypeScript types matching the data model
functions/                   # Cloud Functions (Node 22, TypeScript): src/index.ts, pure rules in src/logic.ts and src/coach.ts (Coach limits, system prompt) + tests
web/                         # Firebase Hosting at https://www.monthfin.com (custom domain; monthfin.web.app serves the same site, so links in older emails still work): the website (index.html home, about.html ("Meet the founder": Josue's photo web/images/josue-founder.jpg, the whole photo at 640x960 from design/, on a green section, and his story, with Person JSON-LD), help.html (questions and answers; keep in step with the app's labels), 404.html; one stylesheet site.css with the app colors, fonts self-hosted in web/fonts (OFL), Lucide icons inlined as SVG, no outside requests, mobile menu and FAQ are <details>; the only script is web/menu.js (the phone menu closes as soon as the visitor does anything else: a link in it, a touch or click outside, scrolling more than 10px, focus moving out, turning the phone, Escape; build-site adds it to the guides); SEO: each page has a canonical https://www.monthfin.com URL, Open Graph tags with og-image.png (1200x630), JSON-LD (Organization + WebSite on home, FAQPage on help, kept in step with the questions), robots.txt, sitemap.xml (add new public pages; build-legal adds privacy/terms when published), site.webmanifest and icons; auth/ and email/ are noindex (meta tag and X-Robots-Tag)); auth/action (MonthFin's page for the Confirm email / Reset password links: confirms the email, or asks for the new password; plain JS calling Firebase Auth's REST API, no outside code; strict CSP in firebase.json), email/unsubscribe (Stop payday or check-in emails), privacy/ and terms/ built by scripts/build-legal.mjs. monthfin.com is the website's future domain, monthfin.app the future app-link domain
firestore.rules              # security rules (the real ones; validated field by field)
eas.json                     # EAS build profiles
scripts/build-legal.mjs      # docs/privacy-policy.md + terms-of-use.md -> web/privacy, web/terms (stops while a [placeholder] is left)
scripts/build-site.mjs       # docs/guides/*.md -> web/guides/<slug>.html, the Guides page, Home's guide cards (between the guides:start/end markers) and web/sitemap.xml. Run after adding or editing a guide; header and footer are copied from web/index.html
scripts/markdown.mjs         # the small Markdown converter both builders share
docs/                        # guides/ (website guides: Markdown with a --- header: title, description, card, topic, home, related, order, updated; facts about the app must match this file), privacy-policy.md, terms-of-use.md (published), store-listing.md (store text, privacy labels), store/feature-graphic.png
design/                      # mockup PDF + PNGs (reference only)
```

---

## Design system (from the mockups)

Tone: warm, calm, encouraging; the words never scold. Wins get a small celebration.

**Budget colors (Josue's choice, replaces the mockups' amber):** a category **over** its plan is **red** (`overBar` bar, `overInk` amount and "$X over"); **exactly at** its plan is **green** (evergreen bar and amount); **below** its plan is **harvest** (yellow bar, plain amount). One rule for all screens: `budgetColors()` in `src/features/activity/logic.ts`. Other "over" money on light backgrounds (plan more than income, negative average left over) also uses `overInk`. Late bills and suggestions stay amber. **Form errors are red** (Josue's rule): see "Missing fields" under Conventions.

Money that goes **below zero on a green background** uses `overRed` with a "-": the shortfall on the onboarding Ready page, and negative "money left" on Home.

```ts
// src/theme/tokens.ts
export const colors = {
  evergreen: '#1F5F4A',   // brand, primary buttons, on-track
  evergreenDark: '#174A39',
  evergreen700: '#2A6E57', // chips on green backgrounds
  harvest: '#F2B544',     // progress, highlights, celebration CTA
  amberInk: '#A35F00',    // warning TEXT: late bills, tips (passes contrast)
  amberBar: '#C9861A',    // warning bars
  amberWash: '#FFF3D6',   // warning backgrounds (late bills, errors, tips)
  overInk: '#B3261E',     // over-budget TEXT and form error messages (6.5:1 on white)
  overBar: '#D93025',     // over-budget bar fill; red outline of a missing field (2px, sizes.errorBorder)
  overWash: '#FDE7E5',    // over-budget icon backgrounds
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
- Tab bar (Josue's choice): a floating white pill (radius pill, 1px `border`, soft shadow) with screen-side margins above the bottom safe area, on the linen background; the selected tab has a `mintWash` pill and evergreen icon and label. It keeps its own space (screens don't scroll under it).
- Floating + button (Fab): 60x60, radius 20, evergreen, bottom-right above the tab bar, on every tab except Coach (its input bar sits there).
- Touch targets at least 44x44. Text contrast at least 4.5:1 (use `amberInk` or `overInk`, not `harvest` or `overBar`, for text).
- Support Dynamic Type sensibly; never let text be cut off. Respect safe areas.
- Logo (Josue's, replaces the mockups' calendar logo): cream "M" with two harvest bars on green `#185742`, rounded square. Source: `design/logo.png`. Generated from it into `assets/images/`: `icon.png` (iOS and default, 1024), `android-icon-foreground/background/monochrome.png` (adaptive icon), `splash-icon.png` (mark only; splash background `#185742`), `notification-icon.png` (white silhouette for the Android status bar, set in the `expo-notifications` plugin), `favicon.png`, and `logo.png` (256, used by the `<Logo>` component). After changing any of them: `npx expo prebuild --clean` and rebuild both apps.

## Screens (see design/ PNGs, numbered in flow order)

1 Brand · 2-10 Onboarding (Welcome, Create account, Who it's for, Income [step 1], Debts [2], Budget [3], First goal [4], Reminders, All set) · 11 Home · 12 Quick add · 13 Activity · 14 Profile · 15-17 Monthly check-in · 18-20 Debt flow · 21-23 Goals · 24-25 Bills · 26-27 Category and entry · 28-29 Invite and join · 30-31 Settings.

### Added beyond the mockups (Josue's requests)

- **Onboarding "Who's in your household?"** (`people`): couples name the partner (required) and their children (optional labels).
- **Paycheck popup** (`features/paydays`): on payday, asks for the real amount and date of each estimated paycheck.
- **Home**: right under the money card, a **"Plan ahead"** grid of tool tiles, two a row (Big purchase, Debt payoff plan, Loan calculator, Pay calculator; full-width rows with large text), and under it a **"Next win"** card (months until the plan's focus debt is gone) once a payoff plan is saved. New tools go in this row. "Bills coming up" (Josue's rule) shows every bill and debt payment still due this month, next month's only within 7 days (`BILLS_AHEAD_DAYS` = the Bills page's `PAY_SOON_DAYS`), and late ones, each with Paid; 5, then "View more" opens Bills. Today shows up to 10 entries, then "View more" opens All entries. **Loan calculator**: principal, interest, months; loan types; the result opens in a popup; switching type clears the form.
- **Big purchase planner** (`features/purchase`, design PDF flow A), Josue's choices: **Cash** saves the whole price, **Loan** borrows it all (nothing to save, so the check ends with Done), **Mix** saves a down payment and borrows the rest. Step 1: kind box (car, home repair, trip, furniture, other; empty until picked), name, price, month, pay, loan rate and length (Loan calculator suggestions and `loanPayment`), optional new monthly costs. "Can we afford it?": verdict from the usual money left before saving (last 6 finished months of `income - spending`, or the next month's plan when there is no finished month), with savings goals' monthly amounts counted first; Comfortable < 40%, Doable < 75%, Tight otherwise (amber; "Not yet" when over 100%, with a better month if one exists); month chips (+0/+3/+6). Step 2: money left over up to the need (all of it when under 40%), plus up to 2 trims (15% of plan, $10 steps) to categories that use 90%+ of their plan; turning trims on **lowers next month's plan** for them (the plan carries forward). "Start the fund" makes a savings goal with `purchase` (and its savings account) and returns Home with a toast; goal badges (25/50/75%, reached) celebrate it. Leaving step 1 with something typed asks "Save this plan?" (YES saves it as a goal at the plain pace).
- **Pay calculator** (`features/pay`, math in `src/lib/money/pay.ts`, design `MonthFin-pay-calculator-flow.pdf`; no "New" badge, Josue's choice): step 1 "By the hour" or "Yearly salary" (hourly first, Josue's choice), the amount, hours a week (empty, typed by the person), overtime hours at 1.5x for hourly pay only; a year is always 52 weeks (not a field, Josue's rule); limits 100 hours, 60 overtime with a red message and that box outlined; "See my pay" is never greyed out: tapped before the amount or hours are typed, it outlines the missing box in red with a message. Step 2 "Your pay": green card with the number they didn't type (an hour for a salary, a year for hourly pay) and a sentence with their own hours; breakdown Hourly, Daily, Weekly (with overtime), Every 2 weeks, Twice a month, Monthly, Yearly, "You entered" on the typed one, always "Before taxes"; "What about after taxes?" opens step 3. Step 3 "Compare paycheck" (optional): how often (starts on the person's own paycheck frequency from onboarding or Bills, `paycheckFrequency`; else anyone's in the household; else Every 2 weeks) and what they received on one real paycheck (nothing else on the page; Compare tapped without it outlines the box and says "Type what you received on one paycheck."). Cancel goes straight Home: on "Your pay" it's under "Compare with my paycheck" (end of the page), on "Compare paycheck" under Compare. Step 4 "What you keep": percent kept, a bar, gross / taxes and deductions / take-home, take-home a month (paychecks a month: 52/12, 26/12, 2, 1) and an hour (overtime hours counted), an amber note if take-home is more than gross; Done returns Home. **Nothing is saved or added to the budget** and no tax tables; the last inputs aren't remembered (no phone-storage package). Coach's app map lists it.
- **Debt payoff plan** (`features/debtPlan`, design PDF flow B). Compare (B1): an extra amount box (`OptionField`: $0/$100/$200/$300, or "Another amount", which opens a box to type their own; nothing picked until they choose, unless a plan is saved; until then the plan cards show what they pay now, and "Use …" tapped without an amount outlines the box in red: "Pick an extra amount first ($0 is fine).") on top of what they pay now (each debt's repeating payment, else its minimum, plus the rollover); Snowball and Avalanche cards with debt-free month, interest and first debt gone (`simulatePayoff`); an honest note (same finish line, who saves what, who wins first); "Use …" only opens a preview of the order (Josue's rule: nothing is saved until "Save this plan" there, which shows a "Payoff plan saved" toast and goes Home; Back returns to compare); leaving compare after a change asks "Save this payoff plan?"; a saved plan shows as a "Your payoff plan" card at the bottom of compare. The Home tile always opens compare; Home's "Next win" card opens the saved plan. Payoff order (B2): debt-free date, "Next win … Then its $X a month rolls into …" (the next win is the debt paid off first, which with avalanche can be a small debt finishing on its own payments), one bar segment per debt, numbered list with the focus debt in amber; saved plan: "Change" goes back to compare and "Log a payment" opens Quick add for the focus debt, and "Delete plan" (after asking; debts and payments stay) removes `debtPlan/current`; preview: "Save this plan" (warns when it replaces another plan). **Rollover**: payments of debts paid off since `startedOn` keep going to the next debt. A debt is gone (B3): shown instead of Payment saved when a payment brings a debt to $0 (debts left, debt-free month, where its payment rolls; "See what's next" / "Make a payoff plan"). Not done yet: the check-in "ahead or behind, in weeks".
- **Paychecks** page (`features/paydays/PaychecksScreen`, Josue's request): pick a month; a card with the month's total money in, split into Paychecks and Other income; one card per repeating income (each named after its person, so couples and families see everyone's), with Last and Next and every payday that month: Received (real amount and date, "logged by" in shared budgets), Not logged yet (amber, a warning on top), Payday today, Coming. **No amount is guessed for a payday still to come** (pay changes with hours worked; Josue's rule). **"Enter"** on the paycheck's next payday opens 2 days before it (`ENTER_DAYS_BEFORE`; "Payday tomorrow" / "Payday in 2 days") and stays until it's logged; it opens the same payday form as the popup (`PaydaySheet`; entered early, "Paid on" starts at today). Paydays behind the next date with nothing logged are left out (skipped or before the paycheck was added). "Other money in" lists income that isn't a repeating paycheck. Rules in `paychecksForMonth`, `incomeTotals`, `otherIncome`, `soonestPayday` (`features/paydays/logic.ts`). Profile → Budget has a Paychecks row ("Next Dec 19").
- **Picking a category (Josue's rule):** wherever a category is required (Quick add, Edit entry, Bills form), one box (`CategoryField` in `features/categories`) shows the chosen one or "Pick a category"; tapping it opens a list of that kind's categories, and "Add a new category" at the bottom turns the list into the new-category form (`NewCategoryPanel`) and picks the new one. Nothing is picked for you. Debts and savings accounts in Quick add stay tiles. The same kind of box without "add new" (`OptionField` in `src/components`, with an icon per option) picks the Loan calculator's type of loan, the Big purchase's "What it is" and the Debt payoff plan's extra amount. **None of the three is picked for the user (Josue's rule):** the Loan calculator shows the whole form with general labels (Loan amount, no length chosen) until a type is picked, then the labels, down payment, tax and length follow the type; Calculate asks "Pick the type of loan." first; Big purchase asks "Pick what it is." and fills in the name once a kind is picked.
- **Expenses need a note (Josue's rule):** Quick add shows the note box under the Today / By row (no "Add note" chip); Quick add and Edit entry won't save an **expense** without a note ("Add a note, so you know later what it was."). For income, debt and savings it's optional ("Note (optional)"). Entries the app writes itself (paydays, Paid bills) use the item's name.
- **All entries** page; **Edit debt**; debts can be added from the Bills form (Debt payment).
- **Bills**: "Coming in <month>" list; each type (Bill, Income, Debt payment) starts empty. **"Paid" asks the real amount (Josue's rule):** on Home's Bills coming up and on Bills, Paid opens `PaidSheet` (the `AmountSheet` popup, starting on the bill's usual amount with "Usually $X. Type the amount if it was different."; Save keeps it, the first key typed replaces it, Cancel logs nothing); the entry gets that amount, the bill's usual amount stays.
- **Bills without typing them twice (Josue's rule):** spending and bills shouldn't be entered twice. (1) **Quick add "Repeat every month"** on an expense (hidden when it already pays a bill, or that category already has this bill: same name as the note or an amount within 15%, `matchingBill`, so there are never two Rent bills): saves the expense and a monthly bill in its category in one batch (`createPayment` with `repeat`; named after the note, `billName`; next due the same day next month), then a toast "Added to Bills". (2) **Onboarding rent:** the budget step asks "When is rent due next? (optional)" under the categories (the `bill` flag on Rent in `DEFAULT_CATEGORIES`); with a date and a planned amount, `commitOnboarding` adds a monthly Rent bill for the planned amount (and its reminder). (3) **"Is <name> a monthly bill?"** card on Home above Bills coming up (`BillHintCard`, rules in `features/bills/suggest.ts`, `billSuggestions`): an expense in this month or last month that matches one the month before (same category; same amount, or same note within 15%; about a month apart, within 5 days on the calendar (`dayDistance`), so Dec 31 then Feb 1 matches too) and isn't a bill yet (no expense bill in that category with the same name or an amount within 15%; entries paid from a bill don't count). "Make it a bill" adds it (next due: the first date on that day after today and after the last payment); "Not now" hides that one for 90 days (`users/{uid}/private/billHints`, per person). One card at a time. Food, gas and the like rarely match (amounts change), and "Not now" handles the rest.
- **Activity is read-only** (no editing there).
- **Debts and savings** page (Profile): every debt with what's left and debt-free date, every savings account; "Add a debt", "New savings goal".
- **Categories and budgets**: reorder with up/down arrows (not drag; the category list in forms follows this order); add spending and income categories; rename, archive, restore.
- **Reminders**: Bill due soon lets each person pick 2, 3 or 5 days before (2 preselected). Over budget heads-up (80% and 100%, once per month per category, while the app runs), Partner activity push (expense at or over $50/$100/$250/$500; off by default), Quiet hours (default 10 PM to 7 AM; reminders move to the end, partner pushes are skipped).
- **Streaks and badges (Milestone 13)**, Josue's choices: the streak is **per person** (days in a row they logged anything, counted on the day they log, not the entry date); **"Nothing spent today"** on Home counts; **one missed day a week is forgiven**; debt, savings and month badges come from the household's shared data, so both partners earn them. Badges: 7/30/100-day streak, first check-in, steady planner (3/6/12 months), first debt paid off, cards paid off, debt-free, goal 25/50/75% and reached, best month (after 2 finished months), under plan (every planned category within plan). Rules in `src/features/wins/logic.ts`; a new badge shows a "New win" banner once (`WinsWatcher`); the first run saves what's already true quietly. Home shows a "N-day streak" tag (2+ days); Profile shows a Wins row (4 newest, then greyed ones to win); the daily reminder skips days already logged.
- **Emails (Resend)**, Josue's choice, styled like the app (green header with the logo, harvest line, white card, evergreen button): **Confirm your email** right after email sign-up (`sendVerifyEmail`); Create account then logs out again and shows a popup "Your account is created" (link sent to the email, or "Send a new email" after logging in if it couldn't go out) with "Back to log in"; `whileSigningUp` keeps the sign-up page on screen meanwhile. **Nobody uses the app before confirming (Josue's rule):** an email-and-password account whose email isn't confirmed gets session status `needsEmail` and sees only "Check your email" (`VerifyEmailScreen`: why, "I've confirmed my email", "Send a new email" (the server's 3-an-hour limit shows as its message), "Use a different account"); the app checks again on open and each time it comes back to the front (`recheckEmail` in `SessionProvider` reloads the user and refreshes the token). Apple and Google sign-ins are already confirmed. A link (not a typed code) because Firebase marks the email confirmed itself; **Reset your password** from "Forgot password?" on Log in (`ForgotPasswordPopup`: a popup in the dialog style with an Email box, prefilled from Log in, Send and Cancel, then "Check your email"; `sendPasswordReset`, same answer whether or not the account exists, 3 an hour per account; both links open MonthFin's own page, `ACTION_PAGE` = https://www.monthfin.com/auth/action (`actionLink` keeps only mode, oobCode and apiKey); "Your email is confirmed" or "Pick a new password" (a brand-new link can be "invalid" for a minute or two, so the page checks again for up to 2 minutes, "Getting your link ready", before giving up; an old or used reset link shows an email box and "Send a new link" right on the page, calling `sendPasswordReset`; the page's CSP allows only Identity Toolkit and the us-central1 functions) (same rule as sign-up: 8+ characters, a letter and a number), then "Open MonthFin"); **Happy payday** at 9 AM local time on each payday of a repeating income with reminders on (`paydayEmails`, hourly, once a day per person, confirmed addresses only, off with "Payday email" in Reminders). No button in the payday email until monthfin.com links open the app. **More emails (Josue's list):** **Your password was changed** (reset@; the reset page calls `passwordChanged` after saving, which sends only if Firebase's `tokensValidAfterTime` moved in the last 10 minutes and not at sign-up, once per change, `emailLog.passwordChangedFor`); **Your account is deleted** (end of `deleteAccount`, confirmed addresses); **<name> joined your budget** (to the owner from `joinHousehold`, with "Don't know who this is? … Remove"); **Welcome** (once, `welcomeEmails` when `onboardedAt` is first set; a joiner's version skips "invite"; `emailLog.welcomeSent`); **Month-end check-in** (`checkinEmails`: the 28th from 7 PM local like the phone, once a month, `emailLog.checkinSentFor`, skipped when that month's check-in is done; "Check-in email" in Reminders, `checkinEmail`). **Kudos (wins) email** (`winsEmails`): when the app adds new badges to `private/wins` (goal 25/50/75%, halfway gets "Halfway to <goal>", goal reached, streaks, debts, check-ins, best month, under plan), one email for the wins saved together, biggest first in the subject ("Kudos! Vacation reached"); words from `winWords` (keep in step with `src/features/wins/logic.ts`); the first save sends nothing; at most 3 a day (`emailLog.winsSent`); "Wins email" in Reminders (`winsEmail`). **Unsubscribe:** payday, check-in and wins emails link to https://www.monthfin.com/email/unsubscribe?u&k&t (web/email/unsubscribe: a button, then a POST to `emailUnsubscribe`, so link scanners change nothing) and send `List-Unsubscribe` + `List-Unsubscribe-Post` for the mail app's own button; `t` is the person's secret `emailLog/{uid}.unsubscribeToken`; it turns off `paydayEmail` / `checkinEmail` / `winsEmail`.
- **Profile layout (Josue's choice):** the Wins row on top, then titled groups: Household (members), Budget (categories and budgets, paychecks, recurring bills and income, all entries, monthly check-in), Debts and goals, Account (your account, reminders, export), Help; then log out and delete account.
- **Profile extras:** **Your account** (edit first and last name, which also changes your name in the household's member list (`updateMyName`); your email and how you log in; **Change password** for email accounts: current password, then the new one twice, same rules as sign-up, then a "Your password was changed" email; Apple and Google accounts have no password here). **Help:** Contact us (email to info@monthfin.com), Rate MonthFin, Privacy Policy and Terms of Use (in-app browser), and the app version at the bottom. Create account links the Terms of Use and Privacy Policy.
- **CSV export** of all entries through the share sheet (Files, Mail...). **Delete account** (last member deletes the household; otherwise only leaves it and entries stay).

### Coach (AI chat tab, being built; design `MonthFin-Coach-workflow.pdf`)

Josue's decisions:
- **Where:** a 4th tab (Home, Activity, Coach, Profile), no Fab on it. Entry points: the tab, an "Ask Coach" card on Home under the money card, "Ask Coach about <month>" chips on Activity (a chip opens Coach and sends its question).
- **Consent first:** "Meet Coach" on first open says what Coach sees and never sees, that Claude by Anthropic answers, that the summary covers the **whole household's** shared totals (partner included), and that it is general guidance, not financial advice. Agreeing saves `users/{uid}.coachConsentAt`; nothing is sent before.
- **Sent with a question:** `buildCoachSummary` text (under 3,000 characters, `COACH_SUMMARY_MAX_CHARS`, the same in the app and `functions/src/coach.ts`: this month's totals, plan vs actual by category, debts, savings, goals, past finished months (`COACH_PAST_MONTHS`: 3 free, 12 with MonthFin Pro; the months past 3 are trimmed first when the summary is long), the payoff plan), the last 6 messages of the chat, and the question (up to 500 characters). Never people's names or emails. **Notes are opt-in (Josue's choice):** "Let Coach see notes" (`users/{uid}.coachNotes`, off by default, per person; asked in Meet Coach before the first question and saved with the consent, so people know it exists; changed later in Past chats) adds the biggest entries (up to 3 per category, 9 in all) of this month's over-plan categories: amount and note (40 characters), no date or who logged it; trimmed first when the summary is long. Off: no single entries or notes, and the summary tells Coach where the switch is.
- **Plans (Josue's choice):** 3 free questions per person **every month** (`freeUsed` counts within `freeMonth`; a new month starts again at 3), then Coach Pro: up to 30 questions a day (reset at local midnight). Coach Pro has **two plans only: Single** ($4.99 a month or $39.99 a year) **and Couple** ($7.99 a month or $59.99 a year; both partners get Pro). No Family Coach Pro plan: the free Family household type, the family guides and family advice all stay. Prices and plan cards in `PRO_PLANS`, `src/lib/plans/constants.ts`. The website's Pricing section (Josue's wording) has three cards: Free ($0, 1 person: the whole budgeting app, 3 Coach questions a month), Single and Couple (both "Coming soon"; Single adds 30 Coach questions a day and a PDF monthly report; Couple is everything in Single for two logins, one shared budget with who spent or earned each entry, shared debts and goals, and views together or one at a time). The PDF report and per-person views are not built yet. "For you" shows Single and Couple only.
- **Limits** (`COACH_LIMITS`, the same in `src/lib/coach/constants.ts` and `functions/src/coach.ts`): `dailyCap` is **on** (30 questions a day for everyone, so nobody can run up the Anthropic bill; the pill shows "N questions left today" from 5 left, then the daily-cap card); `paywall` (3 free a month, then Coach Pro) is **off** until RevenueCat is in. Questions are always counted.
- **Links (security):** a `q` from outside the app (a website or another app opening `monthfin://coach?q=...`) only fills the question box; only the app's own chips (`openCoach`, remembered in memory) send right away.
- **Stop using Coach** (Past chats, asks first): removes `coachConsentAt` and `coachNotes` and deletes every chat (`stopUsingCoach`); the counters stay. Coach shows Meet Coach again next time.
- **Charts:** when someone asks to see, chart, graph or compare (categories vs plan, months, debts, savings, goals), Coach adds a chart under a short answer (2-3 sentences; the chart holds the numbers). **Bars by default** (1-8: label, amount, plan), even for "graph" or "chart"; a **pie** (donut, 2-8 slices, biggest first, no plans) only when the person asks for a pie or donut by name, and only for parts of one whole (Josue's rule). Claude answers in structured output (`coachReply` in `functions/src/coach.ts`: `{answer, chart: {kind, title, bars} | null}`); `checkChart` keeps a chart only if every amount and plan is written in the summary (otherwise the answer goes out without it). Saved on the coach message as `chart`; drawn by `ChartCard` (`ChatParts.tsx`): vertical bars like Activity's "Income vs spending" card, from `chartColumns`: plan green next to spent harvest, red when over plan (no plans: one green bar each), short amounts over the bars, legend under the title; with large text the words in the columns stay small (like Activity's chart) and each bar's name and full amount follow as a list; the donut from `pieSlices` / `donutPath` with `react-native-svg`, slice colors from `categoryColors`, and a legend with amount and percent.
- **Model:** `claude-haiku-5-5`, thinking off, effort `low`, max_tokens 700 (answer plus chart JSON), answers of 80-120 words in at most two short paragraphs plus a next step, always in the first person ("I"). The system prompt holds a map of where things are in the app (Quick add only adds; entries are seen in Activity by tapping a category, or All entries; plans change in Categories and budgets or the check-in): **update it when screens move**; the system prompt is cached (it must be at least 512 tokens). Handle a decline (`stop_reason: "refusal"`) and a cut-off answer (`max_tokens`): "Coach couldn't answer just now", and the question isn't counted.
- **Chats** are private to the person (not the household); they can delete a chat in Past chats (swipe left). **A chat unused for 30 days is deleted** (Josue's rule; each question in it starts the 30 days again; `COACH_CHAT_DAYS`, the same in `src/lib/coach/constants.ts` and `functions/src/coach.ts`): the scheduled `cleanCoachChats` function runs every night at 3 AM New York time and deletes threads (with their messages) whose `updatedAt` (moved by every question) is older (a collection-group index on `threads.updatedAt` in `firestore.indexes.json`); Past chats shows "Deletes in N days" on each row and hides chats already due. **Leaving the Coach tab ends the chat on screen** (Josue's rule): coming back always shows a new chat; earlier ones are opened from Past chats (the history button). An answer that arrives after leaving is still saved there. **Delete account** deletes the person's Coach chats and counters along with everything else of theirs.
- **Typing effect** (Josue's choice, on the phone only; the server still sends the whole answer at once): a new answer types out word by word (`typedText` / `typingStep` in `features/coach/logic.ts`: 40 ms a word, at most 4 seconds in all), and its chart and note show when it finishes. Tapping the bubble shows the whole answer. Screen readers get the full text right away, Reduce motion turns it off, and Past chats always show answers in full.
- **Offline:** "Coach needs a connection. Your entries still save offline." Not counted.


### MonthFin Pro (subscriptions, being built; steps 1-6 of 8 done)

Josue's decisions (Dec 2026): **MonthFin Pro Single** ($4.99 a month, $39.99 a year) and **Couple** ($7.99, $59.99). **No free trial**: the 3 free Coach questions a month are the trial; after the third, the subscription screen opens. **Free is for 1 person; inviting a partner needs Couple**; the Family household type goes away (Just me or Couple). Only the Couple owner pays; the one-time code blurs once used; the person who joins with it gets Pro right away. **Pro features:** 30 Coach questions a day, charts in Coach's answers (Pro only), Coach looks back 12 months, a PDF monthly report; Couple adds the shared budget, debts and goals, and views together or one at a time. **Couple ends:** the partner gets an email and a calm notice, keeps Pro and the shared budget 7 more days (`COUPLE_GRACE_DAYS`), then continues on their own free budget (entries stay); the owner gets the notice too. Couple to Single: remove the partner first. A joiner who pays for Single is told to cancel it in the store. Delete account warns to cancel the store subscription first. Onboarding keeps Just me / Couple (choosing Couple charges nothing; the invite asks to upgrade); children's names stay as labels. RevenueCat's user id is the Firebase uid. Upgrade buttons: Profile → Account, and Profile → Household ("Upgrade to Couple"). Rules in `src/lib/plans` (`SUBSCRIPTIONS_LIVE` off until RevenueCat: buying says "Coming soon" and Pro features stay open). Steps: 1 plans and math (done), 2 server (done: `subscriptions/{uid}` readable by the person only and written only by the server; `households/{hid}.couple` `{ ownerId, expiresOn, endNoticeFor? }` written only by the server; `functions/src/plans.ts` (`PRO_LIVE` off, `hasPro`, `paysForCouple`, `coupleStep`) + tests; `askCoach` checks Pro and, live, drops charts for free users with "Charts come with MonthFin Pro."; invites need Couple when live; Family removed in the app, functions and rules; the nightly `coupleEndings` with `coupleEndedPartnerEmail` / `coupleEndedOwnerEmail`; `deleteAccount` deletes `subscriptions/{uid}` and an owner's Couple copy; the app reads Pro with `useProAccess()` in `src/features/pro`; still to come in step 8: the RevenueCat webhook that writes these, and sets the household's audience to couple), 3 subscription screen (done: `ProSheet` in `src/features/pro`, Josue's mockup without the trial: why it opened (`ProSheetReason`: coach = free questions used, upgrade, couple = only the Couple card), Yearly · Save up to 37% / Monthly, plan cards with price, monthly share and features, "Continue with <plan>", Restore purchase, Not now, the store small print, Terms of Use and Privacy Policy; buying and restoring go through `src/lib/purchases` (`buyPlan`, `restorePurchases`, `useStorePrices`), which answers "Coming soon" until RevenueCat; Coach opens it when free questions run out; `/dev/components?pro=coach|upgrade|couple` opens it), 4 Your plan page, Upgrade buttons, thank-you page (done: `/plan` (`PlanScreen`, from Profile → Account → Your plan): Free or MonthFin Pro Single / Couple, renews or ends on a date, a partner's "Included with Alex's Couple plan", amber notes when a Couple plan ended (`planView`), What's included, Upgrade / Renew Couple, Manage subscription (the store's page, `openManageSubscriptions`), Restore purchase; Profile: Account starts with "Your plan" (Free shows an "Upgrade" tag and opens the sheet), Household gets "Upgrade to Couple" for own Single; `/pro/welcome?plan=` (`WelcomeScreen`) after buying, with "Invite your partner" for a Couple owner alone; the Invite page shows "Budget together with Couple" and See Couple instead of a code once live (`inviteState` `needs-couple`)), 5 Couple-ended notices and delete-account warning (done: `ProNoticeCard` on Home above Ask Coach, amber, only when needed (`proNotice`): the partner in the grace days ("Alex's Couple plan has ended … until Dec 26", See your plan), the owner (Renew Couple, opens the Couple sheet), and a partner still paying for their own plan (Manage subscription, so they don't pay twice); `RemovedNotice` with `removedFrom.reason` 'plan-ended' says "Alex's Couple plan has ended" and offers "Continue with MonthFin Free" or a new invite code; Delete account first asks "Cancel your subscription first" (Manage subscription / Delete anyway) while their own plan still renews (`deleteWarning`)), 6 PDF report, 12-month look-back, year in review (done: Coach looks back 12 finished months with Pro (`useCoachSummary` with `hasProFeature`); **PDF monthly report**: "Monthly report (PDF)" at the bottom of Activity for the month shown (`MonthReportButton`; without Pro it opens the sheet), built by `buildMonthReport` / `monthReportHtml` in `src/features/report/logic.ts` (+ tests): green header with a calm headline, Money in / Spent / Saved / Money left (last month's too), budget by category with the budget colors, money in, the 5 biggest expenses with their notes, debts and goals ("today" for an earlier month), made on the phone and shared, never uploaded; **year in review**: `YearReviewCard` on Home under Ask Coach from December 15 through January (`reviewYearFor`), once that year has entries, opens `/year-review?year=` (`YearReviewScreen`, `yearReview` in `src/features/report/year.ts` + tests): totals, best month (2+ months), top 3 categories with their share, debt paid, months within plan, check-ins, wins first earned that year), 7 Terms, Privacy (RevenueCat), Help, website, 8 RevenueCat.

---

## Data model (Firestore)

All money is **integer cents** (`amountCents: number`). Never store floats for money. Currency is USD only for now.

```
users/{uid}                         { name, lastName, email, householdId, onboardedAt, createdAt, coachConsentAt?, coachNotes?, removedFrom? }   # coachConsentAt: agreed in Meet Coach; coachNotes: "Let Coach see notes"; removedFrom: { householdName, ownerName, at, reason? }, written only by removeMember and coupleEndings (reason "plan-ended")
households/{hid}                    { name, ownerId, memberIds: string[], members: {uid: {name, role}}, audience: 'solo'|'couple', partnerName, children: string[], currency: 'USD', createdAt }   # couple: { ownerId, expiresOn, endNoticeFor? } the owner's MonthFin Pro Couple plan, written only by the server
households/{hid}/categories/{id}    { name, kind: 'expense'|'income', icon, order, quick: boolean, archived }
households/{hid}/budgets/{YYYY-MM}  { plannedCents: { [categoryId]: number } }
households/{hid}/accounts/{id}      { name, type: 'debt'|'credit_card'|'savings', openingBalanceCents, openedOn, interestRate?, minPaymentCents? }
households/{hid}/entries/{id}       { type, amountCents, date: 'YYYY-MM-DD', month: 'YYYY-MM', categoryId?, accountId?, memberId, note?, recurringId?, createdAt, updatedAt }
households/{hid}/recurring/{id}     { name, template: Entry fields, frequency: 'weekly'|'biweekly'|'monthly'|'yearly', dueDay?, nextDate, remind: boolean, estimate? }   # estimate: paychecks (popup asks the real amount)
households/{hid}/goals/{id}         { name, type: 'save'|'pay_off', targetCents, targetDate: 'YYYY-MM', accountId?, monthlyCents?, purchase? }   # purchase (savings goals from the Big purchase planner): { kind, priceCents, pay: 'cash'|'loan'|'mix', downPaymentCents, rateBps, termMonths, runningCents }
households/{hid}/months/{YYYY-MM}   { incomeCents, spentCents, savedCents, debtPaidCents, newDebtCents, byCategory: {[id]: cents}, entryCount }   # spentCents = expenses only
households/{hid}/checkins/{YYYY-MM} { memberId, createdAt }   # month-end check-in done
households/{hid}/debtPlan/current   { strategy: 'snowball'|'avalanche', extraCents, startedOn }   # payoff plan; the order is computed, never stored
households/{hid}/invites/{code}     { householdId, createdBy, expiresAt }   # a copy for members; the function uses the top-level one
invites/{code}                      { householdId, createdBy, expiresAt }   # lookup by code; functions only; deleted when used
joinAttempts/{uid}                  { wrong, lockedUntilMs }   # wrong invite codes; written only by joinHousehold, no client access
emailLog/{uid}                      { verifySent: ms[], resetSent: ms[], paydaySentOn, checkinSentFor, winsSent: {day, count}, welcomeSent, passwordChangedFor, unsubscribeToken }   # emails sent (3 an hour for verify/reset, 1 payday email a day); functions only, no client access; deleted with the account
users/{uid}/private/streak          { current, best, lastLoggedOn, freeDayOn }   # written in the same batch as each entry (addStreakToBatch)
users/{uid}/private/wins            { earned: {[badgeId]: 'YYYY-MM-DD'} }   # badges already celebrated
users/{uid}/private/checkin         { snoozedUntil }   # "Later" on the Home check-in card
users/{uid}/private/reminders       { daily, dailyHour, dailyMinute, bills, billDaysBefore, checkin, paydays, paydayEmail, checkinEmail, winsEmail, budgetAlerts, partner, partnerMinCents, quiet, quietStartHour, quietEndHour, timeZone }
users/{uid}/private/review          { askedOn: 'YYYY-MM-DD' }   # last store-rating request
users/{uid}/private/billHints       { snoozed: {[key]: 'YYYY-MM-DD'} }   # "Is X a monthly bill?" put off with Not now (key: category|note or amount)
users/{uid}/private/alerts          { month, levels: {[categoryId]: 'near'|'over'} }   # heads-ups already sent
users/{uid}/pushTokens/{fcmToken}   { platform, updatedAt }
subscriptions/{uid}                 { plan: 'single'|'couple', billing: 'monthly'|'yearly', expiresOn: 'YYYY-MM-DD', willRenew }   # MonthFin Pro, kept from the store by the server only; readable by the person
coach/{uid}                         { plan: 'free'|'pro', freeUsed, freeMonth: 'YYYY-MM', dayKey: 'YYYY-MM-DD', dayCount }   # Coach counters (freeUsed counts in freeMonth only); written only by askCoach
coach/{uid}/threads/{threadId}      { title, month, createdAt, updatedAt, messageCount }   # one chat; private to the person
coach/{uid}/threads/{threadId}/messages/{id}  { role: 'user'|'coach', text, chart?, createdAt }   # chart: { kind: 'bar'|'pie', title, bars: [{ label, amountCents, planCents|null }] }
```

Entry `type`: `expense | income | debt_payment | savings_deposit | savings_withdrawal | new_debt | adjustment`.

**Month summary rule:** every create, edit or delete of an entry must update `months/{YYYY-MM}` in the **same batched write** using `FieldValue.increment` (for an edit: subtract the old values, add the new; if the month changed, touch both months). Home and Activity read the month doc, not all entries. Keep this logic in one place: `src/lib/firebase/entries.ts`.

Account balances: computed from `openingBalanceCents` plus that account's entries (fine at this scale). If it gets slow, add a `balanceCents` field maintained the same way as the month doc.

### Firestore security rules

The real rules are in `firestore.rules`: members-only access to a household and its data, plus field-by-field validation of every document (types, allowed keys, cents as integers, entries only by members, month totals only through increments, private user docs limited to `streak`, `reminders`, `checkin`, `alerts`, `wins`, `review`, `billHints` (only a `snoozed` map) and `pushTokens`; `coach/{uid}/**` readable by that person only and written only by the `askCoach` function; the person may delete their own threads and messages (Past chats), never the counters; `users/{uid}.coachConsentAt` must be a timestamp and `coachNotes` a boolean; `removedFrom` can only be kept as it is or deleted by the person). **Any new collection, document or field needs a rule change**, otherwise writes fail with `permission-denied` (shown as a Metro warning from `reportWriteError`). Test rule changes in the Firestore emulator before deploying (`firebase emulators:exec --only firestore --project demo-monthfin "<test script>"`), then `firebase deploy --only firestore:rules --project monthfin`.

Joining a household (adding a uid to `memberIds` with an invite code) must not be possible for non-members under these rules. **Done:** a callable Cloud Function (Blaze plan) checks the invite code and adds the member server-side.

Invite codes: 6 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no 0/O/1/I/L), shown as `7KQ2PX` (no prefix; typed into 6 boxes with a moving cursor, `CodeBoxes`, which opens focused on the first box with the keyboard up; a pasted old-style `MF-7KQ2PX` still works), valid 48 hours. **People per household type (Josue's rule): Just me 1, Couple 2** (`MEMBER_LIMITS`, the same in `functions/src/logic.ts` and `src/features/settings/logic.ts`; a household without a type, or an old `family` one, counts as a couple). Family is no longer offered (MonthFin Pro); the rules refuse picking it, an old Family household keeps it until changed. With MonthFin Pro live (`PRO_LIVE`), `createInvite` also needs the owner's own paid Couple plan (`details.reason` `needs-couple`). The Invite page shows the type and count ("Couple · 2 of 2 people"). **Change plan** (owner only): tap that row, or "Change plan" under a full household's blurred code, to open `PlanSheet` (Just me / Couple); a plan smaller than the people already in can't be picked ("Remove someone first"); saving writes `households/{hid}.audience` (`updateHouseholdPlan`). The rules allow only the owner to change `audience`, never below the member count. Bigger plans will be paid through RevenueCat: `PLAN_PAYMENTS` in `src/features/settings/logic.ts` is off, so switching is free until then. **Only the owner** (who set up the household) gets a code (Josue's rule): members see "Only <owner> can invite people"; once the household is full (a "Just me" budget always is), the owner sees a blurred made-up code (`BlurredCode`, Skia) with why (`fullMessage`), and `createInvite` refuses (`failed-precondition`, `details.reason` `not-owner` / `full`; a full household's old codes are deleted). **Removing members:** the owner can remove anyone else (Remove on the Invite page, after asking) with `removeMember`; nobody can remove the owner. The removed person stays signed in; their `householdId` and `onboardedAt` are cleared and a `removedFrom` note is left (household and owner names only). Their app (right away, or at the next sign-in) shows `RemovedNotice` instead of "Who is this budget for?": "You're no longer in <household>", <owner> removed you, entries stay, "Start my own budget" or "I have a new invite code" (ask <owner> for one); either clears the note (`clearRemovedNote`; creating a household or joining one clears it too). With no household, every reminder scheduled on the phone is cancelled (`clearScheduledReminders`). The owner sees "<name> was removed" under the list; their entries stay. **A code works once** (Josue's rule): `joinHousehold` deletes it (both copies) in the same transaction as the join. **3 wrong codes** (not found or expired) per account pause joining for an hour (`joinAttempts/{uid}`, counted in the same transaction; cleared on a successful join; deleted with the account). The partner creates an account, then taps "I have an invite code" on "Who is this budget for?".

Cloud Functions (`functions/`, Blaze plan, region us-central1): `createInvite`, `joinHousehold`, `removeMember`, `deleteAccount` (callable over HTTPS with the user's ID token, from `src/lib/firebase/functions.ts`) and `notifyPartner` (Firestore trigger on new entries; sends FCM pushes to `users/{uid}/pushTokens`, deletes dead tokens). `askCoach` (callable, secret `ANTHROPIC_API_KEY`): checks `coachConsentAt` and the input (zod), counts the question in a transaction on `coach/{uid}` (refunded if Coach can't answer), reads the chat's last 6 messages, calls Claude (structured output), saves the thread and both messages, returns `{threadId, answer, chart, left}`. Errors: `failed-precondition` (no consent), `resource-exhausted` with `details.reason` `paywall` / `daily-cap` (only when limits are on), `unavailable` (decline, cut-off, API error). Its pure rules and the system prompt are in `functions/src/coach.ts` (+ `coach.test.ts`); limits there must match `src/lib/coach/constants.ts`. `deleteAccount` also deletes `coach/{uid}` and everything under it, `joinAttempts/{uid}` and `emailLog/{uid}`. Emails (secret `RESEND_API_KEY`): `sendVerifyEmail`, `sendPasswordReset` and the hourly `paydayEmails`, with texts and rules in `functions/src/email.ts` (+ `email.test.ts`); the payday job reads `recurring` across households (a collection-group index on `recurring.remind`). Pure rules in `functions/src/logic.ts` with `node:test` tests (`npm --prefix functions test` after `npm --prefix functions run build`). Deploy with `firebase deploy --only functions --project monthfin`. The app's Jest ignores `functions/`.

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
- Pay (`pay.ts`): `payBreakdown` (hourly from a salary = yearly / (hours x weeks); weekly = hourly x hours + 1.5 x hourly x overtime; daily = hourly x hours / 5; twice a month = yearly / 24), `grossPerPaycheck`, `compareTakeHome` (share kept, deductions, take-home a month and an hour).
- Affordability (`affordability.ts`): `usualMoneyLeft` (last 6 finished months, income - spending), `monthlyToSave` (rounded up to dollars, saving from next month through the target month), `checkAffordability` (share of what's left after other goals, the bigger of saving now and paying after), `firstDoableMonth`, `readyMonth`, `savingMilestones`.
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
- Large text (checked at Android font size 2.0 and iOS largest accessibility size): rows never cut names or amounts. With `useLargeText()`, the amount or status moves under the name, side-by-side stats stack, and `numberOfLines={1}` is dropped. Shared parts already do it (ListRow, NavHeader puts the title on its own line, SegmentedControl wraps two per line).
- Long lists (Josue's rule): show 10, then "View more (N more)" for the next 10 (`usePaged` / `pageOf` in `src/lib/hooks/usePaged.ts`, `<ViewMore />`). Used in All entries, Category detail, debt payments, Bills (both lists), Goals, Debts and savings (both lists) and Past chats (which also reads only what it shows, plus one, with `limit`). Lists edited as a whole (categories and budgets, the check-in plan, forms) and Home's Today (10, then All entries) stay as they are. Totals always count everything.
- Loading: a screen waiting for its data shows `<LoadingScreen />` (or `<Loading />` inside a list), never a blank page or a misleading $0. Hooks return `undefined` while loading.
- Crashes: the root `_layout.tsx` exports `ErrorBoundary`, which shows `ErrorScreen` ("Something went wrong", Try again). Nothing is reported anywhere.
- Picking a month (Josue's rule): always `MonthField` (tap the box, pick the year and month in the sheet), never a row with arrows on both sides. Goals and the Big purchase planner allow next month up to 10 years out.
- Back buttons on pages that a link or notification can open use `goBack()` from `src/lib/navigation.ts` (falls back to Profile/Home), not `router.back()`.
- Notifications never show amounts (lock screen, and push goes through Apple/Google servers).
- **Popups (Josue's rule): one design everywhere, never React Native's `Alert.alert`.** Use `src/lib/dialog`: `askYesNo` (Save ...?, YES filled green on top, NO outlined; must be answered), `confirmDanger` (delete or stop something: red "Delete" or another label, then Cancel; tapping outside or Android back = Cancel), `showNotice` (something went wrong or FYI: one OK; tone `warning` or `info`), or `showDialog` for anything else. Look: centered white card, radius 24, a round icon by tone (question mint, danger red trash, warning amber, info mint), title, message, full-width stacked buttons. On iOS a popup must open from the screen on top, so `Screen` has a `ScreenDialogHost` (on top while focused) and every sheet (`Modal`) that can ask something renders `<DialogHost />` inside its content; the root layout has a fallback host. A new sheet that asks a question needs its own `<DialogHost />`. Tests: `pressDialogButton('NO')`, `shownDialogs()`, `resetDialogs()`.
- **Missing fields (Josue's rule, everywhere):** Save / Continue / Calculate buttons are never greyed out for a missing field. Tapped, they show the message (red, `overInk`) **and outline the box it is about in red** (2px `overBar`), so the eye goes straight to it: `error` on TextField (a string shows under the box; `true` only outlines), DateField, MoneyInput, OptionField, CategoryField, CodeBoxes, AmountSheet; `MissingBox` for chips and the big amount (Quick add, Edit entry). When a message is about one box, outline that box (DebtFields: `DEBT_FORM_ERRORS`; Loan calculator: `readLoanForm`'s `field`; Pay: `problemField`). Typing in the box clears both. Warnings that aren't a missing field (late bills, tips, server errors) stay amber.
- Unsaved changes (Josue's rule, everywhere): any form where the user typed or changed something must ask "Save ...?" with **YES** (save, then leave) and **NO** (discard, then leave) before it is left by Cancel, Back, swipe, Android back or switching tabs. Use `useUnsavedChanges` / `askToSave` from `src/lib/hooks/useUnsavedChanges.ts` (they use `askYesNo`); popups ask from their Cancel and `onRequestClose`. Just opening a form is not a change. Sign in / sign up are exempt.
- Copy: plain, friendly, short. Say "money left", not "net cash flow". No guilt language.
- Never log or send financial data to third parties. No analytics in the MVP. **One exception, Coach:** after the person agrees in Meet Coach, `askCoach` sends the month summary (`buildCoachSummary`: totals and names, plus over-plan entries' amounts and notes only if they turned on "Let Coach see notes") and their question to Anthropic. Logs keep token counts only, never questions, answers or summaries.
- Commits: small, one feature each, message in the imperative ("Add Quick add amount pad").
- Before saying a task is done: `npx tsc --noEmit`, `npx expo lint` and `npx jest` pass, and the screen was checked on both iOS and Android.
- **Keep this file current (Josue's rule):** whenever a feature, screen, route, collection/field, dependency, Cloud Function or rule is added or changed, update the matching section here in the same change.

---

## Build order (milestones)

Done: 1-13 (plus the extras listed under "Added beyond the mockups"). 14: code side done; store release waits on Josue (below). 15 Coach: in progress.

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
14. **Polish and release**: empty states, loading and error states, accessibility pass, app icon and splash (done: Josue's logo, see Design system), EAS builds (`eas.json` ready; unused Android permissions blocked in `app.json`), store listings (drafts in `docs/`).

15. **Coach** (AI chat tab, design `MonthFin-Coach-workflow.pdf`), one step at a time: 1 decisions (done), 2 CLAUDE.md, privacy texts and `buildCoachSummary` + `useCoachSummary` (done), 3 `askCoach` function (done, deployed), 4 rules and delete account (done, deployed), 5 Coach tab (written, checked on both simulators up to Meet Coach; not committed. Meet Coach, chat with snapshot and suggestions, typing dots, offline and failure cards, daily-cap card, Past chats, MonthFin Pro sheet (`ProSheet`), also under /dev/components; the Profile privacy line mentions Coach), 6 Home card and Activity chips (done: `AskCoachCard` under the money card opens a new chat; `CoachChips` under Budget by category, from `activityQuestions`: up to two questions about the month shown, only for this month and the last 3 finished months with entries; `openCoach(question?)` opens Coach and sends it, after Meet Coach the first time; "Not now" drops the question), 7 emulator and device tests (done on simulators: prompt caching confirmed in the logs, rules pass in the emulator, charts checked on iOS, offline (not counted, Try again works), large text and Android checked; left: a real phone build, later), 8 RevenueCat (later).

Later (not MVP): paying for a bigger household plan (RevenueCat, `PLAN_PAYMENTS`); CSV import; other currencies; monthfin.com website; drag-to-reorder categories (needs a new package).

Waiting on Josue: an APNs key in Firebase (paid Apple Developer Program) so partner-activity push works on iPhone; real-device builds need the same account for signing. For the stores: run the first EAS Android build (it asks to create the signing keystore), a Google Play developer account, a contact email and a public privacy policy page (monthfin.com), and store screenshots from a demo account.

---

## When unsure

- Product questions (what a screen should do, money rules): check this file and `design/`; if still unclear, ask Josue instead of guessing.
- Library or API questions: check the current docs (docs.expo.dev, rnfirebase.io, firebase.google.com) rather than memory; APIs change between SDK versions.

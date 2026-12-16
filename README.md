# MonthFin

Your family's money, one month at a time. A mobile app (iOS and Android) where families type in
their own expenses, income, debts and savings. No bank connection, ever.

Built with Expo (SDK 58), React Native, TypeScript, Expo Router and React Native Firebase
(Auth + Firestore). Project rules for contributors and AI agents are in [CLAUDE.md](CLAUDE.md).

## Run it

Expo Go does **not** work (native Firebase). Use a development build:

```sh
npm install
npx expo run:ios        # builds and opens the iOS simulator
npx expo run:android    # builds and opens the Android emulator
npx expo start --dev-client   # later, just start the JS server
```

## Check it

```sh
npm run typecheck   # TypeScript
npm test            # Jest (money math must stay at 100% coverage)
npm run lint        # ESLint
npm run doctor      # Expo dependency health
```

## Firebase

- Project: `monthfin`. App configs: `GoogleService-Info.plist` (iOS), `google-services.json` (Android).
- Security rules: [firestore.rules](firestore.rules). Deploy with `firebase deploy --only firestore:rules`.

## Folders

```text
src/app/        routes only (Expo Router); each file renders a screen from src/features
src/features/   screens and their logic, by feature (auth, onboarding, home, ...)
src/components/ shared UI kit (Button, Card, Money, AmountPad, TabBar, ...)
src/lib/money/  pure money math + tests (no React, no Firebase)
src/lib/firebase/ Firestore paths, converters, auth and write helpers
src/lib/session/  who is signed in, their household, and the auth gate state
src/lib/notifications/ local reminders
src/theme/      design tokens (colors, type, spacing) and fonts
src/types/      shared TypeScript types for the data model
```

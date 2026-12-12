# Changeset: Expense Manager MVP Implementation

**Date:** 2026-12-12  
**Scope:** End-to-end Android (Expo SDK 58) MVP implementation covering Google Auth, Onboarding, Personal Expenses, Dashboard, Bill Splitting, Subscriptions, AI Bill Scanning, Insights teaser, Firestore Security Rules, and Unit Tests.

---

## 1. Project & Build Configuration

- **`package.json`**:
  - Switched entry point to `expo-router/entry`.
  - Installed Expo SDK 58 compatible dependencies: `expo-router`, `expo-linking`, `expo-constants`, `react-native-screens`, `react-native-safe-area-context`, `firebase`, `@react-native-google-signin/google-signin`, `expo-dev-client`, `zustand`, `react-native-paper`, `@expo/vector-icons`, `react-native-gifted-charts`, `react-native-svg`, `expo-linear-gradient`, `expo-image-picker`, `expo-image-manipulator`, `expo-file-system`, `expo-notifications`, `date-fns`, `@react-native-community/datetimepicker`, `@react-native-async-storage/async-storage`, `zod`, and dev dependencies `eslint`, `eslint-config-expo`, `@types/node`.
- **`app.json`**:
  - Added `scheme: "money"`, Android package `com.money.expensemanager`, and config plugins (`expo-router`, `@react-native-google-signin/google-signin`, `@react-native-community/datetimepicker`, `expo-image-picker`, `expo-notifications`).
- **`eas.json`**:
  - Added `development` (internal APK with `developmentClient: true`), `preview` (internal APK), and `production` profiles.
- **`.env.example` & `.gitignore`**:
  - Documented all 8 `EXPO_PUBLIC_*` environment variables (Firebase, Google Web Client ID, Gemini API key & model) and ignored `.env` in `.gitignore`.
- **`eslint.config.js`**:
  - Configured Expo flat ESLint config (`eslint-config-expo/flat`).
- **`firestore.rules`**:
  - Implemented owner-scoped rules for `users/{uid}`, `expenses`, `subscriptions`, exact-get-only `userLookup/{email}`, and member/pendingEmail-scoped `groups/{gid}`, `splitExpenses`, and `settlements`.

---

## 2. Constants, Types & Pure Business Logic (`src/`)

- **`src/constants/categories.ts`**: Fixed 14-category list (`food_dining`, `groceries`, `transport`, `shopping`, `bills_utilities`, `rent`, `entertainment`, `travel`, `health`, `education`, `subscriptions`, `personal_care`, `gifts_donations`, `other`) with labels, icons, colors, and `normalizeCategoryKey`.
- **`src/constants/currencies.ts`**: Currency table with `decimals` (default `INR`, includes `USD`, `EUR`, `GBP`, `JPY`, `AUD`, `CAD`, `SGD`, `AED`).
- **`src/constants/theme.ts`**: React Native Paper MD3 light theme (`appTheme` and `APP_COLORS`).
- **`src/types/index.ts`**: Shared TypeScript interfaces for `UserDoc`, `UserLookupDoc`, `PersonalExpense`, `SubscriptionDoc`, `GroupDoc`, `SplitExpenseDoc`, `SettlementDoc`, `UnifiedExpenseEntry`, and `ScannedBillDraft`.
- **`src/lib/money.ts`**: Integer minor-unit parsing/formatting (`parseToMinor`, `minorToDecimalString`, `formatMinor`) and proportional `computeScanBreakdown`.
- **`src/lib/dates.ts`**: `YYYY-MM-DD` date formatting, display formatting, and `getPeriodRange` for `this_month`, `last_month`, `last_3_months`, `this_year`, and `custom`.
- **`src/lib/splits.ts`**: `computeEqualSplits` (sorted remainder distribution), `validateAndComputeExactSplits`, and `validateAndComputePercentSplits` (rounding diff to largest share).
- **`src/lib/balances.ts`**: `getUserMemberId` (handles claimed placeholders), `computeGroupBalances` (zero-sum per group), and greedy `simplifyDebts`.
- **`src/lib/subscriptions.ts`**: `monthlyEquivalentMinor`, `yearlyEquivalentMinor`, `rollForwardRenewalDate`, and `computeSubscriptionTotals` (active only).
- **`src/lib/dashboard.ts`**: `buildUnifiedExpenses` (personal + user's split share), `filterUnifiedExpenses`, `computeCategoryPie` (top 6 + Other, breakdown-aware), and `computeSixMonthTrend`.

---

## 3. Services & Zustand Stores

- **`src/services/firebase.ts`**: Initializes Firebase App, Auth (`initializeAuth` + `getReactNativePersistence(AsyncStorage)`), and Firestore (`initializeFirestore` with `experimentalForceLongPolling: true`).
- **`src/services/auth.ts`**: Native Google Sign-In -> `signInWithCredential` -> ordered first sign-in setup (`users/{uid}`, `userLookup/{emailLower}`, claiming `pendingEmails` in `groups`), plus `updateUserProfile` and `signOutUser`.
- **`src/services/listeners.ts`**: Centralized Firestore listener lifecycle (`startUserListeners`, `stopAllListeners`), automatic past-due subscription roll-forward on open, and reminder rescheduling.
- **`src/services/expenses.ts`**: Personal expenses Firestore subscription and CRUD.
- **`src/services/groups.ts`**: Group/friend creation, email lookup, placeholder member management, split expense CRUD, settlement CRUD, and cascading group deletion.
- **`src/services/subscriptions.ts`**: Subscriptions Firestore subscription, CRUD, and `rollForwardPastDueSubscriptions`.
- **`src/services/notifications.ts`**: Local notification permission handling and `rescheduleSubscriptionReminders` (differentiating renew vs expire wording).
- **`src/services/gemini.ts`**: Isolated Gemini REST integration (`scanReceipt`) using `x-goog-api-key`, `responseMimeType: 'application/json'`, `responseSchema`, `zod` validation, 1 automatic retry on bad JSON, and typed error codes (`config_error`, `network`, `rate_limit`, `not_receipt`, `parse_error`).
- **`src/stores/*`**: `authStore`, `profileStore`, `expenseStore`, `groupStore`, `subscriptionStore`, `scanStore`, and `resetAllStores()`.

---

## 4. Screens & Navigation (`app/`)

- **Auth, Onboarding & Settings**:
  - `app/_layout.tsx` & `app/index.tsx`: Providers + `AuthGate` routing between `(auth)/login`, `(onboarding)`, and `(tabs)`.
  - `app/(auth)/login.tsx`: Continue with Google screen.
  - `app/(onboarding)/index.tsx`: 9-step onboarding wizard (welcome, currency, optional income, 0–60% savings goal, monthly budget with excess hint, guilt-free fun money with 10% suggestion, app goals, top 1–5 categories, notification permission).
  - `app/settings.tsx`: Read-only Google profile, currency picker with non-conversion warning, budget/savings/fun-money editing, reminder days/time, sign out, app version.
- **Dashboard, Expenses & Bill Scan**:
  - `app/(tabs)/_layout.tsx`: 5-tab navigation (Home, Expenses, Splits, Subscriptions, Insights).
  - `app/(tabs)/index.tsx`: Period chips, total spent + period delta, current-month budget bar (amber at 80%, red > 100%), category donut chart (tap slice to filter Expenses), 6-month bar trend, recent 10 transactions, empty state, and `AddScanFab`.
  - `app/(tabs)/expenses.tsx`: Date-grouped unified list (personal + split share badges), period + custom range + multi-category filters.
  - `app/expense/add.tsx` & `app/expense/[id].tsx`: Add/edit/delete personal expenses (drops `breakdown` if scanned category is manually changed).
  - `app/scan/index.tsx` & `app/scan/review.tsx`: Camera/Gallery capture, 1280px JPEG 0.7 compression, base64 read + immediate temp file deletion, editable review screen with currency/total mismatch warnings, "Save as my expense", and "Split this bill" handoff.
- **Splits**:
  - `app/(tabs)/splits.tsx`: You are owed / You owe summary + groups & 1-to-1 friends list.
  - `app/group/new.tsx` & `app/friend/new.tsx`: Create groups/friends with email lookup or name-only placeholders.
  - `app/group/[id]/index.tsx`: Simplified balances, quick settle links, split expenses & settlements lists, creator-only group delete.
  - `app/group/[id]/add-expense.tsx`: Equal, Exact (live remaining counter), and Percent (100% check) splits, plus scan prefill (`fromScan=1`) and edit mode.
  - `app/group/[id]/settle.tsx` & `app/group/[id]/members.tsx`: Record settlements and manage/link placeholder members.
- **Subscriptions & Insights**:
  - `app/(tabs)/subscriptions.tsx`: Monthly/yearly totals, active count, sections for Due in 7 days, Active, and Paused/Cancelled.
  - `app/subscription/add.tsx` & `app/subscription/[id].tsx`: Quick-pick brands, cycle selector, auto-renew toggle, pause/cancel/resume/delete.
  - `app/(tabs)/insights.tsx`: Static "Your money, understood" Coming soon screen displaying saved savings goal and fun money.

---

## 5. Verification

- `npx tsc --noEmit`: **Passed** (0 errors).
- `npx expo lint`: **Passed** (0 errors, 7 `@typescript-eslint/array-type` style warnings).
- Unit tests (`src/lib/__tests__/business-rules.test.ts`): **7/7 passed** (equal/exact/percent splits, zero-sum balances & debt simplification, claimed placeholder lookup, proportional scan breakdown, subscription totals & roll-forward, dashboard split-share accounting).

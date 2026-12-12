# Changeset: Premium dark UI redesign + logic/bug fixes

**Date:** 2026-12-12
**Scope:** Every screen rebuilt as a dark-only, minimal design system (shadcn/ui, Aceternity, Linear, Revolut and Raycast ideas brought to React Native). `react-native-paper` and `@expo/vector-icons` were removed completely. 40+ logic bugs were fixed across the business logic, services, Firestore rules and screens.

---

## Part A: UI/UX

### A1. Design language

| Token | Value | Usage |
|---|---|---|
| `background` | `#09090B` (zinc-950) | App canvas, tab bar, stack `contentStyle` (no white flashes) |
| `surface` | `#111114` | Cards, list groups, sheets |
| `surfaceElevated` | `#18181B` | Inputs, chips, pressed rows |
| `surfaceHover` | `#27272A` | Active tab pill, muted chart bars, progress tracks |
| `border` / `borderSubtle` | `#27272A` / `rgba(255,255,255,0.08)` | 1px hairlines everywhere |
| `text` / `textSecondary` / `textMuted` | `#FAFAFA` / `#D4D4D8` / `#71717A` | 3-step text hierarchy |
| `primary` / `primaryLight` | `#10B981` / `#34D399` (emerald) | Brand accent, focus rings, current-month bar, "owed to you" |
| `accent` | `#818CF8` (indigo) | Secondary accent, split tags, glow gradients |
| `success` / `warning` / `danger` | `#10B981` / `#F59E0B` / `#EF4444` | Each also has a `*Container` 14% tint for badges and banners |
| Primary button | White `#FAFAFA` on `#09090B` text | shadcn-style "inverted" primary. Emerald variant for money actions |

- **Category palette** (Tailwind 400s on dark): Food `#F87171`, Groceries `#34D399`, Transport `#60A5FA`, Shopping `#F472B6`, Bills `#FBBF24`, Rent `#818CF8`, Entertainment `#A78BFA`, Travel `#22D3EE`, Health `#2DD4BF`, Education `#38BDF8`, Subscriptions `#C084FC`, Personal care `#FB7185`, Gifts `#FB923C`, Other `#94A3B8`.
- **New tokens in `src/constants/theme.ts`:**
  - `SPACE`: 4-pt grid.
  - `RADIUS`: controls 12, cards 16, sheets 20–22, chips full.
  - `TYPE`: display 34–40/800 with −1.1 to −1.4 tracking; title 26/800; heading 17/700; overline 10–11/700 with +0.9–1.0 tracking.
  - Every money value uses `fontVariant: ['tabular-nums']`.
- **Icons:** Lucide only (`lucide-react-native`), strokeWidth around 2, picked per meaning rather than one generic set. Examples: House, ReceiptText, Split, CalendarSync, ChartSpline for tabs; HandCoins, ArrowRightLeft, UserRoundPlus, PiggyBank, PartyPopper, Hourglass, CirclePause, KeyRound, WifiOff, Sun, Crop, ShieldCheck.
- **Motion** (Reanimated 4):
  - staggered `FadeInDown` spring entrances on cards;
  - a spring-animated segmented-control thumb;
  - a scanning line and breathing corner brackets in the scan viewfinder;
  - a pulsing "analysing" orb;
  - FAB menu fade/slide with a dimmed backdrop.
- **Haptics:** selection haptics on chips, tabs, toggles and list rows; impact haptics on buttons and the FAB; success/error haptics on scan.

### A2. New shared components (`src/components/ui/`, exported from `index.ts`)

| Component | Description |
|---|---|
| `IconTile` | Tinted rounded-square icon holder: 10% fill and 20% hairline in the accent colour |
| `IconButton` | Square icon-only button in `outline`, `light` or `solid` variants |
| `TabHeader` | Large-title tab header with an emerald overline and a right-hand slot |
| `SegmentedControl` | iOS-style control with a spring-animated white thumb |
| `ListGroup` / `ListRow` | Grouped inset list (iOS Settings / Linear style) with hairline dividers, value, chevron and destructive variants |
| `Toggle` | Dark native switch with an emerald track and haptics |
| `UserAvatar` / `AvatarStack` | Initials avatar with a stable colour per name (photo when available), and an overlapping stack with "+N" |
| `FadeIn` | Staggered entrance wrapper |

Existing components that were updated:
- `PremiumButton`: uses the RN `ActivityIndicator`; no Paper.
- `CategoryPickerModal`: the Paper Dialog is now a native bottom sheet (grabber, 2-column tile grid, emerald selected state, Clear/Done).
- `DateField`: shows "Pick a date" for empty or invalid values.
- `AddScanFab`: animated menu, tap-outside backdrop, accessibility labels.

### A3. Screens

- **Root shell (`app/_layout.tsx`, `app/index.tsx`):**
  - Branded splash: "pockit." wordmark, gradient-bordered Wallet mark, emerald/indigo glow. It is an overlay, so the Stack never unmounts.
  - The "Firebase config missing" card uses the same look.
  - Stack transitions are `slide_from_right`, with `fade` for the auth, onboarding and tabs swaps.
- **Tab bar (`app/(tabs)/_layout.tsx`):** new icons (House, ReceiptText, Split, CalendarSync, ChartSpline), a pill behind the active icon, thicker stroke when focused, safe-area-aware height, a hairline top border and haptics on tab press.
- **Home (`app/(tabs)/index.tsx`):**
  - Greeting that changes with the time of day, with the date as an overline, and an avatar ring that opens Settings.
  - Hero card: total spent at 40pt, a change badge (% vs the previous period, with arrow icons and an "unchanged" state), and a budget pace line ("₹X/day left" or "₹X over").
  - Quick action tiles: Scan, Add, Split.
  - "Where it went": a stacked category bar plus a ranked list of categories with % and amount. This replaces the generic donut chart.
  - Custom 6-month bar chart: the current month is an emerald gradient, the other months are zinc, with compact value labels and the average.
  - Recent transactions use `IconTile`s and show "your share of …" for splits.
- **Expenses (`app/(tabs)/expenses.tsx`):**
  - `TabHeader` with a filter `IconButton` and a count badge.
  - New search across title, note and group.
  - Period chips, plus removable chips for the active category filters.
  - A summary strip with the number of entries and the total.
  - Grouped inset day sections with daily subtotals and a "SPLIT" tag on split rows.
  - Empty states change with context (no results vs. nothing in this period).
- **Splits tab:**
  - Net balance hero with an owed/owe ratio bar, plus separate lines for other currencies.
  - Separate Groups and Friends sections (balances first, then A–Z), each row with an `AvatarStack` and a coloured status.
- **Group detail:**
  - Balance hero with group spend and your share, plus Add and Settle buttons.
  - Scrolling member chips that show each person's balance.
  - "Who owes whom" rows (avatar → avatar) with a Settle shortcut.
  - A single activity timeline of expenses and settlements, showing "you lent / you owe" per row. Hold a row to delete it.
- **Split expense form:**
  - Large amount field, side-by-side category and date fields, and "Paid by" avatar chips.
  - Equally / Exact / Percent `SegmentedControl` with a live allocation progress bar.
  - Custom checkbox participant rows.
  - Currency banner when a scan's currency differs from the group's, and a sticky footer button.
- **Settle up:** payer and receiver avatars with a swap button, member chip pickers, a "Use full amount" hint and an emerald "Record ₹N" button.
- **Members, New group, Add friend:**
  - `ListGroup` rows showing Linked / Invite pending / Name only status.
  - A native modal for editing members.
  - A live avatar preview while adding a friend.
- **Subscriptions tab:**
  - Monthly spend hero with three stats (per year, active, due in 7 days).
  - "Renewing soon", "Active" and dimmed "Paused, cancelled & ended" sections.
  - Monogram tiles, and day badges: amber when 3 days or fewer, red when expired.
- **Subscription add/detail:**
  - Grid of 8 quick-pick tiles with monograms (no brand logos).
  - Billing cycle `SegmentedControl`, a "≈ X a month" hint and an auto-renew `Toggle`.
  - Detail hero with a status pill, a `ListGroup` of details, and a Manage group (Pause/Resume/Cancel) plus Delete.
  - Edit opens from the header.
- **Insights:**
  - Aceternity-style gradient hero ("Your money, understood.").
  - Plan strip that uses only real profile data: the savings goal bar and fun money.
  - Three locked preview cards with placeholder skeleton bars and no made-up numbers.
- **Scan:**
  - Viewfinder with an animated scanning line and corner brackets.
  - A 4-step "Analysing with Gemini" checklist with a Cancel button.
  - Tips list.
  - A separate error card for each error type, with Open Settings / Enter manually actions.
- **Scan review:**
  - Total hero with a Gemini badge, and amber banners for currency or total mismatches (with a one-tap "Use ₹X").
  - Inline-editable line items, an Adjustments list group and a sticky Save/Split bar.
  - The group to split with is chosen in a native bottom sheet.
- **Settings:**
  - Profile card.
  - A currency row that opens a bottom sheet.
  - Inline rows for budget, savings % and fun money.
  - Reminder lead time as a `SegmentedControl`, and a time input.
  - Success and error banners, and a destructive Sign out row.

---

## Part B: Bugs and logic fixes

The format is **Symptom → Root cause → Fix**. Tests are in `src/lib/__tests__/audit-fixes.test.ts`.

### B1. Money and splits
1. **`parseToMinor`** turned "1.005" into 100 (instead of 101) and accepted "0x10" and "1e3". → It multiplied floats and used `Number()`. → It now parses the decimal string exactly with round-half-up at the currency's precision. Negative, hex, exponent, NaN and Infinity input all return 0. *(tested)*
2. **Percent split** accepted NaN and negative percents (150 / −50). → `NaN > 0.01` is false, so the check never fired. → It now requires finite values ≥ 0. *(tested)*
3. **Exact split** accepted negative shares that added up to the total. → It now rejects negative and non-finite shares, and totals ≤ 0. *(tested)*
4. **A duplicate member** in a split received two shares. → Exact and percent splits now throw, and the equal split removes duplicates. *(tested)*
5. **Split expenses whose shares didn't add up to the total** could be saved, which broke zero-sum balances. → The new `assertSplitsMatchTotal` runs in `addSplitExpense` and `updateSplitExpense`. *(tested)*

### B2. Balances and dashboard
6. **A user who is both a direct member and a claimed placeholder** had their balance split across two entries. → `computeGroupBalances` now merges entries that share a uid (`getUserMemberIds`, `buildMemberAliasMap`). *(tested)*
7. **The dashboard missed your share** under a claimed placeholder. → It now adds up your share across all of your member ids. *(tested)*
8. **The category breakdown went stale** after a scanned expense's amount was edited. → The pie chart only uses the breakdown when it adds up to the amount. The edit screen now also clears the breakdown when the amount changes, not only when the category changes. *(tested)*
9. **A custom date range ending before its start** matched nothing. → The dates are swapped in `getPeriodRange`, and the Expenses screen swaps them too. *(tested)*
10. **Mixed currencies were added together.** Home, Expenses and Splits summed USD cents with INR paise and labelled the result with the profile currency. → Home and Expenses totals now only include the home currency (Expenses notes "+ other currencies"). Splits keeps a total per currency.

### B3. Subscriptions
11. **Renewal dates drifted** (Jan 31 → Feb 28 → Mar 28 and so on), leap-day dates moved, and weekly plans more than 240 cycles overdue stayed in the past. → `rollForwardRenewalDate` now counts cycles from an anchor date, with no iteration cap. *(tested)*
12. **Even with that fix, saving lost the original day of the month.** → A new optional `renewalAnchorDate` field is stored and kept by roll-forward, resume and unchanged edits.
13. **Roll-forward ran only once per session**, so plans that went past due while the app was open stayed past due. → It now runs on every snapshot, with an in-progress guard to prevent write loops.
14. **Roll-forward writes ran one at a time**, so while offline only the first subscription rolled. → They now run in parallel with `Promise.all`.
15. **Expired fixed-term plans counted toward spend** and showed up in "due in 7 days". → New `isSubscriptionExpired`; totals and the tab ignore expired plans. *(tested)*
16. **A plan saved or resumed with a past renewal date** showed as overdue and had no reminder. → The date is rolled forward on save and on resume. A past expiry date with auto-renew off is rejected.
17. **The subscription edit form was empty** after a deep link or cold start, so saving could write an empty date. → The form now fills from the latest document when you tap Edit.
18. **"Not found" flashed after delete**, and offline the delete hung. → The screen keeps a snapshot of the subscription, navigates away right after you confirm, and shows an alert if the delete fails.

### B4. Notifications and listeners
19. **Duplicate reminders** when two reschedules ran at the same time. → Reschedules now run one at a time, and an outdated one stops early.
20. **The Android notification channel was only created during onboarding**, so reminders were dropped for users who granted permission later. → The channel is created before every schedule.
21. **A reminder set for 00:30 fired at 9:00** (`Number('00') || 9`). → New `parseReminderTime` keeps midnight. *(tested)*
22. **Subscriptions added less than N days before renewal got no reminder.** → The reminder falls back to the latest lead time that is still in the future (`computeReminderTrigger`). *(tested)*
23. **The previous account's reminders kept firing after sign-out.** → `cancelAllSubscriptionReminders()` now runs in `signOutUser`.
24. **Reminders were never scheduled on a cold start**, or when settings changed on another device. → `syncReminders()` now runs on subscription snapshots and on profile reminder or currency changes.
25. **A listener error left an endless spinner** (no error callbacks). → Every listener now has an error handler that stops loading. A group that fails to load is marked as loaded and empty.
26. **Expenses and settlements of a deleted group stayed in the cache.** → The new `removeGroupData` clears them.

### B5. Auth and navigation
27. **Returning users briefly saw onboarding after sign-out and sign-in.** → `profileStore.reset()` set `loading:false`. It now sets `loading:true`, and the gate also sets loading before `setUser`.
28. **The first-sign-in setup ran twice at the same time** (`signInWithGoogle` and the AuthGate both called it). → The two calls now share one run per uid.
29. **Signing out during setup still started listeners for the old user.** → The uid is re-checked after the await, and a ref ignores repeat events for the same uid.
30. **Back from the login screen returned to signed-in tabs.** → The gate clears the navigation history (`dismissAll`) before redirecting to login or onboarding.
31. **The AuthGate unmounted the whole navigator** on every sign-in and risked navigating before mount. → The splash is now an overlay, and redirects wait until the app is ready.
32. **The display name became an empty string when the email was empty.** → It falls back to "User".
33. **Back after saving a scanned bill or deleting a group** led to a second copy of the tabs. → Uses `router.dismissTo` / `router.back()` instead of `replace`.

### B6. Groups service and Firestore rules
34. **Adding an existing member's email** overwrote their entry and reset their name, and duplicate pending emails were allowed. → `addMemberToGroup` checks the existing members first. `createGroup` skips duplicate emails and the creator's own email.
35. **Editing a placeholder member left the old email pending**, so it could link the wrong person, and clearing an email never removed it. → `updatePlaceholderMember` keeps `pendingEmails` in sync and deletes the email field when it's cleared.
36. **A non-creator who tried to delete a group** wiped every expense, then failed on the group itself. The deletes were also non-atomic. → Creator check first, then `writeBatch` chunks of 450.
37. **Settlements** allowed amounts ≤ 0 and payer equal to receiver. → Both are rejected.
38. **Update calls failed** with "Unsupported field value: undefined". → `withDeletedUndefined` turns a top-level undefined into a field delete.
39. **Firestore rules:**
    - members can no longer change `createdBy` or remove other people;
    - invitees can only add themselves;
    - invites and user lookup require a verified email;
    - `createdBy` must be the caller and can't change;
    - amounts must be integers > 0;
    - a settlement's payer and receiver must differ.

### B7. Gemini scan
40. **Receipts without tax, discount or subtotal fields always failed** with parse_error. → The schema treated missing fields as invalid; it now accepts them as absent. A missing `total` also no longer crashes.
41. **A discount printed as −50 was lost.** → The absolute value is used.
42. **There was no timeout or cancel**, and leaving the screen mid-scan still navigated to review. → 45 s timeout, `AbortController` support (`ScanReceiptOptions { signal, timeoutMs }`), a Cancel button, and a check that the screen is still open.
43. **Retries:** retries now cover parse errors, network errors and 5xx with backoff. 429, 4xx, timeout and abort are no longer retried. 401, 403 and 404 map to `config_error`.
44. **Bad currency or date values from Gemini** ("₹", "Rs", 2026-13-45) are normalised.
45. **Temp files and gallery photos:** the source photo was never deleted on error, and the code could call delete on the user's original gallery image. → Cleanup runs in `finally` and only deletes files inside the app cache.
46. **Double taps** opened the camera twice or started two scans. → A guard is set synchronously before anything else runs.
47. **Prices on the review screen couldn't be edited** (typing "1" became "1.00" instantly). → Each row keeps the raw text the user typed.
48. **A "totals don't match" warning showed when there were no line items**, and a currency warning showed for "₹". → Both fixed.

### B8. Screen-level crashes and guards
49. **Passing a string icon such as `icon="account-group-outline"` to `EmptyState` would crash React Native** (it's rendered as raw text) on the Splits and Subscriptions screens. → They now pass Lucide elements.
50. **A possible infinite re-render loop:** zustand selectors returned a new `[]` on every call (`?? []`). → They now return constant empty arrays.
51. **Deep links or cold starts left forms empty:** settle, split-expense, and subscription edit filled their fields once at mount. → They now fill in once the data arrives. An edit link no longer opens a blank "Add" form that creates duplicates.
52. **"Settle" could show "NaN"** from a bad `amountMinor` parameter. → The parameter is validated.
53. **Double-submit:** every create and save form now has a `useRef` guard as well as a loading state.
54. **Fun money could never be cleared** once set, and invalid reminder times silently became 09:00. → Both fixed in Settings.
55. **Cancelling a subscription or deleting a settlement** happened without confirmation. → Both now ask first.
56. **Clear email validation** messages added: format, duplicates, and "that's you".

---

## Part C: Dependencies and tooling

- **Added** `react-native-worklets@0.13.0`. It is a required peer of Reanimated 4 and must be a direct dependency for native autolinking. `npm install` needed `--legacy-peer-deps` because of an existing optional peer conflict between `react-dom` and `react`.
- **Removed** `react-native-paper` and `@expo/vector-icons`. Nothing uses them any more, and expo-doctor flagged the missing `expo-font` peer for vector-icons.
- **Added scripts:** `npm test` (node:test with a TS loader in `src/lib/__tests__/setup.mjs`) and `npm run typecheck`.

## Part D: Verification

| Check | Result |
|---|---|
| `npm test` | 26/26 pass (7 existing + 19 new) |
| `npx tsc --noEmit` | 0 errors |
| `npx expo lint` | 0 errors, 0 warnings |
| `npx expo-doctor` | 20/20 checks passed |
| On-device / simulator run | **Not done.** The app needs a development build (Google Sign-In and Reanimated are native) and Firebase `.env` values. Animations, the bottom sheets and the scan flow still need checking by eye. |

## Part E: Known limitations / follow-ups
- **Group members map:** Firestore rules can't loop over the members map, so an invited user can still edit the other existing member entries during a claim.
- **Scan currency precision:** scan amounts are read with the **user's** currency precision (by design: a bill in another currency gets a warning but no conversion). There is no FX conversion anywhere.
- **Subscription currency:** subscriptions have no currency field of their own, so changing the display currency re-labels the existing amounts.
- **Category filter total:** when Expenses is filtered to one category, a mixed scanned bill adds its whole amount to the filtered total.

---

## Part F: Rebrand to Pockit (follow-up)
- **`app.json`**:
  - `name`: "Pockit"
  - `slug` and `scheme`: `pockit` (deep links are now `pockit://`)
  - Android package: `com.pockit.app` (was `com.money.expensemanager`)
  - Camera and photo permission prompts now say "Pockit"
- **`package.json` / `package-lock.json`**: name changed to `pockit`.
- **In-app branding**:
  - splash wordmark is now "pockit."
  - login badge reads "POCKIT · PERSONAL FINANCE"
  - onboarding welcome copy says "Pockit"
  - Settings footer reads "Pockit · vX"
- **`eas.json`**: each build profile (`development`, `preview`, `production`) now sets `environment`, so EAS builds load env variables from the EAS environment with the same name.
- **Firebase impact**: register the Android app in Firebase with package `com.pockit.app` and its SHA-1. An Android app registered under the old package name will not work for Google Sign-In.

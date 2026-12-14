# 2026-12-14 — Privacy, account deletion, scanning "coming soon", and how updates ship

One entry for everything done on 14 December 2026 (it replaces the two earlier drafts from the same day). It describes the app **as it is now**.

**Context:** Android only. The app is shared as an **APK from our own website**, not on Google Play yet. Firebase stays on the **free (Spark) plan**.

---

## 1. How updates reach users

This is the update system from commit `9ec5cc4` (12 Dec). It is unchanged and still in use.

### Small changes: code only (JS/TS, screens, text, logic, styles)

- Publish with `eas update`. **No rebuild and no new APK.**
- Every installed app checks for an update when it opens and when it comes back to the foreground (at most once a minute), and downloads it in the background (`src/hooks/useOtaUpdates.ts`).
- It switches to the new version at a quiet moment: within 5 seconds of opening, or the next time the app is resumed. Users see nothing and keep their data.
- Command (testers' builds use the `preview` channel, see `eas.json`):
  ```bash
  npx eas-cli@latest update --channel preview --environment preview --message "What changed"
  ```

### Big changes that need a rebuild (new APK)

- An update only reaches builds with the same **fingerprint** (`runtimeVersion: { policy: "fingerprint" }` in `app.json`). The fingerprint changes when native things change:
  - adding, removing or upgrading a package with native code (anything installed with `npx expo install`);
  - `app.json` (permissions, plugins, icon, package name, version);
  - **`package.json` scripts and the root `.gitignore`** (both are included in the fingerprint; learned the hard way today);
  - the Expo SDK version.
- Check before publishing: `npx expo-updates fingerprint:generate --platform android` and compare its `hash` with the last build's. If they differ, a rebuild is needed: phones on older builds would **ignore** an `eas update`.
- Steps:
  1. `npx eas-cli@latest build -p android --profile preview` (APK; the build number goes up by itself).
  2. Put the APK on the website.
  3. Install the new APK on your own (admin) phone and open **Settings → Admin → App version**.
  4. Paste the APK's download link, optionally add a message, and tap **Require build N**.
- Every phone on an older build then sees a full-screen **"New version available"** screen with a **Download update** button for that link, including on the login screen (`src/components/UpdateRequiredScreen.tsx`). Installing the APK over the old app keeps the account and data. Admins are never blocked. **Stop requiring** removes the screen.

### Note for a future Play Store release

Google Play doesn't allow apps to update themselves from outside Play. Before publishing there, point the update button at the Play listing instead of an APK link. This was built today and then taken back out for now; it's commit `b15cf25` in git history.

---

## 2. Account deletion (Settings → Delete account)

Runs inside the app, so it needs no paid plan (`src/services/accountDeletion.ts`, `src/lib/accountDeletion.ts`, `deleteMyAccount` in `src/services/auth.ts`).

1. A warning explains what will happen, and the user confirms with **Delete forever**.
2. The user confirms their Google account again. Firebase requires a recent login to delete a sign-in, and nothing is deleted if this fails or the user picks a different account.
3. **Groups** (done first, so a problem with the database rules stops it before personal data is gone):
   - a group only they are in, and which they created, is deleted with its expenses and settlements;
   - in a shared group, their entry becomes **"Deleted user"** (no account link, no email) so friends' balances stay correct. They leave the group, and if they created it, ownership passes to another member;
   - pending invites to their email are removed.
4. Their expenses, subscriptions, feedback, email lookup and profile are deleted.
5. Their sign-in is deleted. Reminders and local data on this phone are cleared, Pockit is disconnected from their Google account, and they are signed out.

There is also a public **web page** for deletion requests without the app (see section 5).

## 3. One-time agreement screen (18+, terms, privacy)

- `src/components/LegalConsentScreen.tsx`, shown from `app/_layout.tsx` to every signed-in user, new and existing, until they agree.
- It summarises how data is handled, links the Privacy Policy and Terms, and asks them to tick **"I'm 18 or older, and I agree to the Terms of Use and Privacy Policy."** Users can also sign out instead.
- The answer is saved on their account as `legal: { version, ageConfirmed, acceptedAt }`, so it isn't asked again on other phones.
- To ask everyone again after a big policy change, increase `LEGAL_VERSION` in `src/constants/legal.ts`.
- The login screen shows "For ages 18+ · Privacy Policy · Terms of Use". Settings has a **Privacy & data** section with both links.

## 4. Bill scanning: "releasing shortly"

- Switched off with `BILL_SCAN_ENABLED = false` in `src/constants/features.ts`.
- The Scan screen shows a **"Releasing shortly"** page that explains what scanning will do, with an **Add expense manually** button (`src/components/ScanComingSoon.tsx`). No photo is taken and **nothing is sent to Google's AI, so there is no cost**.
- Scan buttons stay visible with a **SOON** tag: the + menu, Home's quick actions and the empty-Home button. Login lists "AI bill scanning · coming soon". The agreement screen and privacy policy describe it as coming soon.
- The API key has been taken **out of the app**. Earlier builds had it inside, which let anyone extract and use it. When scanning launches, the app will call a server function, `scanBill` in `functions/`, which holds the key, requires sign-in, accepts only Gemini models and limits each user to 60 AI calls a day.
- **To launch scanning later:**
  1. Move Firebase to the Blaze (paid) plan and turn on billing for the AI key.
  2. Store the key on the server: `firebase functions:secrets:set GEMINI_API_KEY`.
  3. Deploy the server: `firebase deploy --only functions`.
  4. Set `BILL_SCAN_ENABLED = true` and publish an update (code only, no rebuild).
  5. Update the privacy policy's scanning section, then increase `LEGAL_VERSION` so users agree again.

## 5. Public legal pages (`legal/`)

- `privacy`, `terms`, `delete-account` and an index page, served free from Firebase Hosting at `https://<project-id>.web.app`.
- Your name, contact email, city and effective date come from `.env` (`LEGAL_OWNER_NAME`, `LEGAL_CONTACT_EMAIL`, `LEGAL_CITY`, `LEGAL_EFFECTIVE_DATE`). They are filled in automatically when you deploy, by `scripts/build-legal.mjs` (it reads `.env` itself) into the gitignored `legal/dist/`, so they never go into git. To preview the pages without deploying, run `node scripts/build-legal.mjs` and open the files in `legal/dist/`.
- The privacy policy covers what's collected and why, who sees it, how long it's kept, user rights, 18+ only, security, and a grievance contact (India's IT Rules and DPDP Act). **Have a lawyer review it before a public launch.**

## 6. Database rules (`firestore.rules`)

Added for account deletion:

- users may delete their own `feedback/{uid}` and their own `userLookup/{email}`;
- a group's creator may hand ownership to another remaining member;
- an invited (not yet joined) user may remove their own email from a group's invite list.

Firebase confirmed these rules compile (a dry run that published nothing).

## 7. Admin email kept out of the app

- The app used to contain the admin email in readable form (`EXPO_PUBLIC_ADMIN_EMAILS`). It now ships only a salted SHA-256 hash (`EXPO_PUBLIC_ADMIN_EMAIL_HASHES`) and hashes the signed-in user's email to decide whether to show the admin panel (`src/lib/admin.ts`, pure-JS `src/lib/sha256.ts`, so no new native module and no rebuild).
- Admin rights are still enforced by the database rules, which get the real list from `ADMIN_EMAILS` in `.env` (renamed from `EXPO_PUBLIC_ADMIN_EMAILS`; the old name is still read). `npm run rules:sync` prints the matching hash line if `.env` is out of date.
- The hash is set in `.env` and in EAS (development, preview, production). If you add or change an admin: edit `ADMIN_EMAILS`, run `npm run rules:deploy`, then copy the printed `EXPO_PUBLIC_ADMIN_EMAIL_HASHES` into `.env` and EAS and publish an update.
- Checked: an exported Android bundle contains the hash and not the email.

## 8. Old AI key

The build 2 APK contains the old AI key (it was built before the key moved out of the app). That key was deleted in Google AI Studio on 14 Dec 2026, so it no longer works. Any future key must live only in the server function's secret.

## 9. Other fixes

- The login screen no longer claims "Bill photos are never stored". It now only says data is private and synced to the account.
- `.env.example` lists the new `LEGAL_*` values. The AI key is now `GEMINI_API_KEY`, used only for the live test and never `EXPO_PUBLIC_`.

---

## One-time setup, in this order (all free)

1. **Database rules.** Do this before publishing the app update, or account deletion fails at its first step:
   ```bash
   npm run rules:deploy
   ```
2. **Legal pages.** Fill the `LEGAL_*` values in `.env`, then:
   ```bash
   firebase deploy --only hosting
   ```
3. **App update.** This is code only (fingerprint unchanged), so no rebuild:
   ```bash
   npx eas-cli@latest update --channel preview --environment preview --message "Account deletion, terms, scanning coming soon"
   ```
4. **Later:** delete and replace the old AI key, because it was inside earlier builds. Remove `EXPO_PUBLIC_GEMINI_API_KEY` from the EAS environment variables.

Don't run a plain `firebase deploy`: it would also try to deploy the scanning server, which fails on the free plan. Always use `--only`.

## Not done / not verified

- Not tried on a phone yet: the agreement screen, account deletion and the coming-soon screen.
- The rules and legal pages aren't deployed, and the update isn't published.
- No "download my data" button (not required yet).
- Google Play items for later: data safety form, financial features declaration ("no financial features"), 12 testers for 14 days, and the update button pointed at Play.

## Verification

- `npx tsc --noEmit` and `npx expo lint`: clean.
- `npm test`: 86 pass (incl. SHA-256 vs Node crypto and admin hash parity), including group-deletion planning and the "no tech names on screen" check. `npm --prefix functions test`: 2 pass.
- The Android fingerprint matches commit `cf9ce70`, so builds from then accept this as an over-the-air update.

## Commits

`b15cf25` (compliance), `288a6c8` (fingerprint fix), `31aed6b` (free plan), plus this one (APK update screen restored, changelog).

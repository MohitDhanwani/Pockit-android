# 2026-12-14 — Google Play compliance (Android)

Gets the Android app ready for Google Play review and India's data rules.

## What changed for users

- **Delete account** in Settings (Settings → Delete account). Deletes the account, profile, expenses, subscriptions, feedback and scan history. Groups only they belong to are deleted; in shared groups their member entry becomes "Deleted user" (no uid, no email) so friends' balances stay correct, and group ownership moves to another member.
- **Agreement screen** shown once to every user (new and existing): confirms 18+ and accepts the Terms of Use and Privacy Policy. Saved on the account as `legal: { version, ageConfirmed, acceptedAt }`. Bump `LEGAL_VERSION` in `src/constants/legal.ts` to ask again after a material change.
- **Privacy policy / terms links** on the login screen, the agreement screen and Settings.
- **Honest scan wording**: login and scan screens now say bill photos are read by Google's AI and not kept by Pockit (previously "never stored").
- **Forced update** now sends users to Google Play; the APK download link was removed (Play doesn't allow updating from elsewhere).

## Server (new `functions/`)

- `scanBill` (asia-south1): holds the Gemini key as the `GEMINI_API_KEY` secret, builds the prompt server-side, requires sign-in, allows only `gemini-*` model ids, caps each user at 60 model calls a day (`scanUsage/{uid}`, no client access). Returns the model's `{ status, body }` so the app's retry and model-fallback rules are unchanged.
- `deleteAccount` (asia-south1): server-side deletion described above, then deletes the sign-in.
- The app no longer contains `EXPO_PUBLIC_GEMINI_API_KEY`; `src/services/gemini.ts` calls `scanBill` through a swappable transport (tests mock it).

## Public pages (new `legal/`)

`privacy`, `terms`, `delete-account` (the web deletion link Play requires) and an index. `scripts/build-legal.mjs` fills owner name, contact email, city and effective date from `.env` (`LEGAL_*`) into `legal/dist/` (gitignored); it runs automatically before `firebase deploy --only hosting`, which publishes to `https://<project-id>.web.app`.

## Deploy order

1. Firebase project on the Blaze plan; Gemini key's project on paid billing.
2. `firebase functions:secrets:set GEMINI_API_KEY` then `firebase deploy --only functions` (installs and tests `functions/` first).
3. Fill `LEGAL_*` in `.env`, then `firebase deploy --only hosting`.
4. Publish the app update (`eas update`) — JS only, no new native code.
5. Rotate the old Gemini key (it shipped inside earlier builds).

## Keeping OTA updates working

`package.json` scripts and the root `.gitignore` are part of the build fingerprint (`runtimeVersion: fingerprint`). Changing either makes installed builds ignore `eas update`, so the new deploy commands live in `firebase.json` predeploy hooks and the legal build's ignore rule in `legal/.gitignore`. Server tests run with `npm --prefix functions test`.

## Verification

- `npx tsc --noEmit`, `npx expo lint`: clean.
- `npm test` (79 app tests) and `npm --prefix functions test` (4 server tests) pass (new: server transport, error-status mapping, daily limit message, timeout, key absent from the app; deletion anonymises, re-owns, deletes solo groups, forgets invites).
- Android fingerprint matches the previous commit, so installed builds accept this as an OTA update.
- Not run against a real device or deployed functions yet.

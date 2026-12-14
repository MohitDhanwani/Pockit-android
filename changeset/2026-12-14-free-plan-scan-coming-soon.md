# 2026-12-14 — Free Firebase plan: scanning "coming soon", deletion in the app

Follows [2026-12-14-play-store-compliance.md](./2026-12-14-play-store-compliance.md). The project stays on Firebase's free (Spark) plan for now, so nothing may depend on server functions.

## Bill scanning: releasing shortly

- `BILL_SCAN_ENABLED = false` in `src/constants/features.ts`.
- The scan screen shows a "Releasing shortly" page (`src/components/ScanComingSoon.tsx`) with an "Add expense manually" button. No photo is taken and nothing reaches the AI service, so it costs nothing.
- Entry points stay visible with a "SOON" tag: the + menu, Home's quick actions and the empty-state button. Login lists "AI bill scanning · coming soon". The agreement screen and privacy policy describe scanning as coming soon.
- `functions/` now holds only the parked `scanBill` server. To launch scanning: move to the Blaze plan, `firebase functions:secrets:set GEMINI_API_KEY`, `firebase deploy --only functions`, set the flag to `true`, publish an update.

## Account deletion, in the app

- `src/services/accountDeletion.ts` + `src/lib/accountDeletion.ts` replace the server function. Flow: fresh Google login (so the sign-in can be deleted) → groups (delete solo groups I own, otherwise anonymise my entry as "Deleted user", leave, hand ownership to another member, forget invites to my email) → expenses, subscriptions, feedback, email lookup, profile → delete the sign-in → clear device leftovers and sign out.
- Groups go first, so if the new rules aren't deployed it fails before personal data is deleted.

## Database rules (`firestore.rules`)

- Owners may delete their own `feedback/{uid}` and their own `userLookup/{email}` (also when it doesn't exist).
- A group's owner may hand ownership to another remaining member.
- An invited (not joined) user may remove their own email from a group's invite list and anonymise the matching entry.

Deploy with `npm run rules:deploy` (works on the free plan) **before** publishing the app update.

## Verification

- `npx tsc --noEmit`, `npx expo lint`: clean. `npm test` and `npm --prefix functions test` pass (new: group deletion planning).
- Android fingerprint unchanged from the previous release commit, so installed builds accept it as an OTA update.
- Rules not deployed or exercised against Firestore; deletion not tried on a device.

/**
 * Bump when the terms or privacy policy change in a way users must agree to again:
 * everyone below this version sees the agreement screen once more.
 */
export const LEGAL_VERSION = 1;

/** The legal pages are served from this project's web hosting (see legal/ and firebase.json). */
const SITE =
  process.env.EXPO_PUBLIC_LEGAL_SITE_URL?.replace(/\/+$/, '') ||
  `https://${process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? 'pockit'}.web.app`;

export const PRIVACY_URL = `${SITE}/privacy`;
export const TERMS_URL = `${SITE}/terms`;
export const DELETE_ACCOUNT_URL = `${SITE}/delete-account`;

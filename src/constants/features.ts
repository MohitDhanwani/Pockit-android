/**
 * Bill scanning is shown to users as "coming soon" until it's switched on. While
 * off, nothing is sent to the AI service, so it costs nothing. To launch it:
 * deploy the scanBill server function (functions/, needs Firebase's paid plan),
 * set this to true and publish an update.
 */
export const BILL_SCAN_ENABLED = false;

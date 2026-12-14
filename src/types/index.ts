import { CategoryKey } from '../constants/categories';

export type AppGoal =
  | 'track_spending'
  | 'split_friends'
  | 'track_subscriptions'
  | 'save_more';

export interface UserProfileData {
  monthlyIncomeMinor?: number;
  savingsGoalPercent: number;
  monthlyBudgetMinor: number;
  funMoneyMinor?: number;
  goals: AppGoal[];
  topCategories: CategoryKey[];
}

export interface UserSettingsData {
  reminderDaysBefore: number;
  reminderTime: string; // HH:mm
}

export interface UserDoc {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  currency: string;
  onboardingCompleted: boolean;
  profile: UserProfileData;
  settings: UserSettingsData;
  createdAt?: unknown;
  /** Terms / privacy acceptance (see LEGAL_VERSION). Missing for users who never accepted. */
  legal?: {
    version: number;
    ageConfirmed: boolean;
    acceptedAt?: unknown;
  };
  feedbackPrompt?: {
    status?: 'submitted' | 'dismissed';
    dismissCount?: number;
    lastDismissedAt?: number;
  };
}

/** config/app: global switches controlled from the admin account. */
export interface AppConfigDoc {
  paused: boolean;
  message?: string;
  /** Builds below this versionCode must download the new APK. */
  minBuild?: number;
  downloadUrl?: string;
  updateMessage?: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

export type RecommendAnswer = 'yes' | 'maybe' | 'no';

export interface FeedbackDoc {
  uid: string;
  email: string;
  displayName: string;
  rating: number; // 1..5
  liked: string;
  improve: string;
  recommend: RecommendAnswer;
  appVersion: string;
  platform: string;
  createdAt?: unknown;
}

export interface UserLookupDoc {
  uid: string;
  displayName: string;
  photoURL: string | null;
}

export interface ExpenseItem {
  name: string;
  qty: number;
  priceMinor: number;
  category: CategoryKey;
}

export interface CategoryBreakdown {
  category: CategoryKey;
  amountMinor: number;
}

export interface PersonalExpense {
  id: string;
  title: string;
  amountMinor: number;
  category: CategoryKey;
  date: string; // YYYY-MM-DD
  note?: string;
  source: 'manual' | 'scan';
  merchant?: string;
  items?: ExpenseItem[];
  breakdown?: CategoryBreakdown[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SubscriptionCycle = 'weekly' | 'monthly' | 'quarterly' | 'yearly';
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';

export interface SubscriptionDoc {
  id: string;
  name: string;
  amountMinor: number;
  cycle: SubscriptionCycle;
  nextRenewalDate: string; // YYYY-MM-DD
  /**
   * Date the renewal series is anchored on (YYYY-MM-DD). Roll-forward computes
   * anchor + k cycles so a 31st / Feb-29 renewal doesn't drift to the 28th forever.
   * Optional for docs created before it existed (falls back to nextRenewalDate).
   */
  renewalAnchorDate?: string;
  autoRenew: boolean;
  category: CategoryKey;
  status: SubscriptionStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type GroupType = 'group' | 'direct';

export interface GroupMember {
  name: string;
  uid?: string;
  email?: string;
  isPlaceholder: boolean;
}

export interface GroupDoc {
  id: string;
  name: string;
  type: GroupType;
  currency: string;
  createdBy: string;
  members: Record<string, GroupMember>;
  memberUids: string[];
  pendingEmails: string[];
  createdAt?: unknown;
}

export type SplitType = 'equal' | 'exact' | 'percent';

export interface SplitShare {
  memberId: string;
  shareMinor: number;
  percent?: number;
}

export interface SplitExpenseDoc {
  id: string;
  description: string;
  totalMinor: number;
  category: CategoryKey;
  date: string; // YYYY-MM-DD
  note?: string;
  merchant?: string;
  paidBy: string; // memberId
  splitType: SplitType;
  splits: SplitShare[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SettlementDoc {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
  date: string; // YYYY-MM-DD
  note?: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface UnifiedExpenseEntry {
  id: string;
  kind: 'personal' | 'split';
  title: string;
  amountMinor: number; // your share for splits
  fullAmountMinor?: number; // full bill for splits
  category: CategoryKey;
  date: string; // YYYY-MM-DD
  note?: string;
  groupId?: string;
  groupName?: string;
  currency: string;
  breakdown?: CategoryBreakdown[];
}

export interface ScannedBillDraft {
  merchant: string;
  date: string;
  /**
   * Currency detected on the bill (informational). All *Minor amounts in the draft
   * use the USER's currency precision, because the review screen edits/saves them
   * in the user's currency; no FX conversion is done.
   */
  currency: string;
  items: ExpenseItem[];
  taxMinor: number;
  otherChargesMinor: number;
  discountMinor: number;
  totalMinor: number;
  /**
   * Whether the scanned numbers add up to the printed total (see lib/receipt.ts).
   * 'mismatch' means even a second read disagreed: the user should check.
   */
  reconcile?: 'exact' | 'rounding' | 'mismatch';
}

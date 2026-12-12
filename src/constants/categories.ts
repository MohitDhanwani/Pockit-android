export type CategoryKey =
  | 'food_dining'
  | 'groceries'
  | 'transport'
  | 'shopping'
  | 'bills_utilities'
  | 'rent'
  | 'entertainment'
  | 'travel'
  | 'health'
  | 'education'
  | 'subscriptions'
  | 'personal_care'
  | 'gifts_donations'
  | 'other';

export interface CategoryInfo {
  key: CategoryKey;
  label: string;
  icon: string;
  color: string;
}

export const CATEGORIES: readonly CategoryInfo[] = [
  { key: 'food_dining', label: 'Food & Dining', icon: 'silverware-fork-knife', color: '#EF4444' },
  { key: 'groceries', label: 'Groceries', icon: 'cart', color: '#10B981' },
  { key: 'transport', label: 'Transport', icon: 'car', color: '#3B82F6' },
  { key: 'shopping', label: 'Shopping', icon: 'shopping', color: '#EC4899' },
  { key: 'bills_utilities', label: 'Bills & Utilities', icon: 'lightning-bolt', color: '#F59E0B' },
  { key: 'rent', label: 'Rent', icon: 'home-city', color: '#6366F1' },
  { key: 'entertainment', label: 'Entertainment', icon: 'movie-open', color: '#8B5CF6' },
  { key: 'travel', label: 'Travel', icon: 'airplane', color: '#06B6D4' },
  { key: 'health', label: 'Health', icon: 'heart-pulse', color: '#14B8A6' },
  { key: 'education', label: 'Education', icon: 'school', color: '#0EA5E9' },
  { key: 'subscriptions', label: 'Subscriptions', icon: 'repeat', color: '#A855F7' },
  { key: 'personal_care', label: 'Personal Care', icon: 'face-woman-shimmer', color: '#F43F5E' },
  { key: 'gifts_donations', label: 'Gifts & Donations', icon: 'gift', color: '#F97316' },
  { key: 'other', label: 'Other', icon: 'dots-horizontal-circle', color: '#64748B' },
] as const;

export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key) as [CategoryKey, ...CategoryKey[]];

export const CATEGORY_MAP: Record<CategoryKey, CategoryInfo> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<CategoryKey, CategoryInfo>
);

export function getCategoryInfo(key: string): CategoryInfo {
  return CATEGORY_MAP[key as CategoryKey] ?? CATEGORY_MAP.other;
}

export function normalizeCategoryKey(input: string): CategoryKey {
  const lower = input.trim().toLowerCase();
  const direct = CATEGORIES.find((c) => c.key === lower || c.label.toLowerCase() === lower);
  if (direct) return direct.key;
  return 'other';
}

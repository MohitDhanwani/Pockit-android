import {
  Car,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Layers,
  Plane,
  Repeat,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Utensils,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import React from 'react';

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
  { key: 'food_dining', label: 'Food & Dining', icon: 'utensils', color: '#F87171' },
  { key: 'groceries', label: 'Groceries', icon: 'shopping-cart', color: '#34D399' },
  { key: 'transport', label: 'Transport', icon: 'car', color: '#60A5FA' },
  { key: 'shopping', label: 'Shopping', icon: 'shopping-bag', color: '#F472B6' },
  { key: 'bills_utilities', label: 'Bills & Utilities', icon: 'zap', color: '#FBBF24' },
  { key: 'rent', label: 'Rent', icon: 'home', color: '#818CF8' },
  { key: 'entertainment', label: 'Entertainment', icon: 'film', color: '#A78BFA' },
  { key: 'travel', label: 'Travel', icon: 'plane', color: '#22D3EE' },
  { key: 'health', label: 'Health', icon: 'heart-pulse', color: '#2DD4BF' },
  { key: 'education', label: 'Education', icon: 'graduation-cap', color: '#38BDF8' },
  { key: 'subscriptions', label: 'Subscriptions', icon: 'repeat', color: '#C084FC' },
  { key: 'personal_care', label: 'Personal Care', icon: 'sparkles', color: '#FB7185' },
  { key: 'gifts_donations', label: 'Gifts & Donations', icon: 'gift', color: '#FB923C' },
  { key: 'other', label: 'Other', icon: 'layers', color: '#94A3B8' },
] as const;

export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key) as [CategoryKey, ...CategoryKey[]];

export const CATEGORY_MAP: Record<CategoryKey, CategoryInfo> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<CategoryKey, CategoryInfo>
);

export const CATEGORY_ICON_COMPONENTS: Record<CategoryKey, LucideIcon> = {
  food_dining: Utensils,
  groceries: ShoppingCart,
  transport: Car,
  shopping: ShoppingBag,
  bills_utilities: Zap,
  rent: Home,
  entertainment: Film,
  travel: Plane,
  health: HeartPulse,
  education: GraduationCap,
  subscriptions: Repeat,
  personal_care: Sparkles,
  gifts_donations: Gift,
  other: Layers,
};

export function getCategoryInfo(key: string): CategoryInfo {
  return CATEGORY_MAP[key as CategoryKey] ?? CATEGORY_MAP.other;
}

export function normalizeCategoryKey(input: string): CategoryKey {
  const lower = input.trim().toLowerCase();
  const direct = CATEGORIES.find((c) => c.key === lower || c.label.toLowerCase() === lower);
  if (direct) return direct.key;
  return 'other';
}

export function CategoryIcon({
  category,
  size = 18,
  color,
}: {
  category: string;
  size?: number;
  color?: string;
}) {
  const info = getCategoryInfo(category);
  const IconComp = CATEGORY_ICON_COMPONENTS[info.key] ?? Layers;
  return React.createElement(IconComp, { size, color: color ?? info.color, strokeWidth: 2 });
}

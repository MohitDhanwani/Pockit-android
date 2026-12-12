import { useAppConfigStore } from './appConfigStore';
import { useAuthStore } from './authStore';
import { useExpenseStore } from './expenseStore';
import { useGroupStore } from './groupStore';
import { useProfileStore } from './profileStore';
import { useScanStore } from './scanStore';
import { useSubscriptionStore } from './subscriptionStore';

export function resetAllStores(): void {
  useAuthStore.getState().reset();
  useProfileStore.getState().reset();
  useExpenseStore.getState().reset();
  useGroupStore.getState().reset();
  useSubscriptionStore.getState().reset();
  useScanStore.getState().reset();
  useAppConfigStore.getState().reset();
}

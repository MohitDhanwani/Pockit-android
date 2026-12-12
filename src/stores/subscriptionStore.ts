import { create } from 'zustand';
import { SubscriptionDoc } from '../types';

interface SubscriptionState {
  subscriptions: SubscriptionDoc[];
  loading: boolean;
  setSubscriptions: (subscriptions: SubscriptionDoc[]) => void;
  setLoading: (loading: boolean) => void;
  reset: () => void;
}

export const useSubscriptionStore = create<SubscriptionState>((set) => ({
  subscriptions: [],
  loading: true,
  setSubscriptions: (subscriptions) => set({ subscriptions, loading: false }),
  setLoading: (loading) => set({ loading }),
  reset: () => set({ subscriptions: [], loading: false }),
}));

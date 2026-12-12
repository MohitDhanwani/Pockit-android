import { create } from 'zustand';
import { GroupDoc, SettlementDoc, SplitExpenseDoc } from '../types';

interface GroupState {
  groups: GroupDoc[];
  splitExpensesByGroup: Record<string, SplitExpenseDoc[]>;
  settlementsByGroup: Record<string, SettlementDoc[]>;
  loading: boolean;
  setGroups: (groups: GroupDoc[]) => void;
  setGroupExpenses: (groupId: string, expenses: SplitExpenseDoc[]) => void;
  setGroupSettlements: (groupId: string, settlements: SettlementDoc[]) => void;
  setLoading: (loading: boolean) => void;
  reset: () => void;
}

export const useGroupStore = create<GroupState>((set) => ({
  groups: [],
  splitExpensesByGroup: {},
  settlementsByGroup: {},
  loading: true,
  setGroups: (groups) => set({ groups, loading: false }),
  setGroupExpenses: (groupId, expenses) =>
    set((state) => ({
      splitExpensesByGroup: { ...state.splitExpensesByGroup, [groupId]: expenses },
    })),
  setGroupSettlements: (groupId, settlements) =>
    set((state) => ({
      settlementsByGroup: { ...state.settlementsByGroup, [groupId]: settlements },
    })),
  setLoading: (loading) => set({ loading }),
  reset: () =>
    set({
      groups: [],
      splitExpensesByGroup: {},
      settlementsByGroup: {},
      loading: false,
    }),
}));

import { create } from 'zustand';
import { PersonalExpense } from '../types';

interface ExpenseState {
  expenses: PersonalExpense[];
  loading: boolean;
  setExpenses: (expenses: PersonalExpense[]) => void;
  setLoading: (loading: boolean) => void;
  reset: () => void;
}

export const useExpenseStore = create<ExpenseState>((set) => ({
  expenses: [],
  loading: true,
  setExpenses: (expenses) => set({ expenses, loading: false }),
  setLoading: (loading) => set({ loading }),
  reset: () => set({ expenses: [], loading: false }),
}));

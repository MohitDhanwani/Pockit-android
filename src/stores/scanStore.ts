import { create } from 'zustand';
import { ScannedBillDraft } from '../types';

interface ScanState {
  draft: ScannedBillDraft | null;
  setDraft: (draft: ScannedBillDraft | null) => void;
  reset: () => void;
}

export const useScanStore = create<ScanState>((set) => ({
  draft: null,
  setDraft: (draft) => set({ draft }),
  reset: () => set({ draft: null }),
}));

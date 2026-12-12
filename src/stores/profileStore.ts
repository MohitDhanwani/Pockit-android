import { create } from 'zustand';
import { UserDoc } from '../types';

interface ProfileState {
  profile: UserDoc | null;
  loading: boolean;
  setProfile: (profile: UserDoc | null) => void;
  setLoading: (loading: boolean) => void;
  reset: () => void;
}

export const useProfileStore = create<ProfileState>((set) => ({
  profile: null,
  loading: true,
  setProfile: (profile) => set({ profile, loading: false }),
  setLoading: (loading) => set({ loading }),
  reset: () => set({ profile: null, loading: false }),
}));

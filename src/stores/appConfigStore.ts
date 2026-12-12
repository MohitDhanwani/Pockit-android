import { create } from 'zustand';

interface AppConfigState {
  /** App paused for everyone except admins (config/app.paused). */
  paused: boolean;
  /** Optional note shown on the pause screen. */
  message: string;
  configLoaded: boolean;
  isAdmin: boolean;
  /** The admins/{email} lookup has finished (either way). */
  adminChecked: boolean;
  setConfig: (config: { paused: boolean; message: string }) => void;
  setAdmin: (isAdmin: boolean) => void;
  reset: () => void;
}

export const useAppConfigStore = create<AppConfigState>((set) => ({
  paused: false,
  message: '',
  configLoaded: false,
  isAdmin: false,
  adminChecked: false,
  setConfig: ({ paused, message }) => set({ paused, message, configLoaded: true }),
  setAdmin: (isAdmin) => set({ isAdmin, adminChecked: true }),
  reset: () =>
    set({ paused: false, message: '', configLoaded: false, isAdmin: false, adminChecked: false }),
}));

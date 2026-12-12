import { create } from 'zustand';

export interface AppConfigValues {
  /** App paused for everyone except admins (config/app.paused). */
  paused: boolean;
  /** Optional note shown on the pause screen. */
  message: string;
  /** Builds below this number must download the new version (0 = no minimum). */
  minBuild: number;
  /** Where the "Download update" button points (the new APK). */
  downloadUrl: string;
  /** Optional note on the update screen. */
  updateMessage: string;
}

interface AppConfigState extends AppConfigValues {
  configLoaded: boolean;
  isAdmin: boolean;
  /** The admin check for the signed-in user has finished (either way). */
  adminChecked: boolean;
  setConfig: (config: AppConfigValues) => void;
  setAdmin: (isAdmin: boolean) => void;
  /** Sign-out: forget who is admin. The config itself stays (it's global and live). */
  reset: () => void;
}

export const useAppConfigStore = create<AppConfigState>((set) => ({
  paused: false,
  message: '',
  minBuild: 0,
  downloadUrl: '',
  updateMessage: '',
  configLoaded: false,
  isAdmin: false,
  adminChecked: false,
  setConfig: (config) => set({ ...config, configLoaded: true }),
  setAdmin: (isAdmin) => set({ isAdmin, adminChecked: true }),
  reset: () => set({ isAdmin: false, adminChecked: false }),
}));

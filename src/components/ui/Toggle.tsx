import * as Haptics from 'expo-haptics';
import React from 'react';
import { Switch } from 'react-native';
import { APP_COLORS } from '../../constants/theme';

/** Dark-themed native switch with haptic feedback. */
export function Toggle({ value, onValueChange }: { value: boolean; onValueChange: (v: boolean) => void }) {
  return (
    <Switch
      value={value}
      onValueChange={(v) => {
        void Haptics.selectionAsync();
        onValueChange(v);
      }}
      trackColor={{ false: APP_COLORS.surfaceHover, true: APP_COLORS.primary }}
      thumbColor="#FAFAFA"
      ios_backgroundColor={APP_COLORS.surfaceHover}
    />
  );
}

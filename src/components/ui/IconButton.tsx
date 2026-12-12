import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { APP_COLORS } from '../../constants/theme';

interface IconButtonProps {
  children: React.ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  variant?: 'solid' | 'outline' | 'light';
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** Square icon-only button for headers and toolbars. */
export function IconButton({
  children,
  onPress,
  accessibilityLabel,
  variant = 'outline',
  size = 38,
  style,
}: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size, borderRadius: Math.round(size * 0.3) },
        variant === 'light' ? styles.light : variant === 'solid' ? styles.solid : styles.outline,
        { opacity: pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  outline: {
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  solid: { backgroundColor: APP_COLORS.primary },
  light: { backgroundColor: '#FAFAFA' },
});

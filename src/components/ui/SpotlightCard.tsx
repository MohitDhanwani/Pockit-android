import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { APP_COLORS } from '../../constants/theme';

interface SpotlightCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  innerStyle?: StyleProp<ViewStyle>;
  glow?: boolean;
  accentColors?: readonly [string, string, ...string[]];
}

/**
 * Aceternity-inspired dark card with a subtle 1px gradient border and deep zinc surface.
 */
export function SpotlightCard({
  children,
  style,
  innerStyle,
  glow = false,
  accentColors,
}: SpotlightCardProps) {
  const colors: readonly [string, string, ...string[]] =
    accentColors ??
    (glow
      ? ['rgba(16, 185, 129, 0.45)', 'rgba(129, 140, 248, 0.25)', 'rgba(255, 255, 255, 0.06)']
      : ['rgba(255, 255, 255, 0.12)', 'rgba(255, 255, 255, 0.04)']);

  return (
    <LinearGradient
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.borderWrap, style]}
    >
      <View style={[styles.inner, innerStyle]}>{children}</View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  borderWrap: {
    borderRadius: 16,
    padding: 1,
  },
  inner: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: 15,
    padding: 16,
  },
});

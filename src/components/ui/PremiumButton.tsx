import * as Haptics from 'expo-haptics';
import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { APP_COLORS } from '../../constants/theme';

type ButtonVariant = 'primary' | 'emerald' | 'secondary' | 'outline' | 'ghost' | 'destructive';

interface PremiumButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

export function PremiumButton({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  style,
  compact = false,
}: PremiumButtonProps) {
  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (isDisabled) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  const bgMap: Record<ButtonVariant, string> = {
    primary: '#FAFAFA',
    emerald: APP_COLORS.primary,
    secondary: APP_COLORS.surfaceElevated,
    outline: 'transparent',
    ghost: 'transparent',
    destructive: APP_COLORS.dangerContainer,
  };

  const textMap: Record<ButtonVariant, string> = {
    primary: '#09090B',
    emerald: '#09090B',
    secondary: APP_COLORS.text,
    outline: APP_COLORS.text,
    ghost: APP_COLORS.textSecondary,
    destructive: APP_COLORS.danger,
  };

  const borderMap: Record<ButtonVariant, string> = {
    primary: 'transparent',
    emerald: 'transparent',
    secondary: APP_COLORS.border,
    outline: APP_COLORS.border,
    ghost: 'transparent',
    destructive: 'rgba(239, 68, 68, 0.35)',
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : styles.regular,
        {
          backgroundColor: bgMap[variant],
          borderColor: borderMap[variant],
          borderWidth: borderMap[variant] === 'transparent' ? 0 : 1,
          opacity: isDisabled ? 0.5 : pressed ? 0.84 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textMap[variant]} />
      ) : (
        <View style={styles.inner}>
          {icon}
          <Text
            style={[
              styles.label,
              compact ? styles.compactLabel : null,
              { color: textMap[variant] },
            ]}
          >
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  regular: {
    height: 48,
    paddingHorizontal: 18,
  },
  compact: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  compactLabel: {
    fontSize: 13,
  },
});

import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, ViewStyle } from 'react-native';
import { APP_COLORS } from '../../constants/theme';

interface PillProps {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Pill({ label, active = false, onPress, icon, style }: PillProps) {
  const handlePress = () => {
    if (!onPress) return;
    void Haptics.selectionAsync();
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={!onPress}
      style={[
        styles.pill,
        active ? styles.activePill : styles.inactivePill,
        style,
      ]}
    >
      {icon}
      <Text style={[styles.text, active ? styles.activeText : styles.inactiveText]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <Text style={styles.sectionLabel}>{children.toUpperCase()}</Text>;
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  activePill: {
    backgroundColor: '#FAFAFA',
    borderColor: '#FAFAFA',
  },
  inactivePill: {
    backgroundColor: APP_COLORS.surfaceElevated,
    borderColor: APP_COLORS.border,
  },
  text: {
    fontSize: 13,
    fontWeight: '600',
  },
  activeText: {
    color: '#09090B',
  },
  inactiveText: {
    color: APP_COLORS.textSecondary,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: APP_COLORS.textMuted,
    marginBottom: 8,
  },
});

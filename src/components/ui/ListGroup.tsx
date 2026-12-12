import * as Haptics from 'expo-haptics';
import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { APP_COLORS } from '../../constants/theme';

/** Grouped inset list container (iOS Settings / Linear style) with hairline dividers. */
export function ListGroup({
  children,
  title,
  footer,
  style,
}: {
  children: React.ReactNode;
  title?: string;
  footer?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={style}>
      {title ? <Text style={styles.groupTitle}>{title.toUpperCase()}</Text> : null}
      <View style={styles.group}>
        {items.map((child, i) => (
          <View key={i} style={i < items.length - 1 ? styles.divider : null}>
            {child}
          </View>
        ))}
      </View>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

interface ListRowProps {
  title: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  value?: string;
  valueColor?: string;
  onPress?: () => void;
  chevron?: boolean;
  destructive?: boolean;
}

export function ListRow({
  title,
  subtitle,
  left,
  right,
  value,
  valueColor,
  onPress,
  chevron,
  destructive,
}: ListRowProps) {
  const showChevron = chevron ?? !!onPress;
  return (
    <Pressable
      disabled={!onPress}
      onPress={() => {
        if (!onPress) return;
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [styles.row, pressed && onPress ? styles.pressed : null]}
    >
      {left}
      <View style={{ flex: 1 }}>
        <Text
          style={[styles.title, destructive ? { color: APP_COLORS.danger } : null]}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text style={[styles.value, valueColor ? { color: valueColor } : null]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {right}
      {showChevron ? <ChevronRight size={16} color={APP_COLORS.textMuted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  groupTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: APP_COLORS.textMuted,
    marginBottom: 8,
    marginLeft: 4,
  },
  group: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    overflow: 'hidden',
  },
  divider: { borderBottomWidth: 1, borderBottomColor: APP_COLORS.borderSubtle },
  footer: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 8, marginLeft: 4, lineHeight: 17 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 56,
  },
  pressed: { backgroundColor: APP_COLORS.surfaceElevated },
  title: { fontSize: 15, fontWeight: '600', color: APP_COLORS.text },
  subtitle: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
  value: {
    fontSize: 14,
    fontWeight: '600',
    color: APP_COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
    maxWidth: 160,
  },
});

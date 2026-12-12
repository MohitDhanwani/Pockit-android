import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { APP_COLORS } from '../../constants/theme';

interface TabHeaderProps {
  title: string;
  overline?: string;
  right?: React.ReactNode;
}

/** Large-title header used at the top of every tab screen. */
export function TabHeader({ title, overline, right }: TabHeaderProps) {
  return (
    <View style={styles.bar}>
      <View style={{ flex: 1 }}>
        {overline ? <Text style={styles.overline}>{overline.toUpperCase()}</Text> : null}
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
  },
  overline: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: APP_COLORS.primaryLight,
    marginBottom: 2,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: APP_COLORS.text,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});

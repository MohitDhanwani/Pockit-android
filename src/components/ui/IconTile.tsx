import React from 'react';
import { StyleSheet, View } from 'react-native';

interface IconTileProps {
  children: React.ReactNode;
  /** Accent hex color, e.g. '#34D399'. Used for the tinted fill + hairline border. */
  color: string;
  size?: number;
}

/** Rounded-square tinted icon container (Linear / Raycast style). */
export function IconTile({ children, color, size = 40 }: IconTileProps) {
  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
          backgroundColor: `${color}1A`,
          borderColor: `${color}33`,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});

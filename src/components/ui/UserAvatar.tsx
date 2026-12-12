import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

const HUES = ['#34D399', '#818CF8', '#F472B6', '#FBBF24', '#22D3EE', '#FB923C', '#A78BFA', '#60A5FA'];

function hueFor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return HUES[Math.abs(h) % HUES.length];
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface UserAvatarProps {
  name: string;
  photoURL?: string | null;
  size?: number;
}

/** Initials avatar with a deterministic accent colour per name, or the photo when available. */
export function UserAvatar({ name, photoURL, size = 36 }: UserAvatarProps) {
  if (photoURL) {
    return (
      <Image
        source={{ uri: photoURL }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
      />
    );
  }
  const color = hueFor(name || '?');
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: `${color}22`,
          borderColor: `${color}55`,
        },
      ]}
    >
      <Text style={[styles.text, { color, fontSize: Math.round(size * 0.36) }]}>
        {initials(name)}
      </Text>
    </View>
  );
}

/** Overlapping avatar stack (max 4 + "+N"). */
export function AvatarStack({ names, size = 26 }: { names: string[]; size?: number }) {
  const shown = names.slice(0, 4);
  const extra = names.length - shown.length;
  return (
    <View style={styles.stack}>
      {shown.map((n, i) => (
        <View key={`${n}_${i}`} style={[styles.stackItem, { marginLeft: i === 0 ? 0 : -size * 0.3 }]}>
          <UserAvatar name={n} size={size} />
        </View>
      ))}
      {extra > 0 ? (
        <View
          style={[
            styles.stackItem,
            styles.more,
            { width: size, height: size, borderRadius: size / 2, marginLeft: -size * 0.3 },
          ]}
        >
          <Text style={styles.moreText}>+{extra}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  text: { fontWeight: '700' },
  stack: { flexDirection: 'row', alignItems: 'center' },
  stackItem: { borderRadius: 999, borderWidth: 2, borderColor: '#111114' },
  more: { backgroundColor: '#27272A', alignItems: 'center', justifyContent: 'center' },
  moreText: { color: '#D4D4D8', fontSize: 10, fontWeight: '700' },
});

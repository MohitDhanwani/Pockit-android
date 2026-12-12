import { LinearGradient } from 'expo-linear-gradient';
import { Hammer, LogOut, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_COLORS, RADIUS, SPACE } from '../constants/theme';
import { signOutUser } from '../services/auth';
import { IconTile } from './ui';

/**
 * Shown to signed-in non-admins while the app is paused from the admin account.
 * The user stays signed in; the screen disappears by itself (live Firestore
 * listener) as soon as the admin resumes the app.
 */
export function MaintenanceScreen({ message }: { message: string }) {
  const insets = useSafeAreaInsets();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + SPACE.lg }]}>
      <LinearGradient
        colors={['rgba(16, 185, 129, 0.16)', 'rgba(129, 140, 248, 0.05)', 'rgba(9, 9, 11, 0)']}
        locations={[0, 0.45, 1]}
        style={styles.glow}
        pointerEvents="none"
      />

      <View style={styles.center}>
        <IconTile color={APP_COLORS.primaryLight} size={64}>
          <Hammer size={28} color={APP_COLORS.primaryLight} strokeWidth={1.8} />
        </IconTile>
        <Text style={styles.title}>We’ll be right back</Text>
        <Text style={styles.body}>
          {message ||
            'Pockit is getting a few upgrades. Hang tight. Everything will be back shortly.'}
        </Text>

        <View style={styles.card}>
          <ShieldCheck size={16} color={APP_COLORS.primaryLight} />
          <Text style={styles.cardText}>
            Your data is safe and you’re still signed in. This screen closes on its own once
            we’re back.
          </Text>
        </View>

        <View style={styles.live}>
          <ActivityIndicator size="small" color={APP_COLORS.textMuted} />
          <Text style={styles.liveText}>Waiting for Pockit to resume…</Text>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={signingOut}
        onPress={async () => {
          setSigningOut(true);
          try {
            await signOutUser();
          } catch {
            setSigningOut(false);
          }
        }}
        style={styles.signOut}
        hitSlop={8}
      >
        <LogOut size={14} color={APP_COLORS.textMuted} />
        <Text style={styles.signOutText}>{signingOut ? 'Signing out…' : 'Switch account'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background, paddingHorizontal: SPACE.xxl },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: '60%' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.lg },
  title: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: APP_COLORS.text,
    textAlign: 'center',
    marginTop: SPACE.sm,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: APP_COLORS.textSecondary,
    textAlign: 'center',
  },
  card: {
    flexDirection: 'row',
    gap: SPACE.sm,
    alignItems: 'flex-start',
    padding: SPACE.lg,
    borderRadius: RADIUS.lg,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    marginTop: SPACE.sm,
  },
  cardText: { flex: 1, fontSize: 13, lineHeight: 19, color: APP_COLORS.textSecondary },
  live: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.sm },
  liveText: { fontSize: 12, color: APP_COLORS.textMuted },
  signOut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: SPACE.md,
  },
  signOutText: { fontSize: 13, fontWeight: '600', color: APP_COLORS.textMuted },
});

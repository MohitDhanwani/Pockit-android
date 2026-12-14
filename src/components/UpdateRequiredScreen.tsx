import { LinearGradient } from 'expo-linear-gradient';
import { Download, RefreshCw, ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_COLORS, RADIUS, SPACE } from '../constants/theme';
import { IconTile, PremiumButton } from './ui';

/**
 * Shown when this build is older than the minimum set from the admin panel. It
 * can't be dismissed; installing the new version (same app, data kept) removes it.
 */
export function UpdateRequiredScreen({
  downloadUrl,
  message,
}: {
  downloadUrl: string;
  message: string;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + SPACE.lg }]}
    >
      <LinearGradient
        colors={['rgba(16, 185, 129, 0.18)', 'rgba(129, 140, 248, 0.06)', 'rgba(9, 9, 11, 0)']}
        locations={[0, 0.45, 1]}
        style={styles.glow}
        pointerEvents="none"
      />

      <View style={styles.center}>
        <IconTile color={APP_COLORS.primaryLight} size={64}>
          <RefreshCw size={28} color={APP_COLORS.primaryLight} strokeWidth={1.8} />
        </IconTile>
        <Text style={styles.title}>New version available</Text>
        <Text style={styles.body}>
          {message ||
            'We’ve fixed bugs and made Pockit better. Download the new version to keep using the app.'}
        </Text>

        <View style={styles.card}>
          <ShieldCheck size={16} color={APP_COLORS.primaryLight} />
          <Text style={styles.cardText}>
            Install it over this app. Your account and all your data stay exactly as they are.
          </Text>
        </View>
      </View>

      {downloadUrl ? (
        <PremiumButton
          title="Download update"
          variant="emerald"
          icon={<Download size={18} color="#09090B" strokeWidth={2.2} />}
          onPress={() => void Linking.openURL(downloadUrl)}
        />
      ) : (
        <Text style={styles.noLink}>Ask the Pockit team for the latest version.</Text>
      )}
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
  body: { fontSize: 15, lineHeight: 22, color: APP_COLORS.textSecondary, textAlign: 'center' },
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
  noLink: { fontSize: 13, color: APP_COLORS.textMuted, textAlign: 'center', paddingVertical: SPACE.md },
});

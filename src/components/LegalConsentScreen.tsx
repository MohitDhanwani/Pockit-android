import { LinearGradient } from 'expo-linear-gradient';
import { Check, Lock, LogOut, ScanLine, ShieldCheck, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LEGAL_VERSION, PRIVACY_URL, TERMS_URL } from '../constants/legal';
import { APP_COLORS, RADIUS, SPACE } from '../constants/theme';
import { userMessage } from '../lib/userError';
import { acceptLegalTerms, signOutUser } from '../services/auth';
import { IconTile, PremiumButton } from './ui';

const POINTS = [
  {
    Icon: Lock,
    text: 'Your expenses, budget and subscriptions are stored in your account so they sync across devices. Only you can see them; group members see their group.',
  },
  {
    Icon: ScanLine,
    text: 'Bill scanning is coming soon. When it arrives, the photo will be sent to Google’s AI to read it, and Pockit won’t keep it.',
  },
  {
    Icon: ShieldCheck,
    text: 'No ads, no trackers, and we never sell your data. Pockit never moves money.',
  },
  {
    Icon: Trash2,
    text: 'You can delete your account and data any time in Settings.',
  },
];

/**
 * Shown once after sign-in (and again when LEGAL_VERSION is bumped) until the user
 * confirms they are 18+ and agrees to the terms and privacy policy. The choice is
 * saved on their account, so it isn't asked again on other devices.
 */
export function LegalConsentScreen({ uid }: { uid: string }) {
  const insets = useSafeAreaInsets();
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const open = (url: string) => {
    void Linking.openURL(url).catch(() => Alert.alert('Could not open the page', url));
  };

  const accept = async () => {
    if (!agreed || saving) return;
    setSaving(true);
    try {
      // The profile listener sees the change and the gate removes this screen.
      await acceptLegalTerms(uid, LEGAL_VERSION);
    } catch (err) {
      setSaving(false);
      Alert.alert('Could not save', userMessage(err, 'Check your connection and try again.'));
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + SPACE.lg }]}>
      <LinearGradient
        colors={['rgba(16, 185, 129, 0.16)', 'rgba(129, 140, 248, 0.05)', 'rgba(9, 9, 11, 0)']}
        locations={[0, 0.45, 1]}
        style={styles.glow}
        pointerEvents="none"
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <IconTile color={APP_COLORS.primaryLight} size={56}>
          <ShieldCheck size={26} color={APP_COLORS.primaryLight} strokeWidth={1.8} />
        </IconTile>
        <Text style={styles.title}>Before you start</Text>
        <Text style={styles.body}>A quick word on how Pockit handles your data.</Text>

        <View style={styles.card}>
          {POINTS.map(({ Icon, text }, i) => (
            <View key={i} style={[styles.point, i > 0 ? styles.pointDivider : null]}>
              <Icon size={16} color={APP_COLORS.primaryLight} style={{ marginTop: 2 }} />
              <Text style={styles.pointText}>{text}</Text>
            </View>
          ))}
        </View>

        <View style={styles.links}>
          <Text style={styles.link} onPress={() => open(PRIVACY_URL)} accessibilityRole="link">
            Privacy Policy
          </Text>
          <Text style={styles.dot}>·</Text>
          <Text style={styles.link} onPress={() => open(TERMS_URL)} accessibilityRole="link">
            Terms of Use
          </Text>
        </View>

        <Pressable
          style={styles.checkRow}
          onPress={() => setAgreed((v) => !v)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: agreed }}
          hitSlop={6}
        >
          <View style={[styles.box, agreed ? styles.boxOn : null]}>
            {agreed ? <Check size={14} color="#09090B" strokeWidth={3} /> : null}
          </View>
          <Text style={styles.checkText}>
            I’m 18 or older, and I agree to the Terms of Use and Privacy Policy.
          </Text>
        </Pressable>
      </ScrollView>

      <View style={{ gap: SPACE.sm }}>
        <PremiumButton
          title="Agree and continue"
          variant="primary"
          onPress={accept}
          loading={saving}
          disabled={!agreed}
        />
        <Pressable
          accessibilityRole="button"
          disabled={signingOut || saving}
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
          <Text style={styles.signOutText}>{signingOut ? 'Signing out…' : 'Not now, sign out'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background, paddingHorizontal: SPACE.xl },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: '60%' },
  content: { alignItems: 'center', gap: SPACE.lg, paddingTop: SPACE.xxl, paddingBottom: SPACE.lg },
  title: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: APP_COLORS.text,
    textAlign: 'center',
  },
  body: { fontSize: 15, lineHeight: 22, color: APP_COLORS.textSecondary, textAlign: 'center' },
  card: {
    alignSelf: 'stretch',
    borderRadius: RADIUS.lg,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    paddingHorizontal: SPACE.lg,
  },
  point: { flexDirection: 'row', gap: SPACE.md, paddingVertical: SPACE.md },
  pointDivider: { borderTopWidth: 1, borderTopColor: APP_COLORS.borderSubtle },
  pointText: { flex: 1, fontSize: 13, lineHeight: 19, color: APP_COLORS.textSecondary },
  links: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  link: { fontSize: 14, fontWeight: '600', color: APP_COLORS.primaryLight },
  dot: { color: APP_COLORS.textMuted },
  checkRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    padding: SPACE.md,
    borderRadius: RADIUS.md,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: APP_COLORS.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: APP_COLORS.primaryLight, borderColor: APP_COLORS.primaryLight },
  checkText: { flex: 1, fontSize: 14, lineHeight: 20, color: APP_COLORS.text },
  signOut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: SPACE.md,
  },
  signOutText: { fontSize: 13, fontWeight: '600', color: APP_COLORS.textMuted },
});

import { LinearGradient } from 'expo-linear-gradient';
import { PieChart, Repeat, ScanLine, ShieldCheck, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PremiumButton } from '../../src/components/ui/PremiumButton';
import { SpotlightCard } from '../../src/components/ui/SpotlightCard';
import { PRIVACY_URL, TERMS_URL } from '../../src/constants/legal';
import { APP_COLORS } from '../../src/constants/theme';
import { signInWithGoogle } from '../../src/services/auth';
import { userMessage } from '../../src/lib/userError';

const FEATURES = [
  {
    icon: PieChart,
    color: '#10B981',
    title: 'Unified spending',
    desc: 'Personal expenses & your split shares in one live dashboard.',
  },
  {
    icon: Users,
    color: '#818CF8',
    title: 'Effortless splits',
    desc: 'Equal, exact, or percentage splits with simplified debts.',
  },
  {
    icon: ScanLine,
    color: '#38BDF8',
    title: 'AI bill scanning',
    desc: 'Snap any receipt — items & taxes extracted in seconds.',
  },
  {
    icon: Repeat,
    color: '#F59E0B',
    title: 'Subscriptions',
    desc: 'Track renewals and get local reminders before you’re billed.',
  },
];

export default function LoginScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = userMessage(err, 'Google Sign-In failed. Please try again.');
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['rgba(16, 185, 129, 0.16)', 'rgba(129, 140, 248, 0.08)', 'transparent']}
        style={styles.topGlow}
      />

      <SafeAreaView style={styles.container}>
        <View style={styles.hero}>
          <View style={styles.badge}>
            <View style={styles.badgeDot} />
            <Text style={styles.badgeText}>POCKIT · PERSONAL FINANCE</Text>
          </View>

          <Text style={styles.title}>
            Your entire money picture,{' '}
            <Text style={styles.titleAccent}>effortlessly clear.</Text>
          </Text>

          <Text style={styles.subtitle}>
            Track spending, split bills with friends, manage subscriptions, and scan receipts —
            with zero clutter.
          </Text>
        </View>

        <SpotlightCard glow innerStyle={styles.bentoInner}>
          {FEATURES.map((f, idx) => {
            const IconComp = f.icon;
            return (
              <View
                key={f.title}
                style={[styles.featureRow, idx < FEATURES.length - 1 ? styles.featureDivider : null]}
              >
                <View style={[styles.iconBox, { backgroundColor: `${f.color}1A` }]}>
                  <IconComp size={18} color={f.color} strokeWidth={2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.featureTitle}>{f.title}</Text>
                  <Text style={styles.featureDesc}>{f.desc}</Text>
                </View>
              </View>
            );
          })}
        </SpotlightCard>

        <View style={styles.footer}>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <PremiumButton
            title="Continue with Google"
            variant="primary"
            loading={loading}
            onPress={handleGoogleLogin}
          />

          <View style={styles.trustRow}>
            <ShieldCheck size={14} color={APP_COLORS.textMuted} strokeWidth={2} />
            <Text style={styles.trustText}>
              Your data is private and synced securely to your account. Bill photos are read by
              Google’s AI and not kept by Pockit.
            </Text>
          </View>

          <Text style={styles.legalText}>
            For ages 18+.{' '}
            <Text style={styles.legalLink} onPress={() => void Linking.openURL(PRIVACY_URL)}>
              Privacy Policy
            </Text>
            {' · '}
            <Text style={styles.legalLink} onPress={() => void Linking.openURL(TERMS_URL)}>
              Terms of Use
            </Text>
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  topGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 360,
  },
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 16,
    justifyContent: 'space-between',
  },
  hero: {
    marginTop: 12,
    gap: 12,
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: APP_COLORS.primary,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: APP_COLORS.textSecondary,
  },
  title: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -1,
    color: APP_COLORS.text,
  },
  titleAccent: {
    color: APP_COLORS.primaryLight,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: APP_COLORS.textMuted,
  },
  bentoInner: {
    padding: 4,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  featureDivider: {
    borderBottomWidth: 1,
    borderBottomColor: APP_COLORS.borderSubtle,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: APP_COLORS.text,
  },
  featureDesc: {
    fontSize: 12,
    color: APP_COLORS.textMuted,
    marginTop: 2,
    lineHeight: 17,
  },
  footer: {
    gap: 12,
    paddingBottom: 8,
  },
  errorText: {
    color: APP_COLORS.danger,
    fontSize: 13,
    textAlign: 'center',
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  trustText: {
    flexShrink: 1,
    fontSize: 11,
    color: APP_COLORS.textMuted,
    textAlign: 'center',
  },
  legalText: { fontSize: 11, color: APP_COLORS.textMuted, textAlign: 'center' },
  legalLink: { color: APP_COLORS.primaryLight, fontWeight: '600' },
});

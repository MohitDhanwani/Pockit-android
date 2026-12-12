import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Check, CircleCheck, Gift, Send, Ticket, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PremiumButton, SpotlightCard } from '../src/components/ui';
import { APP_COLORS, RADIUS, SPACE } from '../src/constants/theme';
import {
  DEFAULT_SHARE_URL,
  REFERRAL_REDEEM_WINDOW_DAYS,
  buildShareMessage,
  canRedeemReferral,
} from '../src/lib/engagement';
import {
  ReferralError,
  countMyReferrals,
  ensureReferralCode,
  markReferralIntroSeen,
  redeemReferralCode,
  setTreatPreference,
} from '../src/services/engagement';
import { useAuthStore } from '../src/stores/authStore';
import { useProfileStore } from '../src/stores/profileStore';

const TREATS = [
  { key: 'pizza', emoji: '🍕', label: 'Pizza' },
  { key: 'burger', emoji: '🍔', label: 'Burger' },
  { key: 'barbeque_nation', emoji: '🔥', label: 'Barbeque Nation' },
  { key: 'starbucks', emoji: '☕', label: 'Starbucks' },
  { key: 'dessert', emoji: '🍨', label: 'Dessert' },
  { key: 'surprise', emoji: '🎁', label: 'Surprise me' },
] as const;

function toMillis(ts: unknown): number | null {
  if (ts && typeof (ts as { toMillis?: unknown }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return null;
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/(tabs)');
}

export default function InviteScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);

  const [code, setCode] = useState<string | null>(profile?.referralCode ?? null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [joined, setJoined] = useState<number | null>(null);
  const [treat, setTreat] = useState<string>(profile?.treatPreference ?? '');
  const [customTreat, setCustomTreat] = useState(
    profile?.treatPreference && !TREATS.some((t) => t.label === profile.treatPreference)
      ? profile.treatPreference
      : ''
  );
  const [friendCode, setFriendCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);

  const uid = user?.uid;
  const displayName = profile?.displayName || user?.displayName || 'Friend';

  // Create the code on first visit and remember the intro was shown.
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    ensureReferralCode(uid, displayName)
      .then((c) => alive && setCode(c))
      .catch((err) => {
        console.warn('[invite] code error:', err);
        if (alive) setCodeError('Could not load your code. Check your connection.');
      });
    countMyReferrals(uid)
      .then((n) => alive && setJoined(n))
      .catch(() => {});
    if (!profile?.referralIntroSeen) void markReferralIntroSeen(uid).catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const [openedAt] = useState(() => Date.now());
  const canRedeem = useMemo(
    () =>
      canRedeemReferral({
        accountCreatedAtMs: toMillis(profile?.createdAt),
        nowMs: openedAt,
        alreadyRedeemed: !!profile?.referredBy,
      }),
    [profile?.createdAt, profile?.referredBy, openedAt]
  );

  const shareUrl = process.env.EXPO_PUBLIC_SHARE_URL || DEFAULT_SHARE_URL;

  const onShare = async () => {
    if (!code) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await Share.share({ message: buildShareMessage({ name: displayName, code, url: shareUrl }) });
    } catch {
      // user dismissed the share sheet
    }
  };

  const pickTreat = (label: string) => {
    if (!uid) return;
    void Haptics.selectionAsync();
    setTreat(label);
    setCustomTreat('');
    void setTreatPreference(uid, label).catch(() => {});
  };

  const saveCustomTreat = () => {
    const value = customTreat.trim();
    if (!uid || !value) return;
    setTreat(value);
    void setTreatPreference(uid, value).catch(() => {});
  };

  const onRedeem = async () => {
    if (!user || !uid || redeeming) return;
    setRedeeming(true);
    setRedeemError(null);
    try {
      await redeemReferralCode({
        uid,
        email: user.email ?? '',
        displayName,
        rawCode: friendCode,
        treat: treat || null,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setFriendCode('');
    } catch (err) {
      setRedeemError(err instanceof ReferralError ? err.message : 'Something went wrong. Try again.');
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Platform.OS === 'ios' ? SPACE.lg : insets.top + SPACE.sm }]}>
        <Text style={styles.headerTitle}>Invite friends</Text>
        <Pressable onPress={close} hitSlop={10} style={styles.closeBtn} accessibilityLabel="Close">
          <X size={18} color={APP_COLORS.text} />
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + SPACE.xxl }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Hero */}
          <SpotlightCard glow innerStyle={styles.hero}>
            <Text style={styles.emojiRow}>🍕 🍔 🔥 ☕</Text>
            <Text style={styles.heroTitle}>Share Pockit.{'\n'}You both get a treat.</Text>
            <Text style={styles.heroSub}>
              When a friend downloads Pockit and enters your code, you <Text style={styles.bold}>both</Text>{' '}
              get a surprise treat: pizza, a burger, Barbeque Nation, Starbucks and more.
            </Text>
          </SpotlightCard>

          {/* Code */}
          <View style={styles.codeCard}>
            <Text style={styles.overline}>YOUR INVITE CODE</Text>
            {code ? (
              <Text style={styles.code} selectable>
                {code}
              </Text>
            ) : codeError ? (
              <Text style={styles.error}>{codeError}</Text>
            ) : (
              <ActivityIndicator style={{ marginVertical: 14 }} color={APP_COLORS.textMuted} />
            )}
            <PremiumButton
              title="Share my invite"
              variant="emerald"
              icon={<Send size={17} color="#09090B" strokeWidth={2.2} />}
              onPress={onShare}
              disabled={!code}
            />
            {joined != null ? (
              <Text style={styles.joined}>
                {joined === 0
                  ? 'No friends joined yet. Be the first to share!'
                  : `🎉 ${joined} friend${joined === 1 ? '' : 's'} joined with your code`}
              </Text>
            ) : null}
          </View>

          {/* Treat */}
          <View style={{ gap: SPACE.sm }}>
            <Text style={styles.sectionTitle}>Pick your treat</Text>
            <View style={styles.treatGrid}>
              {TREATS.map((t) => {
                const active = treat === t.label;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => pickTreat(t.label)}
                    style={[styles.treat, active ? styles.treatActive : null]}
                  >
                    <Text style={styles.treatEmoji}>{t.emoji}</Text>
                    <Text style={[styles.treatLabel, active ? styles.treatLabelActive : null]} numberOfLines={1}>
                      {t.label}
                    </Text>
                    {active ? (
                      <View style={styles.treatCheck}>
                        <Check size={10} color="#09090B" strokeWidth={3} />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={customTreat}
              onChangeText={setCustomTreat}
              onEndEditing={saveCustomTreat}
              onSubmitEditing={saveCustomTreat}
              placeholder="Something else? Type it here"
              placeholderTextColor={APP_COLORS.textMuted}
              style={[styles.input, customTreat && treat === customTreat.trim() ? styles.inputActive : null]}
              maxLength={60}
              returnKeyType="done"
            />
          </View>

          {/* Redeem */}
          {profile?.referredBy ? (
            <View style={styles.redeemed}>
              <CircleCheck size={18} color={APP_COLORS.primaryLight} />
              <Text style={styles.redeemedText}>
                You joined with code <Text style={styles.bold}>{profile.referredBy}</Text>. Your treat is on
                its way. We’ll email you to arrange it.
              </Text>
            </View>
          ) : canRedeem ? (
            <View style={{ gap: SPACE.sm }}>
              <Text style={styles.sectionTitle}>Got a friend’s code?</Text>
              <View style={styles.redeemRow}>
                <View style={styles.redeemInputWrap}>
                  <Ticket size={16} color={APP_COLORS.textMuted} />
                  <TextInput
                    value={friendCode}
                    onChangeText={(v) => {
                      setFriendCode(v.toUpperCase());
                      setRedeemError(null);
                    }}
                    placeholder="ENTER CODE"
                    placeholderTextColor={APP_COLORS.textMuted}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={12}
                    style={styles.redeemInput}
                    returnKeyType="done"
                    onSubmitEditing={() => void onRedeem()}
                  />
                </View>
                <PremiumButton
                  title="Apply"
                  compact
                  loading={redeeming}
                  disabled={friendCode.trim().length < 6}
                  onPress={() => void onRedeem()}
                />
              </View>
              {redeemError ? <Text style={styles.error}>{redeemError}</Text> : null}
            </View>
          ) : null}

          {/* How it works */}
          <View style={styles.how}>
            <View style={styles.howHead}>
              <Gift size={15} color={APP_COLORS.accent} />
              <Text style={styles.howTitle}>How it works</Text>
            </View>
            <Step n={1} text="Share your code with friends and family." />
            <Step
              n={2}
              text={`They download Pockit and enter your code within ${REFERRAL_REDEEM_WINDOW_DAYS} days of signing up.`}
            />
            <Step
              n={3}
              text="We contact you both by email to arrange your treats. Delivery can take a little time, so hang tight!"
            />
          </View>

          <PremiumButton title="Maybe later" variant="ghost" onPress={close} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepNum}>
        <Text style={styles.stepNumText}>{n}</Text>
      </View>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.lg,
    paddingBottom: SPACE.sm,
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: APP_COLORS.text, letterSpacing: -0.3 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: APP_COLORS.surfaceHover,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: SPACE.lg, gap: SPACE.xl },
  hero: { padding: SPACE.xl, gap: SPACE.md },
  emojiRow: { fontSize: 30, letterSpacing: 4 },
  heroTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.8, color: APP_COLORS.text, lineHeight: 31 },
  heroSub: { fontSize: 14, lineHeight: 21, color: APP_COLORS.textSecondary },
  bold: { fontWeight: '800', color: APP_COLORS.text },
  codeCard: {
    padding: SPACE.xl,
    gap: SPACE.md,
    borderRadius: RADIUS.xl,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: APP_COLORS.borderGlow,
    alignItems: 'stretch',
  },
  overline: { fontSize: 11, fontWeight: '700', letterSpacing: 0.9, color: APP_COLORS.textMuted, textAlign: 'center' },
  code: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 6,
    color: APP_COLORS.primaryLight,
    textAlign: 'center',
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
  },
  joined: { fontSize: 13, color: APP_COLORS.textSecondary, textAlign: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: APP_COLORS.text, paddingHorizontal: 2 },
  treatGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  treat: {
    width: '31.6%',
    alignItems: 'center',
    gap: 6,
    paddingVertical: SPACE.md,
    paddingHorizontal: 6,
    borderRadius: RADIUS.lg,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  treatActive: { borderColor: APP_COLORS.primary, backgroundColor: APP_COLORS.primaryContainer },
  treatEmoji: { fontSize: 26 },
  treatLabel: { fontSize: 12, fontWeight: '600', color: APP_COLORS.textSecondary },
  treatLabelActive: { color: APP_COLORS.text },
  treatCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: APP_COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderRadius: RADIUS.md,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    color: APP_COLORS.text,
    fontSize: 14,
    paddingHorizontal: SPACE.md,
    paddingVertical: 12,
  },
  inputActive: { borderColor: APP_COLORS.primary },
  redeemRow: { flexDirection: 'row', gap: SPACE.sm, alignItems: 'center' },
  redeemInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    borderRadius: RADIUS.md,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    paddingHorizontal: SPACE.md,
  },
  redeemInput: {
    flex: 1,
    color: APP_COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 2,
    paddingVertical: 12,
  },
  redeemed: {
    flexDirection: 'row',
    gap: SPACE.sm,
    padding: SPACE.lg,
    borderRadius: RADIUS.lg,
    backgroundColor: APP_COLORS.primaryContainer,
    alignItems: 'flex-start',
  },
  redeemedText: { flex: 1, fontSize: 13, lineHeight: 19, color: APP_COLORS.textSecondary },
  error: { fontSize: 13, color: APP_COLORS.danger },
  how: {
    padding: SPACE.lg,
    gap: SPACE.md,
    borderRadius: RADIUS.lg,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  howHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  howTitle: { fontSize: 14, fontWeight: '700', color: APP_COLORS.text },
  step: { flexDirection: 'row', gap: SPACE.md, alignItems: 'flex-start' },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: APP_COLORS.accentContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { fontSize: 12, fontWeight: '800', color: APP_COLORS.accent },
  stepText: { flex: 1, fontSize: 13, lineHeight: 19, color: APP_COLORS.textSecondary },
});

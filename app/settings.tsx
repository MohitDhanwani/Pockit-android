import Constants from 'expo-constants';
import {
  Bell,
  Check,
  CircleCheck,
  CircleAlert,
  Clock,
  FileText,
  Globe,
  LogOut,
  PartyPopper,
  PiggyBank,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdminPanel } from '../src/components/AdminPanel';
import { ScreenHeader } from '../src/components/ScreenHeader';
import {
  FadeIn,
  IconButton,
  IconTile,
  ListGroup,
  ListRow,
  PremiumButton,
  SegmentedControl,
  SpotlightCard,
  UserAvatar,
} from '../src/components/ui';
import { CURRENCIES, getCurrencyInfo } from '../src/constants/currencies';
import { APP_COLORS, RADIUS, SPACE, TYPE } from '../src/constants/theme';
import { minorToDecimalString, parseToMinor } from '../src/lib/money';
import { PRIVACY_URL, TERMS_URL } from '../src/constants/legal';
import { deleteMyAccount, signOutUser, updateUserProfile } from '../src/services/auth';
import { rescheduleSubscriptionReminders } from '../src/services/notifications';
import { useAuthStore } from '../src/stores/authStore';
import { useProfileStore } from '../src/stores/profileStore';
import { useSubscriptionStore } from '../src/stores/subscriptionStore';
import { userMessage } from '../src/lib/userError';

const DAY_PRESETS = [
  { value: '0', label: 'Same day' },
  { value: '1', label: '1 day' },
  { value: '3', label: '3 days' },
  { value: '7', label: '1 week' },
] as const;

/** Accepts "9:00", "09:00", "21:30"; returns zero-padded HH:mm or null when invalid. */
function normalizeTime(input: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(input.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const subscriptions = useSubscriptionStore((s) => s.subscriptions);

  const [currency, setCurrency] = useState(profile?.currency ?? 'INR');
  const [budgetText, setBudgetText] = useState(
    profile ? minorToDecimalString(profile.profile.monthlyBudgetMinor, profile.currency) : ''
  );
  const [savingsText, setSavingsText] = useState(
    profile ? String(profile.profile.savingsGoalPercent) : ''
  );
  const [funMoneyText, setFunMoneyText] = useState(
    profile?.profile.funMoneyMinor
      ? minorToDecimalString(profile.profile.funMoneyMinor, profile.currency)
      : ''
  );
  const [reminderDays, setReminderDays] = useState(
    profile ? String(profile.settings.reminderDaysBefore) : '3'
  );
  const [reminderTime, setReminderTime] = useState(profile?.settings.reminderTime ?? '09:00');
  const [currencyModal, setCurrencyModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Keep a non-preset saved value (e.g. 5 days) selectable instead of silently dropping it.
  const daySegments = useMemo(() => {
    const presets: { value: string; label: string }[] = [...DAY_PRESETS];
    const saved = profile ? String(profile.settings.reminderDaysBefore) : null;
    if (saved && !presets.some((p) => p.value === saved)) {
      presets.push({ value: saved, label: `${saved} days` });
      presets.sort((a, b) => Number(a.value) - Number(b.value));
    }
    return presets;
  }, [profile]);

  const timeValid = normalizeTime(reminderTime) !== null;

  const handleSave = async () => {
    if (!user || !profile || saving) return;
    const time = normalizeTime(reminderTime);
    if (!time) {
      setMessage({
        tone: 'error',
        text: 'Reminder time must be in 24-hour HH:mm format, e.g. 09:00.',
      });
      return;
    }
    const budgetMinor = parseToMinor(budgetText, currency);
    const savingsPercent = Math.min(60, Math.max(0, Math.round(Number(savingsText) || 0)));
    const funMoneyMinor = parseToMinor(funMoneyText, currency);
    const days = Math.max(0, Math.min(30, Number(reminderDays) || 0));

    // Spreading profile.profile kept the old funMoneyMinor when the field was cleared,
    // so it could never be removed. Drop it explicitly; the nested map is replaced whole.
    const { funMoneyMinor: _previousFun, ...restProfile } = profile.profile;
    void _previousFun;

    setSaving(true);
    setMessage(null);
    try {
      await updateUserProfile(user.uid, {
        currency,
        profile: {
          ...restProfile,
          monthlyBudgetMinor: budgetMinor,
          savingsGoalPercent: savingsPercent,
          ...(funMoneyMinor > 0 ? { funMoneyMinor } : {}),
        },
        settings: {
          reminderDaysBefore: days,
          reminderTime: time,
        },
      });
      setReminderTime(time);
      setSavingsText(String(savingsPercent));
      await rescheduleSubscriptionReminders(subscriptions, days, time, currency);
      setMessage({ tone: 'success', text: 'Settings saved.' });
    } catch (err) {
      setMessage({
        tone: 'error',
        text: userMessage(err, 'Failed to save settings.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = () => {
    if (signingOut) return;
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          try {
            // The root AuthGate observes the auth change, clears the history stack and
            // routes to login — navigating here too stacked a second transition.
            await signOutUser();
          } catch (err) {
            setSigningOut(false);
            Alert.alert(
              'Could not sign out',
              userMessage(err, 'Please try again.')
            );
          }
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    if (deleting || signingOut) return;
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account, expenses, subscriptions, budget and feedback. ' +
        'In groups you share with friends, your name becomes “Deleted user” so their balances stay correct. ' +
        'This can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete forever',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              // Signs out at the end; the AuthGate then shows the login screen.
              await deleteMyAccount();
              Alert.alert('Account deleted', 'Your account and data have been deleted.');
            } catch (err) {
              setDeleting(false);
              Alert.alert(
                'Could not delete account',
                userMessage(err, 'Check your connection and try again.')
              );
            }
          },
        },
      ]
    );
  };

  const openLink = (url: string) => {
    void Linking.openURL(url).catch(() =>
      Alert.alert('Could not open the page', url)
    );
  };

  const currencyInfo = getCurrencyInfo(currency);
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const displayName = profile?.displayName || 'You';

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Settings" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + SPACE.xxl }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <FadeIn>
            <SpotlightCard innerStyle={styles.profileRow}>
              <UserAvatar name={displayName} photoURL={profile?.photoURL} size={52} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {displayName}
                </Text>
                <Text style={styles.email} numberOfLines={1}>
                  {profile?.email}
                </Text>
              </View>
            </SpotlightCard>
          </FadeIn>

          <FadeIn index={1}>
            <ListGroup
              title="Currency"
              footer="Changing currency does not convert existing amounts."
            >
              <ListRow
                title="Display currency"
                subtitle={currencyInfo.name}
                value={`${currencyInfo.symbol} ${currencyInfo.code}`}
                onPress={() => setCurrencyModal(true)}
                left={
                  <IconTile color={APP_COLORS.accent} size={34}>
                    <Globe size={16} color={APP_COLORS.accent} />
                  </IconTile>
                }
              />
            </ListGroup>
          </FadeIn>

          <FadeIn index={2}>
            <ListGroup title="Budget" footer="Savings goal can be 0–60%.">
              <InputRow
                icon={<Wallet size={16} color={APP_COLORS.primaryLight} />}
                color={APP_COLORS.primaryLight}
                title="Monthly budget"
                prefix={currencyInfo.symbol}
                value={budgetText}
                onChangeText={setBudgetText}
                keyboardType="decimal-pad"
              />
              <InputRow
                icon={<PiggyBank size={16} color="#F472B6" />}
                color="#F472B6"
                title="Savings goal"
                suffix="%"
                value={savingsText}
                onChangeText={(v) => setSavingsText(v.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
              />
              <InputRow
                icon={<PartyPopper size={16} color="#FBBF24" />}
                color="#FBBF24"
                title="Guilt-free fun money"
                subtitle="Optional · leave empty to remove"
                prefix={currencyInfo.symbol}
                value={funMoneyText}
                onChangeText={setFunMoneyText}
                keyboardType="decimal-pad"
              />
            </ListGroup>
          </FadeIn>

          <FadeIn index={3} style={{ gap: SPACE.sm }}>
            <Text style={styles.groupTitle}>SUBSCRIPTION REMINDERS</Text>
            <View style={styles.reminderCard}>
              <View style={styles.reminderHead}>
                <IconTile color={APP_COLORS.accent} size={34}>
                  <Bell size={16} color={APP_COLORS.accent} />
                </IconTile>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Remind me</Text>
                  <Text style={styles.rowSub}>Before a subscription renews</Text>
                </View>
              </View>
              <SegmentedControl
                segments={daySegments}
                value={reminderDays}
                onChange={setReminderDays}
              />
              <View style={styles.divider} />
              <InputRow
                bare
                icon={<Clock size={16} color="#22D3EE" />}
                color="#22D3EE"
                title="At"
                subtitle="24-hour time"
                value={reminderTime}
                onChangeText={setReminderTime}
                placeholder="09:00"
                keyboardType="numbers-and-punctuation"
                invalid={!timeValid}
              />
            </View>
          </FadeIn>

          {message ? (
            <View
              style={[
                styles.message,
                message.tone === 'success' ? styles.messageOk : styles.messageErr,
              ]}
            >
              {message.tone === 'success' ? (
                <CircleCheck size={16} color={APP_COLORS.primaryLight} />
              ) : (
                <CircleAlert size={16} color={APP_COLORS.danger} />
              )}
              <Text style={styles.messageText}>{message.text}</Text>
            </View>
          ) : null}

          <PremiumButton
            title="Save changes"
            variant="primary"
            icon={<Check size={17} color="#09090B" strokeWidth={2.4} />}
            onPress={handleSave}
            loading={saving}
          />

          <AdminPanel />

          <ListGroup title="Privacy & data">
            <ListRow
              title="Privacy policy"
              onPress={() => openLink(PRIVACY_URL)}
              left={
                <IconTile color={APP_COLORS.primaryLight} size={34}>
                  <ShieldCheck size={16} color={APP_COLORS.primaryLight} />
                </IconTile>
              }
            />
            <ListRow
              title="Terms of use"
              onPress={() => openLink(TERMS_URL)}
              left={
                <IconTile color={APP_COLORS.accent} size={34}>
                  <FileText size={16} color={APP_COLORS.accent} />
                </IconTile>
              }
            />
          </ListGroup>

          <ListGroup>
            <ListRow
              title={signingOut ? 'Signing out…' : 'Sign out'}
              destructive
              chevron={false}
              onPress={handleSignOut}
              left={
                <IconTile color={APP_COLORS.danger} size={34}>
                  <LogOut size={16} color={APP_COLORS.danger} />
                </IconTile>
              }
            />
            <ListRow
              title={deleting ? 'Deleting account…' : 'Delete account'}
              subtitle="Permanently removes your account and data"
              destructive
              chevron={false}
              onPress={handleDeleteAccount}
              left={
                <IconTile color={APP_COLORS.danger} size={34}>
                  <Trash2 size={16} color={APP_COLORS.danger} />
                </IconTile>
              }
            />
          </ListGroup>

          <Text style={styles.version}>Pockit · v{appVersion}</Text>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={currencyModal}
        transparent
        animationType="slide"
        onRequestClose={() => setCurrencyModal(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setCurrencyModal(false)} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, SPACE.lg) }]}>
          <View style={styles.grabber} />
          <View style={styles.sheetHead}>
            <Text style={[TYPE.heading, { flex: 1 }]}>Display currency</Text>
            <IconButton
              accessibilityLabel="Close"
              onPress={() => setCurrencyModal(false)}
              size={32}
            >
              <X size={16} color={APP_COLORS.textSecondary} />
            </IconButton>
          </View>
          <ScrollView style={{ maxHeight: 440 }}>
            <ListGroup>
              {CURRENCIES.map((c) => {
                const active = currency === c.code;
                return (
                  <ListRow
                    key={c.code}
                    title={c.code}
                    subtitle={c.name}
                    chevron={false}
                    onPress={() => {
                      setCurrency(c.code);
                      setCurrencyModal(false);
                    }}
                    left={
                      <View style={[styles.symbolTile, active ? styles.symbolTileActive : null]}>
                        <Text
                          style={[styles.symbolText, active ? { color: '#09090B' } : null]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                        >
                          {c.symbol}
                        </Text>
                      </View>
                    }
                    right={active ? <Check size={18} color={APP_COLORS.primaryLight} /> : null}
                  />
                );
              })}
            </ListGroup>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

/* ───────────────────────── InputRow ───────────────────────── */

function InputRow({
  icon,
  color,
  title,
  subtitle,
  prefix,
  suffix,
  value,
  onChangeText,
  keyboardType,
  placeholder = '0',
  invalid,
  bare,
}: {
  icon: React.ReactNode;
  color: string;
  title: string;
  subtitle?: string;
  prefix?: string;
  suffix?: string;
  value: string;
  onChangeText: (v: string) => void;
  keyboardType?: React.ComponentProps<typeof TextInput>['keyboardType'];
  placeholder?: string;
  invalid?: boolean;
  bare?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.inputRow, bare ? styles.inputRowBare : null]}>
      <IconTile color={color} size={34}>
        {icon}
      </IconTile>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.rowSub}>{subtitle}</Text> : null}
      </View>
      <View
        style={[
          styles.inlineBox,
          focused ? { borderColor: APP_COLORS.primary } : null,
          invalid ? { borderColor: APP_COLORS.danger } : null,
        ]}
      >
        {prefix ? <Text style={styles.affix}>{prefix}</Text> : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={APP_COLORS.textMuted}
          keyboardType={keyboardType}
          selectionColor={APP_COLORS.primary}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={styles.inlineInput}
        />
        {suffix ? <Text style={styles.affix}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  content: { padding: SPACE.lg, gap: SPACE.xl },

  profileRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md + 2 },
  name: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: APP_COLORS.text,
  },
  email: { fontSize: 13, color: APP_COLORS.textMuted, marginTop: 2 },

  groupTitle: { ...TYPE.overline, marginLeft: 4 },
  reminderCard: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    padding: 14,
    gap: SPACE.md + 2,
  },
  reminderHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  divider: {
    height: 1,
    backgroundColor: APP_COLORS.borderSubtle,
    marginHorizontal: -14,
  },

  rowTitle: { fontSize: 15, fontWeight: '600', color: APP_COLORS.text },
  rowSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 60,
  },
  inputRowBare: { paddingHorizontal: 0, paddingVertical: 0, minHeight: 0 },
  inlineBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minWidth: 96,
    maxWidth: 150,
    height: 38,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm + 2,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  affix: { fontSize: 13, fontWeight: '600', color: APP_COLORS.textMuted },
  inlineInput: {
    flex: 1,
    minWidth: 40,
    paddingVertical: 0,
    color: APP_COLORS.text,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },

  message: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    padding: SPACE.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  messageOk: {
    backgroundColor: APP_COLORS.successContainer,
    borderColor: APP_COLORS.borderGlow,
  },
  messageErr: {
    backgroundColor: APP_COLORS.dangerContainer,
    borderColor: 'rgba(239, 68, 68, 0.28)',
  },
  messageText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: APP_COLORS.textSecondary,
  },

  version: { textAlign: 'center', color: APP_COLORS.textMuted, fontSize: 12 },

  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  sheet: {
    backgroundColor: APP_COLORS.surface,
    borderTopLeftRadius: RADIUS.xl + 4,
    borderTopRightRadius: RADIUS.xl + 4,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: APP_COLORS.borderSubtle,
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.sm,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: APP_COLORS.border,
    marginBottom: SPACE.md,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    marginBottom: SPACE.lg,
  },
  symbolTile: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    paddingHorizontal: 3,
  },
  symbolTileActive: { backgroundColor: '#FAFAFA', borderColor: '#FAFAFA' },
  symbolText: {
    fontSize: 14,
    fontWeight: '700',
    color: APP_COLORS.primaryLight,
  },
});

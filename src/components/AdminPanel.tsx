import { router } from 'expo-router';
import {
  ChevronRight,
  Download,
  MessageSquareText,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { APP_COLORS, RADIUS, SPACE } from '../constants/theme';
import { CURRENT_BUILD } from '../hooks/useAppAccess';
import { AdminStats, getAdminStats, setAppPaused, setRequiredBuild } from '../services/appConfig';
import { useAppConfigStore } from '../stores/appConfigStore';
import { useAuthStore } from '../stores/authStore';
import { IconTile, Toggle } from './ui';

/** Settings section visible only to admins: pause switch + growth numbers. */
export function AdminPanel() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAppConfigStore((s) => s.isAdmin);
  const paused = useAppConfigStore((s) => s.paused);
  const liveMessage = useAppConfigStore((s) => s.message);
  // null = not edited, so the field follows the live value from Firestore.
  const [draft, setDraft] = useState<string | null>(null);
  const message = draft ?? liveMessage;
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    void getAdminStats().then((s) => alive && setStats(s));
    return () => {
      alive = false;
    };
  }, [isAdmin]);

  const refreshStats = async () => {
    setLoadingStats(true);
    try {
      setStats(await getAdminStats());
    } finally {
      setLoadingStats(false);
    }
  };

  if (!isAdmin || !user?.email) return null;
  const adminEmail = user.email;

  const write = async (nextPaused: boolean) => {
    setSaving(true);
    try {
      await setAppPaused({ paused: nextPaused, message, adminEmail });
      setDraft(null);
    } catch (err) {
      Alert.alert(
        'Could not update',
        err instanceof Error ? err.message : 'Check your connection and Firestore rules.'
      );
    } finally {
      setSaving(false);
    }
  };

  const onToggle = (next: boolean) => {
    if (saving) return;
    if (next) {
      Alert.alert(
        'Pause Pockit for everyone?',
        'All users except admins will see a “We’ll be right back” screen. They stay signed in, and their data is untouched. You stay signed in and can keep using the app normally.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Pause app', style: 'destructive', onPress: () => void write(true) },
        ]
      );
    } else {
      Alert.alert('Resume Pockit?', 'Everyone gets access again right away.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Resume', onPress: () => void write(false) },
      ]);
    }
  };

  const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString());

  return (
    <View style={{ gap: SPACE.sm }}>
      <View style={styles.titleRow}>
        <ShieldCheck size={13} color={APP_COLORS.accent} />
        <Text style={styles.groupTitle}>ADMIN</Text>
      </View>

      <View style={[styles.card, paused ? styles.cardPaused : null]}>
        <View style={styles.row}>
          <IconTile color={paused ? APP_COLORS.warning : APP_COLORS.primaryLight} size={38}>
            {paused ? (
              <PauseCircle size={18} color={APP_COLORS.warning} />
            ) : (
              <PlayCircle size={18} color={APP_COLORS.primaryLight} />
            )}
          </IconTile>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{paused ? 'Paused for users' : 'App is live'}</Text>
            <Text style={styles.rowSub}>
              {paused
                ? 'Users see the maintenance screen. You still have full access.'
                : 'Pause to temporarily block everyone except admins.'}
            </Text>
          </View>
          {saving ? (
            <ActivityIndicator color={APP_COLORS.textMuted} />
          ) : (
            <Toggle value={paused} onValueChange={onToggle} />
          )}
        </View>

        <View style={styles.divider} />
        <Text style={styles.inputLabel}>Message on the pause screen (optional)</Text>
        <TextInput
          value={message}
          onChangeText={setDraft}
          placeholder="e.g. We’re adding payments. Back by 6 PM!"
          placeholderTextColor={APP_COLORS.textMuted}
          style={styles.input}
          maxLength={280}
          multiline
        />
        {paused && message.trim() !== liveMessage ? (
          <Pressable style={styles.inlineBtn} onPress={() => void write(true)} disabled={saving}>
            <Text style={styles.inlineBtnText}>Update message</Text>
          </Pressable>
        ) : null}
      </View>

      <AppVersionCard adminEmail={adminEmail} />

      <View style={styles.card}>
        <View style={styles.statsHead}>
          <Text style={styles.rowTitle}>Growth</Text>
          <Pressable onPress={() => void refreshStats()} hitSlop={8} disabled={loadingStats}>
            {loadingStats ? (
              <ActivityIndicator size="small" color={APP_COLORS.textMuted} />
            ) : (
              <RefreshCw size={15} color={APP_COLORS.textMuted} />
            )}
          </Pressable>
        </View>
        <View style={styles.statsRow}>
          <Stat icon={<Users size={15} color={APP_COLORS.primaryLight} />} label="Users" value={fmt(stats?.users)} />
          <Stat
            icon={<MessageSquareText size={15} color={APP_COLORS.accent} />}
            label="Feedback"
            value={fmt(stats?.feedback)}
          />
          <Stat
            icon={<Star size={15} color="#FBBF24" />}
            label="Avg rating"
            value={stats?.avgRating != null ? stats.avgRating.toFixed(1) : '—'}
          />
        </View>
        <Text style={styles.hint}>
          Read individual feedback (with emails) in Firebase console → Firestore → feedback.
        </Text>
      </View>
    </View>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <View style={styles.stat}>
      {icon}
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/** Dashboard notice for the admin while the app is paused for everyone else. */
/**
 * Forces everyone on an older build to download the new APK. Workflow: install the
 * new build on this phone, paste its download link, tap "Require this build".
 */
function AppVersionCard({ adminEmail }: { adminEmail: string }) {
  const minBuild = useAppConfigStore((s) => s.minBuild);
  const liveUrl = useAppConfigStore((s) => s.downloadUrl);
  const liveNote = useAppConfigStore((s) => s.updateMessage);
  // null = not edited, so the fields follow the live values.
  const [urlDraft, setUrlDraft] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const url = urlDraft ?? liveUrl;
  const note = noteDraft ?? liveNote;
  const [saving, setSaving] = useState(false);

  const save = async (nextMin: number) => {
    setSaving(true);
    try {
      await setRequiredBuild({ minBuild: nextMin, downloadUrl: url, updateMessage: note, adminEmail });
      setUrlDraft(null);
      setNoteDraft(null);
    } catch (err) {
      Alert.alert(
        'Could not save',
        err instanceof Error ? err.message : 'Check your connection and that the rules are deployed.'
      );
    } finally {
      setSaving(false);
    }
  };

  const requireThisBuild = () => {
    if (CURRENT_BUILD == null) return;
    if (!/^https?:\/\/\S+$/i.test(url.trim())) {
      Alert.alert('Add the download link', 'Paste the link to the new APK (from the EAS build page) first.');
      return;
    }
    Alert.alert(
      `Require build ${CURRENT_BUILD}?`,
      'Everyone on an older build will be asked to download the update before they can use the app.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Require', style: 'destructive', onPress: () => void save(CURRENT_BUILD!) },
      ]
    );
  };

  const changed = url.trim() !== liveUrl || note.trim() !== liveNote;

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <IconTile color={APP_COLORS.accent} size={38}>
          <Download size={18} color={APP_COLORS.accent} />
        </IconTile>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>App version</Text>
          <Text style={styles.rowSub}>
            {`This phone: build ${CURRENT_BUILD ?? '— (dev)'} · `}
            {minBuild > 0 ? `Required: build ${minBuild}` : 'No minimum set'}
          </Text>
        </View>
        {saving ? <ActivityIndicator color={APP_COLORS.textMuted} /> : null}
      </View>

      <View style={styles.divider} />
      <Text style={styles.inputLabel}>Download link for the new version</Text>
      <TextInput
        value={url}
        onChangeText={setUrlDraft}
        placeholder="https://expo.dev/artifacts/eas/…apk"
        placeholderTextColor={APP_COLORS.textMuted}
        style={[styles.input, styles.inputSingle]}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        maxLength={500}
      />
      <Text style={styles.inputLabel}>Message on the update screen (optional)</Text>
      <TextInput
        value={note}
        onChangeText={setNoteDraft}
        placeholder="e.g. Bill scanning totals fixed."
        placeholderTextColor={APP_COLORS.textMuted}
        style={styles.input}
        maxLength={280}
        multiline
      />

      <View style={styles.btnRow}>
        {CURRENT_BUILD != null && CURRENT_BUILD !== minBuild ? (
          <Pressable style={styles.inlineBtn} onPress={requireThisBuild} disabled={saving}>
            <Text style={styles.inlineBtnText}>{`Require build ${CURRENT_BUILD}`}</Text>
          </Pressable>
        ) : null}
        {minBuild > 0 && changed ? (
          <Pressable style={styles.inlineBtn} onPress={() => void save(minBuild)} disabled={saving}>
            <Text style={styles.inlineBtnText}>Save link & message</Text>
          </Pressable>
        ) : null}
        {minBuild > 0 ? (
          <Pressable style={styles.inlineBtn} onPress={() => void save(0)} disabled={saving}>
            <Text style={styles.inlineBtnText}>Stop requiring</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.hint}>
        {CURRENT_BUILD == null
          ? 'Open this in an installed build (not the dev server) to set a required version.'
          : 'Bug fixes sent with `eas update` install by themselves. Use this only after a new APK build.'}
      </Text>
    </View>
  );
}

export function AdminPausedBanner() {
  const isAdmin = useAppConfigStore((s) => s.isAdmin);
  const paused = useAppConfigStore((s) => s.paused);
  if (!isAdmin || !paused) return null;
  return (
    <Pressable style={styles.banner} onPress={() => router.push('/settings')}>
      <PauseCircle size={16} color={APP_COLORS.warning} />
      <View style={{ flex: 1 }}>
        <Text style={styles.bannerTitle}>Paused for users</Text>
        <Text style={styles.bannerSub}>You’re in admin mode. Tap to resume.</Text>
      </View>
      <ChevronRight size={16} color={APP_COLORS.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  groupTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.9, color: APP_COLORS.accent },
  card: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    padding: SPACE.lg,
    gap: SPACE.md,
  },
  cardPaused: { borderColor: 'rgba(245, 158, 11, 0.35)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  rowTitle: { fontSize: 15, fontWeight: '600', color: APP_COLORS.text },
  rowSub: { fontSize: 12, lineHeight: 17, color: APP_COLORS.textMuted, marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: APP_COLORS.border },
  inputLabel: { fontSize: 12, fontWeight: '600', color: APP_COLORS.textSecondary },
  input: {
    minHeight: 64,
    borderRadius: RADIUS.md,
    backgroundColor: APP_COLORS.background,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    color: APP_COLORS.text,
    fontSize: 14,
    padding: SPACE.md,
    textAlignVertical: 'top',
  },
  inputSingle: { minHeight: 0 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  inlineBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: RADIUS.full,
    backgroundColor: APP_COLORS.surfaceHover,
  },
  inlineBtnText: { fontSize: 13, fontWeight: '600', color: APP_COLORS.text },
  statsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statsRow: { flexDirection: 'row', gap: SPACE.sm },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: SPACE.md,
    borderRadius: RADIUS.md,
    backgroundColor: APP_COLORS.background,
  },
  statValue: { fontSize: 17, fontWeight: '800', color: APP_COLORS.text },
  statLabel: { fontSize: 10.5, fontWeight: '600', color: APP_COLORS.textMuted },
  hint: { fontSize: 11.5, lineHeight: 16, color: APP_COLORS.textMuted },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    padding: SPACE.md,
    paddingHorizontal: SPACE.lg,
    borderRadius: RADIUS.lg,
    backgroundColor: APP_COLORS.warningContainer,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  bannerTitle: { fontSize: 14, fontWeight: '700', color: APP_COLORS.text },
  bannerSub: { fontSize: 12, color: APP_COLORS.textSecondary, marginTop: 1 },
});

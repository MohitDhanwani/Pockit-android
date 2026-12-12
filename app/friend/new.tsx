import { router } from 'expo-router';
import { AtSign, Link2, UserRound, UserRoundPlus } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { FadeIn, PremiumButton, PremiumInput, SpotlightCard, UserAvatar } from '../../src/components/ui';
import { APP_COLORS } from '../../src/constants/theme';
import { createGroup } from '../../src/services/groups';
import { useAuthStore } from '../../src/stores/authStore';
import { useGroupStore } from '../../src/stores/groupStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { userMessage } from '../../src/lib/userError';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function NewFriendScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const groups = useGroupStore((s) => s.groups);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const create = async (trimmedName: string, emailLower: string) => {
    if (!user || !profile) return;
    submittingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const id = await createGroup({
        name: trimmedName,
        type: 'direct',
        currency: profile.currency,
        createdBy: user.uid,
        creatorName: profile.displayName,
        creatorEmail: profile.email,
        membersInput: [{ name: trimmedName, email: emailLower || undefined }],
      });
      router.replace(`/group/${id}`);
    } catch (err) {
      setError(userMessage(err, 'Failed to add friend.'));
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const handleCreate = () => {
    if (submittingRef.current) return;
    if (!user || !profile) {
      setError('Your profile is still loading. Try again in a moment.');
      return;
    }
    const trimmedName = name.trim();
    const emailLower = email.trim().toLowerCase();
    if (!trimmedName) {
      setError('Enter your friend’s name.');
      return;
    }
    if (emailLower && !EMAIL_RE.test(emailLower)) {
      setEmailError('That email doesn’t look right.');
      return;
    }
    if (emailLower && emailLower === profile.email.toLowerCase()) {
      setEmailError('That’s your own email.');
      return;
    }

    // Avoid creating a duplicate 1-to-1 with someone you already split with.
    const existing = emailLower
      ? groups.find(
          (g) =>
            g.type === 'direct' &&
            Object.values(g.members).some((m) => m.email?.toLowerCase() === emailLower)
        )
      : undefined;
    if (existing) {
      Alert.alert('Already added', `You already split with ${existing.name}.`, [
        { text: 'Open', onPress: () => router.replace(`/group/${existing.id}`) },
        { text: 'Add anyway', onPress: () => void create(trimmedName, emailLower) },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }
    void create(trimmedName, emailLower);
  };

  const previewName = name.trim() || 'New friend';

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Add friend" subtitle="Split bills one-on-one" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <FadeIn index={0}>
            <SpotlightCard glow innerStyle={styles.preview}>
              <UserAvatar name={previewName} size={60} />
              <Text style={[styles.previewName, !name.trim() ? { color: APP_COLORS.textMuted } : null]} numberOfLines={1}>
                {previewName}
              </Text>
              <Text style={styles.previewSub} numberOfLines={1}>
                {email.trim() ? email.trim().toLowerCase() : 'No email · tracked by name'}
              </Text>
            </SpotlightCard>
          </FadeIn>

          <FadeIn index={1} style={{ gap: 14 }}>
            <PremiumInput
              label="Name"
              value={name}
              onChangeText={(t) => {
                setName(t);
                if (error) setError(null);
              }}
              placeholder="e.g. Rohan"
              autoFocus
              returnKeyType="next"
              left={<UserRound size={16} color={APP_COLORS.textMuted} strokeWidth={2} />}
            />
            <PremiumInput
              label="Email (optional)"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                if (emailError) setEmailError(null);
              }}
              placeholder="rohan@example.com"
              returnKeyType="done"
              onSubmitEditing={handleCreate}
              errorText={emailError ?? undefined}
              left={<AtSign size={16} color={APP_COLORS.textMuted} strokeWidth={2} />}
            />
          </FadeIn>

          <FadeIn index={2}>
            <View style={styles.infoBox}>
              <Link2 size={15} color={APP_COLORS.accent} strokeWidth={2} />
              <Text style={styles.infoText}>
                If they already use the app they’re linked right away. Otherwise they link
                automatically when they sign in with this email.
              </Text>
            </View>
          </FadeIn>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </ScrollView>

        <SafeAreaView edges={['bottom']} style={styles.footer}>
          <PremiumButton
            title="Add friend"
            icon={<UserRoundPlus size={16} color="#09090B" strokeWidth={2.2} />}
            onPress={handleCreate}
            loading={saving}
            disabled={!name.trim()}
          />
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  content: { padding: 16, gap: 18, paddingBottom: 32 },
  preview: { alignItems: 'center', paddingVertical: 24, gap: 4 },
  previewName: {
    marginTop: 10,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: APP_COLORS.text,
  },
  previewSub: { fontSize: 13, color: APP_COLORS.textMuted },
  infoBox: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: APP_COLORS.accentContainer,
    borderWidth: 1,
    borderColor: 'rgba(129, 140, 248, 0.22)',
  },
  infoText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: APP_COLORS.textSecondary },
  errorText: { color: APP_COLORS.danger, fontSize: 13, textAlign: 'center' },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.borderSubtle,
    backgroundColor: APP_COLORS.background,
  },
});

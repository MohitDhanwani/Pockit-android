import { router } from 'expo-router';
import { AtSign, Plus, UserRound, UsersRound, X } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import {
  FadeIn,
  IconTile,
  PremiumButton,
  PremiumInput,
  SectionLabel,
  SpotlightCard,
  UserAvatar,
} from '../../src/components/ui';
import { APP_COLORS } from '../../src/constants/theme';
import { NewMemberInput, createGroup } from '../../src/services/groups';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { userMessage } from '../../src/lib/userError';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function NewGroupScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);

  const [name, setName] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [members, setMembers] = useState<NewMemberInput[]>([]);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  /** Validates the draft member; returns the normalized input or an error message. */
  const validateDraft = (
    list: NewMemberInput[]
  ): { member: NewMemberInput | null; error: string | null } => {
    const n = memberName.trim();
    const e = memberEmail.trim().toLowerCase();
    if (!n && !e) return { member: null, error: null };
    if (e && !EMAIL_RE.test(e)) return { member: null, error: 'That email doesn’t look right.' };
    if (e && profile && e === profile.email.toLowerCase()) {
      return { member: null, error: 'You’re already in the group.' };
    }
    if (e && list.some((m) => m.email === e)) {
      return { member: null, error: 'This email is already on the list.' };
    }
    return { member: { name: n || e.split('@')[0], email: e || undefined }, error: null };
  };

  const addMember = () => {
    const { member, error: err } = validateDraft(members);
    setMemberError(err);
    if (!member) return;
    setMembers((prev) => [...prev, member]);
    setMemberName('');
    setMemberEmail('');
  };

  const removeMember = (idx: number) => {
    setMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreate = async () => {
    if (submittingRef.current) return;
    if (!user || !profile) {
      setError('Your profile is still loading. Try again in a moment.');
      return;
    }
    if (!name.trim()) {
      setError('Give the group a name.');
      return;
    }

    // Include a member that was typed but not yet added to the list.
    const { member: pending, error: draftErr } = validateDraft(members);
    if (draftErr) {
      setMemberError(draftErr);
      return;
    }
    const finalMembers = pending ? [...members, pending] : members;

    submittingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const id = await createGroup({
        name: name.trim(),
        type: 'group',
        currency: profile.currency,
        createdBy: user.uid,
        creatorName: profile.displayName,
        creatorEmail: profile.email,
        membersInput: finalMembers,
      });
      router.replace(`/group/${id}`);
    } catch (err) {
      setError(userMessage(err, 'Failed to create group.'));
      submittingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="New group" subtitle={profile ? `Amounts in ${profile.currency}` : undefined} />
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
            <SpotlightCard glow innerStyle={styles.nameCard}>
              <IconTile color={APP_COLORS.primaryLight} size={44}>
                <UsersRound size={20} color={APP_COLORS.primaryLight} strokeWidth={2} />
              </IconTile>
              <PremiumInput
                containerStyle={{ flex: 1 }}
                label="Group name"
                value={name}
                onChangeText={(t) => {
                  setName(t);
                  if (error) setError(null);
                }}
                placeholder="Goa trip, Flatmates…"
                autoFocus
                returnKeyType="next"
              />
            </SpotlightCard>
          </FadeIn>

          <FadeIn index={1} style={{ gap: 8 }}>
            <SectionLabel>{`Members · ${members.length + 1}`}</SectionLabel>
            <View style={styles.list}>
              <View style={[styles.memberRow, members.length > 0 ? styles.divider : null]}>
                <UserAvatar name={profile?.displayName ?? 'You'} photoURL={profile?.photoURL} size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName} numberOfLines={1}>
                    {profile?.displayName ?? 'You'}
                  </Text>
                  <Text style={styles.memberSub} numberOfLines={1}>
                    You · owner
                  </Text>
                </View>
              </View>
              {members.map((m, idx) => (
                <View
                  key={`${m.email ?? m.name}_${idx}`}
                  style={[styles.memberRow, idx < members.length - 1 ? styles.divider : null]}
                >
                  <UserAvatar name={m.name} size={34} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {m.name}
                    </Text>
                    <Text style={styles.memberSub} numberOfLines={1}>
                      {m.email ? `${m.email} · invite on sign-in` : 'Name only'}
                    </Text>
                  </View>
                  <Pressable
                    hitSlop={8}
                    accessibilityLabel={`Remove ${m.name}`}
                    onPress={() => removeMember(idx)}
                    style={styles.removeBtn}
                  >
                    <X size={14} color={APP_COLORS.textMuted} strokeWidth={2.2} />
                  </Pressable>
                </View>
              ))}
            </View>
          </FadeIn>

          <FadeIn index={2}>
            <SpotlightCard innerStyle={{ gap: 12 }}>
              <SectionLabel>Add someone</SectionLabel>
              <PremiumInput
                placeholder="Name"
                value={memberName}
                onChangeText={(t) => {
                  setMemberName(t);
                  if (memberError) setMemberError(null);
                }}
                left={<UserRound size={16} color={APP_COLORS.textMuted} strokeWidth={2} />}
                returnKeyType="next"
              />
              <PremiumInput
                placeholder="Email (optional)"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                value={memberEmail}
                onChangeText={(t) => {
                  setMemberEmail(t);
                  if (memberError) setMemberError(null);
                }}
                left={<AtSign size={16} color={APP_COLORS.textMuted} strokeWidth={2} />}
                onSubmitEditing={addMember}
                returnKeyType="done"
                errorText={memberError ?? undefined}
                helper="With an email they link automatically when they sign in."
              />
              <PremiumButton
                title="Add to group"
                variant="secondary"
                compact
                disabled={!memberName.trim() && !memberEmail.trim()}
                icon={<Plus size={15} color={APP_COLORS.text} strokeWidth={2.2} />}
                onPress={addMember}
              />
            </SpotlightCard>
          </FadeIn>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </ScrollView>

        <SafeAreaView edges={['bottom']} style={styles.footer}>
          <PremiumButton
            title={`Create group${members.length > 0 ? ` · ${members.length + 1} people` : ''}`}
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
  content: { padding: 16, gap: 20, paddingBottom: 32 },
  nameCard: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  list: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    overflow: 'hidden',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: APP_COLORS.borderSubtle },
  memberName: { fontSize: 15, fontWeight: '600', color: APP_COLORS.text },
  memberSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 1 },
  removeBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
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

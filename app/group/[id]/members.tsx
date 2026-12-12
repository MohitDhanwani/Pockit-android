import { useLocalSearchParams } from 'expo-router';
import { AtSign, UserRound, UserRoundPlus, Users } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { EmptyState } from '../../../src/components/EmptyState';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import {
  FadeIn,
  ListGroup,
  ListRow,
  PremiumButton,
  PremiumInput,
  SectionLabel,
  SpotlightCard,
  UserAvatar,
} from '../../../src/components/ui';
import { APP_COLORS } from '../../../src/constants/theme';
import { computeGroupBalances, getUserMemberId } from '../../../src/lib/balances';
import { formatMinor } from '../../../src/lib/money';
import { addMemberToGroup, updatePlaceholderMember } from '../../../src/services/groups';
import { useAuthStore } from '../../../src/stores/authStore';
import { useGroupStore } from '../../../src/stores/groupStore';
import { GroupMember, SettlementDoc, SplitExpenseDoc } from '../../../src/types';
import { userMessage } from '../../../src/lib/userError';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMPTY_EXPENSES: SplitExpenseDoc[] = [];
const EMPTY_SETTLEMENTS: SettlementDoc[] = [];

function memberStatus(m: GroupMember): string {
  if (!m.isPlaceholder) return 'Linked';
  return m.email ? 'Invite pending' : 'Name only';
}

export default function GroupMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const groupsLoading = useGroupStore((s) => s.loading);
  const group = useGroupStore((s) => s.groups.find((g) => g.id === id));
  const splitExpenses = useGroupStore((s) =>
    id ? s.splitExpensesByGroup[id] ?? EMPTY_EXPENSES : EMPTY_EXPENSES
  );
  const settlements = useGroupStore((s) =>
    id ? s.settlementsByGroup[id] ?? EMPTY_SETTLEMENTS : EMPTY_SETTLEMENTS
  );

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const addingRef = useRef(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const balances = useMemo(
    () => (group ? computeGroupBalances(group.members, splitExpenses, settlements) : {}),
    [group, splitExpenses, settlements]
  );

  if (!group) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Members" />
        {groupsLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={APP_COLORS.textMuted} />
          </View>
        ) : (
          <EmptyState
            icon={<Users size={24} color={APP_COLORS.textMuted} strokeWidth={2} />}
            title="Group not found"
            subtitle="It may have been deleted."
          />
        )}
      </View>
    );
  }

  const myMemberId = user ? getUserMemberId(group, user.uid) : null;
  const entries = Object.entries(group.members).sort(([a], [b]) =>
    a === myMemberId ? -1 : b === myMemberId ? 1 : 0
  );

  const emailTaken = (email: string, exceptId?: string) =>
    Object.entries(group.members).some(
      ([mid, m]) => mid !== exceptId && m.email?.toLowerCase() === email
    );

  const handleAddMember = async () => {
    if (addingRef.current) return;
    const n = newName.trim();
    const e = newEmail.trim().toLowerCase();
    if (!n && !e) {
      setAddError('Enter a name or an email.');
      return;
    }
    if (e && !EMAIL_RE.test(e)) {
      setAddError('That email doesn’t look right.');
      return;
    }
    if (e && emailTaken(e)) {
      setAddError('Someone with this email is already in the group.');
      return;
    }
    addingRef.current = true;
    setAdding(true);
    setAddError(null);
    try {
      await addMemberToGroup(group.id, { name: n || e.split('@')[0], email: e || undefined });
      setNewName('');
      setNewEmail('');
    } catch (err) {
      setAddError(userMessage(err, 'Failed to add member.'));
    } finally {
      addingRef.current = false;
      setAdding(false);
    }
  };

  const openEdit = (memberId: string, member: GroupMember) => {
    setEditingId(memberId);
    setEditName(member.name);
    setEditEmail(member.email ?? '');
    setEditError(null);
  };

  const closeEdit = () => {
    if (editSaving) return;
    setEditingId(null);
  };

  const handleSaveEdit = async () => {
    if (!editingId || editSaving) return;
    const n = editName.trim();
    const e = editEmail.trim().toLowerCase();
    if (!n) {
      setEditError('Name can’t be empty.');
      return;
    }
    if (e && !EMAIL_RE.test(e)) {
      setEditError('That email doesn’t look right.');
      return;
    }
    if (e && emailTaken(e, editingId)) {
      setEditError('Someone with this email is already in the group.');
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      await updatePlaceholderMember(group.id, editingId, { name: n, email: e || undefined });
      setEditingId(null);
    } catch (err) {
      setEditError(userMessage(err, 'Failed to save changes.'));
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Members" subtitle={`${entries.length} people · ${group.name}`} />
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
            <ListGroup
              title="In this group"
              footer="Tap a name-only or pending member to edit them or attach an email."
            >
              {entries.map(([memberId, member]) => {
                const bal = balances[memberId] ?? 0;
                const isMe = memberId === myMemberId;
                return (
                  <ListRow
                    key={memberId}
                    title={isMe ? `${member.name} (you)` : member.name}
                    subtitle={`${member.email || 'No email'} · ${memberStatus(member)}`}
                    left={<UserAvatar name={member.name} size={34} />}
                    value={bal === 0 ? 'Settled' : formatMinor(bal, group.currency, { compact: true, showSign: true })}
                    valueColor={
                      bal > 0 ? APP_COLORS.success : bal < 0 ? APP_COLORS.danger : APP_COLORS.textMuted
                    }
                    onPress={member.isPlaceholder ? () => openEdit(memberId, member) : undefined}
                  />
                );
              })}
            </ListGroup>
          </FadeIn>

          <FadeIn index={1}>
            <SpotlightCard innerStyle={{ gap: 12 }}>
              <SectionLabel>Add member</SectionLabel>
              <PremiumInput
                placeholder="Name"
                value={newName}
                onChangeText={(t) => {
                  setNewName(t);
                  if (addError) setAddError(null);
                }}
                left={<UserRound size={16} color={APP_COLORS.textMuted} strokeWidth={2} />}
                returnKeyType="next"
              />
              <PremiumInput
                placeholder="Email (optional)"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                value={newEmail}
                onChangeText={(t) => {
                  setNewEmail(t);
                  if (addError) setAddError(null);
                }}
                left={<AtSign size={16} color={APP_COLORS.textMuted} strokeWidth={2} />}
                errorText={addError ?? undefined}
                helper="With an email they link automatically when they sign in."
                onSubmitEditing={handleAddMember}
                returnKeyType="done"
              />
              <PremiumButton
                title="Add member"
                icon={<UserRoundPlus size={16} color="#09090B" strokeWidth={2.2} />}
                onPress={handleAddMember}
                loading={adding}
                disabled={!newName.trim() && !newEmail.trim()}
              />
            </SpotlightCard>
          </FadeIn>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={editingId !== null}
        transparent
        animationType="fade"
        onRequestClose={closeEdit}
      >
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={closeEdit} />
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              <UserAvatar name={editName.trim() || '?'} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Edit member</Text>
                <Text style={styles.sheetSub}>Add an email to link them when they sign in.</Text>
              </View>
            </View>
            <PremiumInput
              label="Name"
              value={editName}
              onChangeText={setEditName}
              left={<UserRound size={16} color={APP_COLORS.textMuted} strokeWidth={2} />}
            />
            <PremiumInput
              label="Email"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={editEmail}
              onChangeText={setEditEmail}
              placeholder="name@example.com"
              left={<AtSign size={16} color={APP_COLORS.textMuted} strokeWidth={2} />}
              errorText={editError ?? undefined}
            />
            <View style={styles.sheetActions}>
              <PremiumButton title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={closeEdit} />
              <PremiumButton
                title="Save"
                style={{ flex: 1 }}
                onPress={handleSaveEdit}
                loading={editSaving}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, gap: 22, paddingBottom: 40 },
  modalRoot: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
  },
  sheet: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    padding: 18,
    gap: 14,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  sheetTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3, color: APP_COLORS.text },
  sheetSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
});

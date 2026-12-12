import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  Chip,
  Dialog,
  HelperText,
  IconButton,
  Portal,
  Text,
  TextInput,
} from 'react-native-paper';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { APP_COLORS } from '../../../src/constants/theme';
import { addMemberToGroup, updatePlaceholderMember } from '../../../src/services/groups';
import { useGroupStore } from '../../../src/stores/groupStore';

export default function GroupMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroupStore((s) => s.groups.find((g) => g.id === id));

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!group) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Members" />
      </View>
    );
  }

  const handleAddMember = async () => {
    if (!newName.trim() && !newEmail.trim()) {
      setError('Enter a name or email.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await addMemberToGroup(group.id, {
        name: newName.trim() || newEmail.trim().split('@')[0],
        email: newEmail.trim().toLowerCase() || undefined,
      });
      setNewName('');
      setNewEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add member.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingId || !editName.trim()) return;
    setSaving(true);
    try {
      await updatePlaceholderMember(group.id, editingId, {
        name: editName.trim(),
        email: editEmail.trim().toLowerCase() || undefined,
      });
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Members" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <Card.Title title="Current Members" />
          <Card.Content style={{ gap: 10 }}>
            {Object.entries(group.members).map(([memberId, member]) => (
              <View key={memberId} style={styles.memberRow}>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyLarge" style={{ fontWeight: '600' }}>
                    {member.name}
                  </Text>
                  <Text variant="bodySmall" style={{ color: APP_COLORS.textMuted }}>
                    {member.email || 'Name-only placeholder'}
                  </Text>
                </View>
                <Chip compact>
                  {member.isPlaceholder ? (member.email ? 'Pending' : 'Placeholder') : 'Linked'}
                </Chip>
                {member.isPlaceholder && (
                  <IconButton
                    icon="pencil-outline"
                    size={18}
                    onPress={() => {
                      setEditingId(memberId);
                      setEditName(member.name);
                      setEditEmail(member.email ?? '');
                    }}
                  />
                )}
              </View>
            ))}
          </Card.Content>
        </Card>

        <Card style={styles.card}>
          <Card.Title title="Add Member" />
          <Card.Content style={{ gap: 10 }}>
            <TextInput
              mode="outlined"
              label="Name"
              value={newName}
              onChangeText={setNewName}
            />
            <TextInput
              mode="outlined"
              label="Email (optional)"
              keyboardType="email-address"
              autoCapitalize="none"
              value={newEmail}
              onChangeText={setNewEmail}
            />
            {error ? (
              <HelperText type="error" visible>
                {error}
              </HelperText>
            ) : null}
            <Button mode="contained" onPress={handleAddMember} loading={saving} disabled={saving}>
              Add Member
            </Button>
          </Card.Content>
        </Card>
      </ScrollView>

      <Portal>
        <Dialog visible={editingId !== null} onDismiss={() => setEditingId(null)}>
          <Dialog.Title>Edit Placeholder</Dialog.Title>
          <Dialog.Content style={{ gap: 10 }}>
            <TextInput
              mode="outlined"
              label="Name"
              value={editName}
              onChangeText={setEditName}
            />
            <TextInput
              mode="outlined"
              label="Email (links on sign-in)"
              keyboardType="email-address"
              autoCapitalize="none"
              value={editEmail}
              onChangeText={setEditEmail}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setEditingId(null)}>Cancel</Button>
            <Button onPress={handleSaveEdit} loading={saving}>
              Save
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  card: {
    backgroundColor: APP_COLORS.surface,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});

import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, IconButton, Surface, Text, TextInput } from 'react-native-paper';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { APP_COLORS } from '../../src/constants/theme';
import { NewMemberInput, createGroup } from '../../src/services/groups';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfileStore } from '../../src/stores/profileStore';

export default function NewGroupScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);

  const [name, setName] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [members, setMembers] = useState<NewMemberInput[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addMember = () => {
    if (!memberName.trim() && !memberEmail.trim()) return;
    setMembers((prev) => [
      ...prev,
      {
        name: memberName.trim() || memberEmail.trim().split('@')[0],
        email: memberEmail.trim().toLowerCase() || undefined,
      },
    ]);
    setMemberName('');
    setMemberEmail('');
  };

  const removeMember = (idx: number) => {
    setMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreate = async () => {
    if (!user || !profile) return;
    if (!name.trim()) {
      setError('Please enter a group name.');
      return;
    }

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
        membersInput: members,
      });
      router.replace(`/group/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="New Group" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextInput
          mode="outlined"
          label="Group name *"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Goa Trip, Flatmates"
        />

        <Surface style={styles.box} elevation={0}>
          <Text variant="titleSmall" style={{ fontWeight: '700' }}>
            Add members (by email or name only)
          </Text>
          <TextInput
            mode="outlined"
            dense
            label="Member name"
            value={memberName}
            onChangeText={setMemberName}
          />
          <TextInput
            mode="outlined"
            dense
            label="Email (optional — links automatically)"
            keyboardType="email-address"
            autoCapitalize="none"
            value={memberEmail}
            onChangeText={setMemberEmail}
          />
          <Button mode="outlined" icon="plus" onPress={addMember}>
            Add to list
          </Button>
        </Surface>

        {members.length > 0 && (
          <View style={styles.list}>
            {members.map((m, idx) => (
              <View key={idx} style={styles.memberRow}>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMedium" style={{ fontWeight: '600' }}>
                    {m.name}
                  </Text>
                  <Text variant="bodySmall" style={{ color: APP_COLORS.textMuted }}>
                    {m.email ? m.email : 'Name-only placeholder'}
                  </Text>
                </View>
                <Chip compact>{m.email ? 'Email' : 'Placeholder'}</Chip>
                <IconButton icon="close" onPress={() => removeMember(idx)} />
              </View>
            ))}
          </View>
        )}

        {error ? (
          <HelperText type="error" visible>
            {error}
          </HelperText>
        ) : null}

        <Button mode="contained" onPress={handleCreate} loading={saving} disabled={saving}>
          Create Group
        </Button>
      </ScrollView>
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
    gap: 14,
  },
  box: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: APP_COLORS.surface,
    gap: 10,
  },
  list: {
    gap: 6,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: APP_COLORS.surface,
    paddingLeft: 12,
    borderRadius: 8,
  },
});

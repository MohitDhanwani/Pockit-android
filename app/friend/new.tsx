import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, TextInput } from 'react-native-paper';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { APP_COLORS } from '../../src/constants/theme';
import { createGroup } from '../../src/services/groups';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfileStore } from '../../src/stores/profileStore';

export default function NewFriendScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!user || !profile) return;
    if (!name.trim()) {
      setError("Please enter your friend's name.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const id = await createGroup({
        name: name.trim(),
        type: 'direct',
        currency: profile.currency,
        createdBy: user.uid,
        creatorName: profile.displayName,
        creatorEmail: profile.email,
        membersInput: [
          {
            name: name.trim(),
            email: email.trim().toLowerCase() || undefined,
          },
        ],
      });
      router.replace(`/group/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add friend.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Add Friend" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextInput
          mode="outlined"
          label="Friend's name *"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Rohan"
        />
        <TextInput
          mode="outlined"
          label="Email (optional)"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
          placeholder="rohan@example.com"
        />
        <HelperText type="info" visible>
          If your friend already uses the app, they link right away. Otherwise they link
          automatically when they sign in with this email.
        </HelperText>

        {error ? (
          <HelperText type="error" visible>
            {error}
          </HelperText>
        ) : null}

        <Button mode="contained" onPress={handleCreate} loading={saving} disabled={saving}>
          Add Friend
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
    gap: 12,
  },
});

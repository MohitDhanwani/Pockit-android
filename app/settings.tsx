import Constants from 'expo-constants';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import {
  Avatar,
  Button,
  Card,
  Dialog,
  Divider,
  HelperText,
  Portal,
  RadioButton,
  Text,
  TextInput,
} from 'react-native-paper';
import { ScreenHeader } from '../src/components/ScreenHeader';
import { CURRENCIES, getCurrencyInfo } from '../src/constants/currencies';
import { APP_COLORS } from '../src/constants/theme';
import { minorToDecimalString, parseToMinor } from '../src/lib/money';
import { signOutUser, updateUserProfile } from '../src/services/auth';
import { rescheduleSubscriptionReminders } from '../src/services/notifications';
import { useAuthStore } from '../src/stores/authStore';
import { useProfileStore } from '../src/stores/profileStore';
import { useSubscriptionStore } from '../src/stores/subscriptionStore';

export default function SettingsScreen() {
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
  const [reminderTime, setReminderTime] = useState(
    profile?.settings.reminderTime ?? '09:00'
  );
  const [currencyModal, setCurrencyModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleSave = async () => {
    if (!user || !profile) return;
    const budgetMinor = parseToMinor(budgetText, currency);
    const savingsPercent = Math.min(60, Math.max(0, Number(savingsText) || 0));
    const funMoneyMinor = parseToMinor(funMoneyText, currency);
    const days = Math.max(0, Math.min(30, Number(reminderDays) || 0));
    const timeValid = /^\d{2}:\d{2}$/.test(reminderTime.trim()) ? reminderTime.trim() : '09:00';

    setSaving(true);
    setMessage(null);
    try {
      await updateUserProfile(user.uid, {
        currency,
        profile: {
          ...profile.profile,
          monthlyBudgetMinor: budgetMinor,
          savingsGoalPercent: savingsPercent,
          ...(funMoneyMinor > 0 ? { funMoneyMinor } : {}),
        },
        settings: {
          reminderDaysBefore: days,
          reminderTime: timeValid,
        },
      });
      await rescheduleSubscriptionReminders(subscriptions, days, timeValid, currency);
      setMessage('Settings saved.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await signOutUser();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const currencyInfo = getCurrencyInfo(currency);
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Settings" />
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <Card.Content style={styles.profileRow}>
            {profile?.photoURL ? (
              <Avatar.Image size={56} source={{ uri: profile.photoURL }} />
            ) : (
              <Avatar.Text
                size={56}
                label={(profile?.displayName || 'U').slice(0, 2).toUpperCase()}
              />
            )}
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={styles.bold}>
                {profile?.displayName}
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                {profile?.email}
              </Text>
            </View>
          </Card.Content>
        </Card>

        <Card style={styles.card}>
          <Card.Title title="Budget & Currency" />
          <Card.Content style={styles.gap}>
            <Button mode="outlined" onPress={() => setCurrencyModal(true)}>
              Currency: {currencyInfo.symbol} {currencyInfo.code}
            </Button>
            <HelperText type="info" visible>
              Changing currency does not convert existing amounts.
            </HelperText>

            <TextInput
              mode="outlined"
              label={`Monthly budget (${currencyInfo.symbol})`}
              keyboardType="decimal-pad"
              value={budgetText}
              onChangeText={setBudgetText}
            />
            <TextInput
              mode="outlined"
              label="Savings goal (%)"
              keyboardType="numeric"
              value={savingsText}
              onChangeText={setSavingsText}
            />
            <TextInput
              mode="outlined"
              label={`Guilt-free fun money (${currencyInfo.symbol})`}
              keyboardType="decimal-pad"
              value={funMoneyText}
              onChangeText={setFunMoneyText}
            />
          </Card.Content>
        </Card>

        <Card style={styles.card}>
          <Card.Title title="Subscription Reminders" />
          <Card.Content style={styles.gap}>
            <TextInput
              mode="outlined"
              label="Remind days before"
              keyboardType="numeric"
              value={reminderDays}
              onChangeText={setReminderDays}
            />
            <TextInput
              mode="outlined"
              label="Reminder time (HH:mm)"
              value={reminderTime}
              onChangeText={setReminderTime}
              placeholder="09:00"
            />
          </Card.Content>
        </Card>

        {message ? (
          <Text variant="bodyMedium" style={styles.message}>
            {message}
          </Text>
        ) : null}

        <Button mode="contained" onPress={handleSave} loading={saving} disabled={saving}>
          Save Settings
        </Button>

        <Divider style={{ marginVertical: 16 }} />

        <Button mode="outlined" textColor={APP_COLORS.danger} onPress={handleSignOut}>
          Sign Out
        </Button>

        <Text variant="bodySmall" style={styles.version}>
          App version {appVersion}
        </Text>
      </ScrollView>

      <Portal>
        <Dialog visible={currencyModal} onDismiss={() => setCurrencyModal(false)}>
          <Dialog.Title>Select Currency</Dialog.Title>
          <Dialog.ScrollArea style={{ maxHeight: 340 }}>
            <ScrollView>
              <RadioButton.Group
                value={currency}
                onValueChange={(val) => {
                  setCurrency(val);
                  setCurrencyModal(false);
                }}
              >
                {CURRENCIES.map((c) => (
                  <RadioButton.Item
                    key={c.code}
                    label={`${c.symbol} ${c.code} — ${c.name}`}
                    value={c.code}
                  />
                ))}
              </RadioButton.Group>
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setCurrencyModal(false)}>Close</Button>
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
    paddingBottom: 40,
  },
  card: {
    backgroundColor: APP_COLORS.surface,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  bold: {
    fontWeight: '700',
  },
  muted: {
    color: APP_COLORS.textMuted,
  },
  gap: {
    gap: 10,
  },
  message: {
    color: APP_COLORS.primary,
    textAlign: 'center',
    fontWeight: '600',
  },
  version: {
    textAlign: 'center',
    color: APP_COLORS.textMuted,
    marginTop: 8,
  },
});

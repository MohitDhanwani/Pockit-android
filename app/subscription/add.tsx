import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Chip,
  HelperText,
  SegmentedButtons,
  Switch,
  Text,
  TextInput,
} from 'react-native-paper';
import { CategoryPickerModal } from '../../src/components/CategoryPickerModal';
import { DateField } from '../../src/components/DateField';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS } from '../../src/constants/theme';
import { todayISO } from '../../src/lib/dates';
import { parseToMinor } from '../../src/lib/money';
import { addSubscription } from '../../src/services/subscriptions';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { SubscriptionCycle } from '../../src/types';

const QUICK_PICKS = ['Netflix', 'Spotify', 'Prime', 'YouTube Premium', 'iCloud'];

export default function AddSubscriptionScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const currency = profile?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(currency);

  const [name, setName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [cycle, setCycle] = useState<SubscriptionCycle>('monthly');
  const [nextRenewalDate, setNextRenewalDate] = useState(todayISO());
  const [autoRenew, setAutoRenew] = useState(true);
  const [category, setCategory] = useState<CategoryKey>('subscriptions');
  const [notes, setNotes] = useState('');
  const [catOpen, setCatOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catInfo = getCategoryInfo(category);

  const handleSave = async () => {
    if (!user) return;
    const amountMinor = parseToMinor(amountText, currency);
    if (!name.trim() || amountMinor <= 0) {
      setError('Please enter a subscription name and valid amount.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await addSubscription(user.uid, {
        name: name.trim(),
        amountMinor,
        cycle,
        nextRenewalDate,
        autoRenew,
        category,
        status: 'active',
        notes: notes.trim() || undefined,
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save subscription.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Add Subscription" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.chipsRow}>
          {QUICK_PICKS.map((pick) => (
            <Chip key={pick} onPress={() => setName(pick)} selected={name === pick}>
              {pick}
            </Chip>
          ))}
        </View>

        <TextInput mode="outlined" label="Name *" value={name} onChangeText={setName} />
        <TextInput
          mode="outlined"
          label={`Amount (${currencyInfo.symbol}) *`}
          keyboardType="decimal-pad"
          value={amountText}
          onChangeText={setAmountText}
        />

        <Text variant="labelMedium" style={styles.label}>
          Billing cycle
        </Text>
        <SegmentedButtons
          value={cycle}
          onValueChange={(v) => setCycle(v as SubscriptionCycle)}
          buttons={[
            { value: 'weekly', label: 'Weekly' },
            { value: 'monthly', label: 'Monthly' },
            { value: 'quarterly', label: '3 Mo' },
            { value: 'yearly', label: 'Yearly' },
          ]}
        />

        <DateField
          label={autoRenew ? 'Next renewal date' : 'Expiry date'}
          value={nextRenewalDate}
          onChange={setNextRenewalDate}
        />

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyLarge">Auto-renew</Text>
            <Text variant="bodySmall" style={{ color: APP_COLORS.textMuted }}>
              {autoRenew ? 'Renews automatically each cycle' : 'Fixed-term plan (expires on date)'}
            </Text>
          </View>
          <Switch value={autoRenew} onValueChange={setAutoRenew} />
        </View>

        <Button
          mode="outlined"
          icon={catInfo.icon}
          onPress={() => setCatOpen(true)}
          contentStyle={{ justifyContent: 'flex-start' }}
        >
          Category: {catInfo.label}
        </Button>

        <TextInput
          mode="outlined"
          label="Notes (optional)"
          value={notes}
          onChangeText={setNotes}
          multiline
          numberOfLines={2}
        />

        {error ? (
          <HelperText type="error" visible>
            {error}
          </HelperText>
        ) : null}

        <Button mode="contained" onPress={handleSave} loading={saving} disabled={saving}>
          Save Subscription
        </Button>
      </ScrollView>

      <CategoryPickerModal
        visible={catOpen}
        onDismiss={() => setCatOpen(false)}
        selected={[category]}
        onSelect={(cats) => {
          if (cats[0]) setCategory(cats[0]);
        }}
      />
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
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  label: {
    color: APP_COLORS.textMuted,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
});

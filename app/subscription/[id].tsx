import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import {
  Appbar,
  Button,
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
import { minorToDecimalString, parseToMinor } from '../../src/lib/money';
import { deleteSubscription, updateSubscription } from '../../src/services/subscriptions';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { useSubscriptionStore } from '../../src/stores/subscriptionStore';
import { SubscriptionCycle } from '../../src/types';

export default function EditSubscriptionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const sub = useSubscriptionStore((s) => s.subscriptions.find((sItem) => sItem.id === id));
  const currency = profile?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(currency);

  const [name, setName] = useState(sub?.name ?? '');
  const [amountText, setAmountText] = useState(
    sub ? minorToDecimalString(sub.amountMinor, currency) : ''
  );
  const [cycle, setCycle] = useState<SubscriptionCycle>(sub?.cycle ?? 'monthly');
  const [nextRenewalDate, setNextRenewalDate] = useState(sub?.nextRenewalDate ?? '');
  const [autoRenew, setAutoRenew] = useState(sub?.autoRenew ?? true);
  const [category, setCategory] = useState<CategoryKey>(sub?.category ?? 'subscriptions');
  const [notes, setNotes] = useState(sub?.notes ?? '');
  const [catOpen, setCatOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!sub || !user) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Subscription" />
        <View style={{ padding: 24 }}>
          <Text>Subscription not found.</Text>
        </View>
      </View>
    );
  }

  const catInfo = getCategoryInfo(category);

  const handleSave = async () => {
    const amountMinor = parseToMinor(amountText, currency);
    if (!name.trim() || amountMinor <= 0) {
      setError('Please enter a valid name and amount.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await updateSubscription(user.uid, sub.id, {
        name: name.trim(),
        amountMinor,
        cycle,
        nextRenewalDate,
        autoRenew,
        category,
        notes: notes.trim() || '',
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update subscription.');
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (status: 'active' | 'paused' | 'cancelled') => {
    await updateSubscription(user.uid, sub.id, { status });
  };

  const handleDelete = () => {
    Alert.alert('Delete subscription', 'Delete this subscription permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteSubscription(user.uid, sub.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Edit Subscription"
        right={<Appbar.Action icon="delete-outline" onPress={handleDelete} />}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextInput mode="outlined" label="Name *" value={name} onChangeText={setName} />
        <TextInput
          mode="outlined"
          label={`Amount (${currencyInfo.symbol}) *`}
          keyboardType="decimal-pad"
          value={amountText}
          onChangeText={setAmountText}
        />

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
          Save Changes
        </Button>

        <View style={styles.statusActions}>
          {sub.status === 'active' ? (
            <>
              <Button mode="outlined" style={{ flex: 1 }} onPress={() => setStatus('paused')}>
                Pause
              </Button>
              <Button
                mode="outlined"
                textColor={APP_COLORS.danger}
                style={{ flex: 1 }}
                onPress={() => setStatus('cancelled')}
              >
                Cancel
              </Button>
            </>
          ) : (
            <Button mode="outlined" style={{ flex: 1 }} onPress={() => setStatus('active')}>
              Resume
            </Button>
          )}
        </View>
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  statusActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
});

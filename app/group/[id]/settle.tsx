import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, RadioButton, Surface, Text, TextInput } from 'react-native-paper';
import { DateField } from '../../../src/components/DateField';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { getCurrencyInfo } from '../../../src/constants/currencies';
import { APP_COLORS } from '../../../src/constants/theme';
import { todayISO } from '../../../src/lib/dates';
import { minorToDecimalString, parseToMinor } from '../../../src/lib/money';
import { addSettlement } from '../../../src/services/groups';
import { useAuthStore } from '../../../src/stores/authStore';
import { useGroupStore } from '../../../src/stores/groupStore';

export default function SettleUpScreen() {
  const { id, from, to, amountMinor: paramAmount } = useLocalSearchParams<{
    id: string;
    from?: string;
    to?: string;
    amountMinor?: string;
  }>();

  const user = useAuthStore((s) => s.user);
  const group = useGroupStore((s) => s.groups.find((g) => g.id === id));
  const memberIds = useMemo(() => (group ? Object.keys(group.members) : []), [group]);
  const currency = group?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(currency);

  const [fromId, setFromId] = useState(from ?? memberIds[0] ?? '');
  const [toId, setToId] = useState(to ?? memberIds[1] ?? memberIds[0] ?? '');
  const [amountText, setAmountText] = useState(
    paramAmount ? minorToDecimalString(Number(paramAmount), currency) : ''
  );
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!group || !user) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Settle Up" />
      </View>
    );
  }

  const handleSave = async () => {
    const amountMinor = parseToMinor(amountText, currency);
    if (fromId === toId) {
      setError('Payer and recipient must be different members.');
      return;
    }
    if (amountMinor <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await addSettlement(group.id, {
        fromMemberId: fromId,
        toMemberId: toId,
        amountMinor,
        date,
        note: note.trim() || undefined,
        createdBy: user.uid,
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record settlement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Settle Up" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Surface style={styles.card} elevation={0}>
          <Text variant="labelLarge" style={styles.bold}>
            Who paid?
          </Text>
          <RadioButton.Group value={fromId} onValueChange={setFromId}>
            {memberIds.map((mid) => (
              <RadioButton.Item key={mid} label={group.members[mid].name} value={mid} />
            ))}
          </RadioButton.Group>
        </Surface>

        <Surface style={styles.card} elevation={0}>
          <Text variant="labelLarge" style={styles.bold}>
            Paid to whom?
          </Text>
          <RadioButton.Group value={toId} onValueChange={setToId}>
            {memberIds.map((mid) => (
              <RadioButton.Item key={mid} label={group.members[mid].name} value={mid} />
            ))}
          </RadioButton.Group>
        </Surface>

        <TextInput
          mode="outlined"
          label={`Amount (${currencyInfo.symbol}) *`}
          keyboardType="decimal-pad"
          value={amountText}
          onChangeText={setAmountText}
        />

        <DateField label="Date" value={date} onChange={setDate} />

        <TextInput
          mode="outlined"
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Paid via UPI"
        />

        {error ? (
          <HelperText type="error" visible>
            {error}
          </HelperText>
        ) : null}

        <Button mode="contained" onPress={handleSave} loading={saving} disabled={saving}>
          Record Settlement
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
    paddingBottom: 40,
  },
  card: {
    backgroundColor: APP_COLORS.surface,
    padding: 12,
    borderRadius: 10,
  },
  bold: {
    fontWeight: '700',
    marginBottom: 4,
  },
});

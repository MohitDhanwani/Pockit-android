import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, TextInput } from 'react-native-paper';
import { CategoryPickerModal } from '../../src/components/CategoryPickerModal';
import { DateField } from '../../src/components/DateField';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS } from '../../src/constants/theme';
import { todayISO } from '../../src/lib/dates';
import { parseToMinor } from '../../src/lib/money';
import { addPersonalExpense } from '../../src/services/expenses';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfileStore } from '../../src/stores/profileStore';

export default function AddExpenseScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const currency = profile?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(currency);

  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [category, setCategory] = useState<CategoryKey>('food_dining');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [catOpen, setCatOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catInfo = getCategoryInfo(category);

  const handleSave = async () => {
    if (!user) return;
    const amountMinor = parseToMinor(amountText, currency);
    if (!title.trim()) {
      setError('Please enter a title.');
      return;
    }
    if (amountMinor <= 0) {
      setError('Amount must be greater than 0.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await addPersonalExpense(user.uid, {
        title: title.trim(),
        amountMinor,
        category,
        date,
        note: note.trim() || undefined,
        source: 'manual',
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Add Expense" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextInput
          mode="outlined"
          label={`Amount (${currencyInfo.symbol}) *`}
          keyboardType="decimal-pad"
          value={amountText}
          onChangeText={setAmountText}
        />
        <TextInput
          mode="outlined"
          label="Title *"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Lunch, Uber, Groceries"
        />
        <Button
          mode="outlined"
          icon={catInfo.icon}
          onPress={() => setCatOpen(true)}
          contentStyle={{ justifyContent: 'flex-start' }}
        >
          Category: {catInfo.label}
        </Button>

        <DateField label="Date" value={date} onChange={setDate} />

        <TextInput
          mode="outlined"
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          multiline
          numberOfLines={3}
        />

        {error ? (
          <HelperText type="error" visible>
            {error}
          </HelperText>
        ) : null}

        <Button mode="contained" onPress={handleSave} loading={saving} disabled={saving}>
          Save Expense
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
  },
});

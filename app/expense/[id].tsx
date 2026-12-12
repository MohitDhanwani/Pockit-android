import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Button, Card, HelperText, Text, TextInput } from 'react-native-paper';
import { CategoryPickerModal } from '../../src/components/CategoryPickerModal';
import { DateField } from '../../src/components/DateField';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS } from '../../src/constants/theme';
import { formatMinor, minorToDecimalString, parseToMinor } from '../../src/lib/money';
import { deletePersonalExpense, updatePersonalExpense } from '../../src/services/expenses';
import { useAuthStore } from '../../src/stores/authStore';
import { useExpenseStore } from '../../src/stores/expenseStore';
import { useProfileStore } from '../../src/stores/profileStore';

export default function EditExpenseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const expense = useExpenseStore((s) => s.expenses.find((e) => e.id === id));
  const currency = profile?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(currency);

  const [title, setTitle] = useState(expense?.title ?? '');
  const [amountText, setAmountText] = useState(
    expense ? minorToDecimalString(expense.amountMinor, currency) : ''
  );
  const [category, setCategory] = useState<CategoryKey>(expense?.category ?? 'other');
  const [date, setDate] = useState(expense?.date ?? '');
  const [note, setNote] = useState(expense?.note ?? '');
  const [catOpen, setCatOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!expense) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Expense" />
        <View style={{ padding: 24 }}>
          <Text>Expense not found.</Text>
        </View>
      </View>
    );
  }

  const catInfo = getCategoryInfo(category);

  const handleSave = async () => {
    if (!user) return;
    const amountMinor = parseToMinor(amountText, currency);
    if (!title.trim() || amountMinor <= 0) {
      setError('Please enter a valid title and amount.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const categoryChanged = category !== expense.category;
      await updatePersonalExpense(user.uid, expense.id, {
        title: title.trim(),
        amountMinor,
        category,
        date,
        note: note.trim() || '',
        // Section 8: If user manually changes category of a scanned expense, drop breakdown
        ...(categoryChanged && expense.breakdown ? { breakdown: [] } : {}),
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!user) return;
    Alert.alert('Delete expense', 'Are you sure you want to delete this expense?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deletePersonalExpense(user.uid, expense.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Edit Expense"
        right={<Appbar.Action icon="delete-outline" onPress={handleDelete} />}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextInput
          mode="outlined"
          label={`Amount (${currencyInfo.symbol}) *`}
          keyboardType="decimal-pad"
          value={amountText}
          onChangeText={setAmountText}
        />
        <TextInput mode="outlined" label="Title *" value={title} onChangeText={setTitle} />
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

        {expense.items && expense.items.length > 0 && (
          <Card style={{ backgroundColor: APP_COLORS.surface }}>
            <Card.Title title="Scanned Items" />
            <Card.Content style={{ gap: 6 }}>
              {expense.items.map((it, idx) => (
                <View key={idx} style={styles.itemRow}>
                  <Text variant="bodySmall" style={{ flex: 1 }}>
                    {it.qty}x {it.name} ({getCategoryInfo(it.category).label})
                  </Text>
                  <Text variant="bodySmall" style={{ fontWeight: '600' }}>
                    {formatMinor(it.priceMinor, currency)}
                  </Text>
                </View>
              ))}
            </Card.Content>
          </Card>
        )}

        {error ? (
          <HelperText type="error" visible>
            {error}
          </HelperText>
        ) : null}

        <Button mode="contained" onPress={handleSave} loading={saving} disabled={saving}>
          Save Changes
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
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
});

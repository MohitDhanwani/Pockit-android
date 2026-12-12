import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CategoryPickerModal } from '../../src/components/CategoryPickerModal';
import { DateField } from '../../src/components/DateField';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { PremiumButton } from '../../src/components/ui/PremiumButton';
import { PremiumInput } from '../../src/components/ui/PremiumInput';
import { CategoryIcon, CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS } from '../../src/constants/theme';
import { todayISO, monthCountNote } from '../../src/lib/dates';
import { parseToMinor } from '../../src/lib/money';
import { addPersonalExpense } from '../../src/services/expenses';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { userMessage } from '../../src/lib/userError';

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
      setError(userMessage(err, 'Failed to save expense.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Add Expense" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PremiumInput
          label={`Amount (${currencyInfo.symbol}) *`}
          keyboardType="decimal-pad"
          value={amountText}
          onChangeText={setAmountText}
          placeholder="0.00"
        />
        <PremiumInput
          label="Title *"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Lunch, Uber, Groceries"
        />

        <View style={{ gap: 6 }}>
          <Text style={styles.label}>Category</Text>
          <Pressable style={styles.catSelector} onPress={() => setCatOpen(true)}>
            <View style={[styles.catBadge, { backgroundColor: `${catInfo.color}1E` }]}>
              <CategoryIcon category={category} size={18} color={catInfo.color} />
            </View>
            <Text style={styles.catText}>{catInfo.label}</Text>
            <ChevronRight size={18} color={APP_COLORS.textMuted} />
          </Pressable>
        </View>

        <DateField label="Date" value={date} onChange={setDate} hint={monthCountNote(date)} />

        <PremiumInput
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="Add any details..."
        />

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <PremiumButton
          title="Save Expense"
          variant="primary"
          onPress={handleSave}
          loading={saving}
        />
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
    gap: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
    color: APP_COLORS.textSecondary,
  },
  catSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 14,
  },
  catBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: APP_COLORS.text,
  },
  errorText: {
    color: APP_COLORS.danger,
    fontSize: 13,
  },
});

import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CategoryPickerModal } from '../../src/components/CategoryPickerModal';
import { DateField } from '../../src/components/DateField';
import { monthCountNote } from '../../src/lib/dates';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { SectionLabel } from '../../src/components/ui/Pill';
import { PremiumButton } from '../../src/components/ui/PremiumButton';
import { PremiumInput } from '../../src/components/ui/PremiumInput';
import { SpotlightCard } from '../../src/components/ui/SpotlightCard';
import { CategoryIcon, CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS } from '../../src/constants/theme';
import { formatMinor, minorToDecimalString, parseToMinor } from '../../src/lib/money';
import { deletePersonalExpense, updatePersonalExpense } from '../../src/services/expenses';
import { useAuthStore } from '../../src/stores/authStore';
import { useExpenseStore } from '../../src/stores/expenseStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { userMessage } from '../../src/lib/userError';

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
          <Text style={{ color: APP_COLORS.textMuted }}>Expense not found.</Text>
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
      // A scanned bill's per-category breakdown is only valid for the original
      // category and total; drop it if either is edited.
      const categoryChanged =
        category !== expense.category || amountMinor !== expense.amountMinor;
      await updatePersonalExpense(user.uid, expense.id, {
        title: title.trim(),
        amountMinor,
        category,
        date,
        note: note.trim() || '',
        ...(categoryChanged && expense.breakdown ? { breakdown: [] } : {}),
      });
      router.back();
    } catch (err) {
      setError(userMessage(err, 'Failed to update expense.'));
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
        right={
          <Pressable onPress={handleDelete} hitSlop={8} style={styles.iconBtn}>
            <Trash2 size={18} color={APP_COLORS.danger} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PremiumInput
          label={`Amount (${currencyInfo.symbol}) *`}
          keyboardType="decimal-pad"
          value={amountText}
          onChangeText={setAmountText}
        />
        <PremiumInput label="Title *" value={title} onChangeText={setTitle} />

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
        />

        {expense.items && expense.items.length > 0 && (
          <SpotlightCard innerStyle={{ gap: 8 }}>
            <SectionLabel>Scanned items</SectionLabel>
            {expense.items.map((it, idx) => (
              <View key={idx} style={styles.itemRow}>
                <Text style={styles.itemName}>
                  {it.qty}x {it.name} · {getCategoryInfo(it.category).label}
                </Text>
                <Text style={styles.itemAmt}>{formatMinor(it.priceMinor, currency)}</Text>
              </View>
            ))}
          </SpotlightCard>
        )}

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <PremiumButton
          title="Save Changes"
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
    paddingBottom: 40,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: APP_COLORS.dangerContainer,
    alignItems: 'center',
    justifyContent: 'center',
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
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemName: {
    flex: 1,
    fontSize: 13,
    color: APP_COLORS.textSecondary,
  },
  itemAmt: {
    fontSize: 13,
    fontWeight: '600',
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    color: APP_COLORS.danger,
    fontSize: 13,
  },
});

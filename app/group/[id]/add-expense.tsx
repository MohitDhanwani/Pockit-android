import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Checkbox,
  HelperText,
  RadioButton,
  SegmentedButtons,
  Surface,
  Text,
  TextInput,
} from 'react-native-paper';
import { CategoryPickerModal } from '../../../src/components/CategoryPickerModal';
import { DateField } from '../../../src/components/DateField';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { CategoryKey, getCategoryInfo } from '../../../src/constants/categories';
import { getCurrencyInfo } from '../../../src/constants/currencies';
import { APP_COLORS } from '../../../src/constants/theme';
import { getUserMemberId } from '../../../src/lib/balances';
import { todayISO } from '../../../src/lib/dates';
import { formatMinor, minorToDecimalString, parseToMinor } from '../../../src/lib/money';
import {
  computeEqualSplits,
  validateAndComputeExactSplits,
  validateAndComputePercentSplits,
} from '../../../src/lib/splits';
import { addSplitExpense, updateSplitExpense } from '../../../src/services/groups';
import { useAuthStore } from '../../../src/stores/authStore';
import { useGroupStore } from '../../../src/stores/groupStore';
import { useScanStore } from '../../../src/stores/scanStore';
import { SplitType } from '../../../src/types';

export default function AddSplitExpenseScreen() {
  const { id, expenseId, fromScan, category: paramCat } = useLocalSearchParams<{
    id: string;
    expenseId?: string;
    fromScan?: string;
    category?: string;
  }>();

  const user = useAuthStore((s) => s.user);
  const group = useGroupStore((s) => s.groups.find((g) => g.id === id));
  const existingExpense = useGroupStore((s) =>
    id && expenseId
      ? (s.splitExpensesByGroup[id] ?? []).find((e) => e.id === expenseId)
      : undefined
  );
  const scanDraft = useScanStore((s) => s.draft);

  const memberIds = useMemo(() => (group ? Object.keys(group.members) : []), [group]);
  const currency = group?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(currency);

  const myMemberId = group && user ? getUserMemberId(group, user.uid) ?? memberIds[0] ?? '' : '';
  const initialNote = (() => {
    if (existingExpense) return existingExpense.note ?? '';
    if (fromScan === '1' && scanDraft && scanDraft.items.length > 0) {
      const lines = scanDraft.items.map(
        (it) => `${it.qty}x ${it.name}: ${formatMinor(it.priceMinor, currency)}`
      );
      return `Items:\n${lines.join('\n')}`;
    }
    return '';
  })();

  const [description, setDescription] = useState(
    existingExpense?.description ?? (fromScan === '1' ? scanDraft?.merchant ?? '' : '')
  );
  const [amountText, setAmountText] = useState(
    existingExpense
      ? minorToDecimalString(existingExpense.totalMinor, currency)
      : fromScan === '1' && scanDraft
      ? minorToDecimalString(scanDraft.totalMinor, currency)
      : ''
  );
  const [category, setCategory] = useState<CategoryKey>(
    existingExpense?.category ?? ((paramCat as CategoryKey) || 'food_dining')
  );
  const [date, setDate] = useState(
    existingExpense?.date ?? (fromScan === '1' && scanDraft ? scanDraft.date : todayISO())
  );
  const [note, setNote] = useState(initialNote);
  const [paidBy, setPaidBy] = useState(existingExpense?.paidBy ?? myMemberId);
  const [selectedMembers, setSelectedMembers] = useState<string[]>(
    existingExpense ? existingExpense.splits.map((s) => s.memberId) : memberIds
  );
  const [splitType, setSplitType] = useState<SplitType>(existingExpense?.splitType ?? 'equal');
  const [exactTexts, setExactTexts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    if (existingExpense) {
      for (const s of existingExpense.splits) {
        map[s.memberId] = minorToDecimalString(s.shareMinor, currency);
      }
    }
    return map;
  });
  const [percentTexts, setPercentTexts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    if (existingExpense) {
      for (const s of existingExpense.splits) {
        if (s.percent !== undefined) map[s.memberId] = String(s.percent);
      }
    }
    return map;
  });
  const [catOpen, setCatOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!group || !user) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Split Expense" />
        <View style={{ padding: 24 }}>
          <Text>Group not found.</Text>
        </View>
      </View>
    );
  }

  const totalMinor = parseToMinor(amountText, currency);
  const catInfo = getCategoryInfo(category);

  const toggleParticipant = (memberId: string) => {
    setSelectedMembers((prev) =>
      prev.includes(memberId) ? prev.filter((m) => m !== memberId) : [...prev, memberId]
    );
  };

  const exactSumMinor = selectedMembers.reduce(
    (s, mid) => s + parseToMinor(exactTexts[mid] ?? '0', currency),
    0
  );
  const exactRemainingMinor = totalMinor - exactSumMinor;

  const percentSum = selectedMembers.reduce(
    (s, mid) => s + (Number(percentTexts[mid] ?? '0') || 0),
    0
  );

  const handleSave = async () => {
    if (!description.trim()) {
      setError('Please enter a description.');
      return;
    }
    if (totalMinor <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }
    if (selectedMembers.length === 0) {
      setError('Select at least one person to split between.');
      return;
    }

    setError(null);
    let splits;
    try {
      if (splitType === 'equal') {
        splits = computeEqualSplits(totalMinor, selectedMembers);
      } else if (splitType === 'exact') {
        splits = validateAndComputeExactSplits(
          totalMinor,
          selectedMembers.map((mid) => ({
            memberId: mid,
            shareMinor: parseToMinor(exactTexts[mid] ?? '0', currency),
          }))
        );
      } else {
        splits = validateAndComputePercentSplits(
          totalMinor,
          selectedMembers.map((mid) => ({
            memberId: mid,
            percent: Number(percentTexts[mid] ?? '0') || 0,
          }))
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid split values.');
      return;
    }

    setSaving(true);
    try {
      if (existingExpense) {
        await updateSplitExpense(group.id, existingExpense.id, {
          description: description.trim(),
          totalMinor,
          category,
          date,
          note: note.trim() || '',
          paidBy,
          splitType,
          splits,
        });
      } else {
        await addSplitExpense(group.id, {
          description: description.trim(),
          totalMinor,
          category,
          date,
          note: note.trim() || undefined,
          paidBy,
          splitType,
          splits,
          createdBy: user.uid,
        });
      }
      if (fromScan === '1') {
        useScanStore.getState().setDraft(null);
      }
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save split expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={existingExpense ? 'Edit Split Expense' : 'Add Split Expense'} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextInput
          mode="outlined"
          label={`Total Amount (${currencyInfo.symbol}) *`}
          keyboardType="decimal-pad"
          value={amountText}
          onChangeText={setAmountText}
        />
        <TextInput
          mode="outlined"
          label="Description *"
          value={description}
          onChangeText={setDescription}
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

        <Surface style={styles.card} elevation={0}>
          <Text variant="labelLarge" style={styles.sectionTitle}>
            Paid by
          </Text>
          <RadioButton.Group value={paidBy} onValueChange={setPaidBy}>
            {memberIds.map((mid) => (
              <RadioButton.Item key={mid} label={group.members[mid].name} value={mid} />
            ))}
          </RadioButton.Group>
        </Surface>

        <Surface style={styles.card} elevation={0}>
          <Text variant="labelLarge" style={styles.sectionTitle}>
            Split type
          </Text>
          <SegmentedButtons
            value={splitType}
            onValueChange={(v) => setSplitType(v as SplitType)}
            buttons={[
              { value: 'equal', label: 'Equal' },
              { value: 'exact', label: 'Exact' },
              { value: 'percent', label: 'Percent' },
            ]}
          />

          <Text variant="labelLarge" style={[styles.sectionTitle, { marginTop: 12 }]}>
            Split between
          </Text>

          {splitType === 'exact' && (
            <Text
              variant="bodySmall"
              style={{
                color: exactRemainingMinor === 0 ? APP_COLORS.success : APP_COLORS.danger,
                fontWeight: '600',
              }}
            >
              Remaining: {formatMinor(exactRemainingMinor, currency)}
            </Text>
          )}
          {splitType === 'percent' && (
            <Text
              variant="bodySmall"
              style={{
                color: Math.abs(percentSum - 100) < 0.01 ? APP_COLORS.success : APP_COLORS.danger,
                fontWeight: '600',
              }}
            >
              Total: {percentSum.toFixed(1)}% / 100%
            </Text>
          )}

          {memberIds.map((mid) => {
            const checked = selectedMembers.includes(mid);
            return (
              <View key={mid} style={styles.splitRow}>
                <Checkbox.Item
                  label={group.members[mid].name}
                  status={checked ? 'checked' : 'unchecked'}
                  onPress={() => toggleParticipant(mid)}
                  style={{ flex: 1, paddingHorizontal: 0 }}
                />
                {checked && splitType === 'exact' && (
                  <TextInput
                    mode="outlined"
                    dense
                    keyboardType="decimal-pad"
                    placeholder="0"
                    value={exactTexts[mid] ?? ''}
                    onChangeText={(val) => setExactTexts((p) => ({ ...p, [mid]: val }))}
                    style={{ width: 96 }}
                  />
                )}
                {checked && splitType === 'percent' && (
                  <TextInput
                    mode="outlined"
                    dense
                    keyboardType="decimal-pad"
                    placeholder="%"
                    value={percentTexts[mid] ?? ''}
                    onChangeText={(val) => setPercentTexts((p) => ({ ...p, [mid]: val }))}
                    style={{ width: 80 }}
                  />
                )}
              </View>
            );
          })}
        </Surface>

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
          {existingExpense ? 'Save Changes' : 'Save Split Expense'}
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
  card: {
    backgroundColor: APP_COLORS.surface,
    padding: 12,
    borderRadius: 10,
    gap: 6,
  },
  sectionTitle: {
    fontWeight: '700',
    color: APP_COLORS.text,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});

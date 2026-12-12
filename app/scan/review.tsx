import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  Dialog,
  HelperText,
  IconButton,
  Portal,
  RadioButton,
  Surface,
  Text,
  TextInput,
} from 'react-native-paper';
import { CategoryPickerModal } from '../../src/components/CategoryPickerModal';
import { DateField } from '../../src/components/DateField';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS } from '../../src/constants/theme';
import {
  computeScanBreakdown,
  formatMinor,
  minorToDecimalString,
  parseToMinor,
} from '../../src/lib/money';
import { addPersonalExpense } from '../../src/services/expenses';
import { useAuthStore } from '../../src/stores/authStore';
import { useGroupStore } from '../../src/stores/groupStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { useScanStore } from '../../src/stores/scanStore';
import { ExpenseItem } from '../../src/types';

export default function ScanReviewScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const groups = useGroupStore((s) => s.groups);
  const draft = useScanStore((s) => s.draft);
  const userCurrency = profile?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(userCurrency);

  const [merchant, setMerchant] = useState(draft?.merchant ?? '');
  const [date, setDate] = useState(draft?.date ?? '');
  const [items, setItems] = useState<ExpenseItem[]>(draft?.items ?? []);
  const [taxText, setTaxText] = useState(
    draft ? minorToDecimalString(draft.taxMinor, userCurrency) : '0'
  );
  const [chargesText, setChargesText] = useState(
    draft ? minorToDecimalString(draft.otherChargesMinor, userCurrency) : '0'
  );
  const [discountText, setDiscountText] = useState(
    draft ? minorToDecimalString(draft.discountMinor, userCurrency) : '0'
  );
  const [totalText, setTotalText] = useState(
    draft ? minorToDecimalString(draft.totalMinor, userCurrency) : '0'
  );

  const [editingItemIdx, setEditingItemIdx] = useState<number | null>(null);
  const [splitPickerOpen, setSplitPickerOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState(groups[0]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!draft) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Review Bill" />
        <View style={{ padding: 24, gap: 12 }}>
          <Text>No scanned bill to review.</Text>
          <Button mode="contained" onPress={() => router.replace('/scan')}>
            Scan a bill
          </Button>
        </View>
      </View>
    );
  }

  const taxMinor = parseToMinor(taxText, userCurrency);
  const chargesMinor = parseToMinor(chargesText, userCurrency);
  const discountMinor = parseToMinor(discountText, userCurrency);
  const totalMinor = parseToMinor(totalText, userCurrency);
  const itemsSumMinor = items.reduce((s, it) => s + it.priceMinor, 0);
  const computedTotal = Math.max(0, itemsSumMinor + taxMinor + chargesMinor - discountMinor);
  const mismatch = Math.abs(computedTotal - totalMinor) > 1;
  const currencyMismatch = draft.currency && draft.currency !== userCurrency;

  const updateItem = (idx: number, patch: Partial<ExpenseItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      { name: 'New item', qty: 1, priceMinor: 0, category: 'other' },
    ]);
  };

  const handleSaveAsExpense = async () => {
    if (!user) return;
    if (totalMinor <= 0) {
      setError('Total must be greater than zero.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const breakdown = computeScanBreakdown(items, totalMinor, items[0]?.category ?? 'other');
      const topCategory: CategoryKey =
        breakdown.length > 0
          ? [...breakdown].sort((a, b) => b.amountMinor - a.amountMinor)[0].category
          : 'other';

      await addPersonalExpense(user.uid, {
        title: merchant.trim() || 'Scanned Bill',
        merchant: merchant.trim() || undefined,
        amountMinor: totalMinor,
        category: topCategory,
        date,
        source: 'scan',
        items,
        breakdown,
      });
      useScanStore.getState().setDraft(null);
      router.replace('/(tabs)/expenses');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save scanned expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleSplitProceed = () => {
    if (!selectedGroupId) return;
    const breakdown = computeScanBreakdown(items, totalMinor, items[0]?.category ?? 'other');
    const topCategory =
      breakdown.length > 0
        ? [...breakdown].sort((a, b) => b.amountMinor - a.amountMinor)[0].category
        : 'other';

    useScanStore.getState().setDraft({
      ...draft,
      merchant: merchant.trim() || 'Scanned Bill',
      date,
      items,
      taxMinor,
      otherChargesMinor: chargesMinor,
      discountMinor,
      totalMinor,
    });
    setSplitPickerOpen(false);
    router.replace({
      pathname: `/group/${selectedGroupId}/add-expense`,
      params: { fromScan: '1', category: topCategory },
    });
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Review Bill" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {currencyMismatch && (
          <Surface style={styles.warnBox} elevation={0}>
            <Text variant="bodySmall" style={{ color: APP_COLORS.warning }}>
              Bill currency detected as {draft.currency}, while your account currency is{' '}
              {userCurrency}. Please verify the amounts below.
            </Text>
          </Surface>
        )}

        {mismatch && (
          <Surface style={styles.warnBox} elevation={0}>
            <Text variant="bodySmall" style={{ color: APP_COLORS.warning }}>
              Items + charges minus discount ({formatMinor(computedTotal, userCurrency)}) does not
              match total ({formatMinor(totalMinor, userCurrency)}).
            </Text>
          </Surface>
        )}

        <TextInput mode="outlined" label="Merchant" value={merchant} onChangeText={setMerchant} />
        <DateField label="Date" value={date} onChange={setDate} />

        <Card style={styles.card}>
          <Card.Title
            title={`Items (${items.length})`}
            right={() => <Button onPress={addItem}>Add item</Button>}
          />
          <Card.Content style={{ gap: 10 }}>
            {items.map((item, idx) => {
              const catInfo = getCategoryInfo(item.category);
              return (
                <Surface key={idx} style={styles.itemBox} elevation={0}>
                  <View style={styles.itemHeader}>
                    <TextInput
                      mode="outlined"
                      dense
                      label="Item"
                      value={item.name}
                      onChangeText={(val) => updateItem(idx, { name: val })}
                      style={{ flex: 1 }}
                    />
                    <IconButton icon="delete-outline" onPress={() => removeItem(idx)} />
                  </View>
                  <View style={styles.itemRow}>
                    <TextInput
                      mode="outlined"
                      dense
                      label="Qty"
                      keyboardType="numeric"
                      value={String(item.qty)}
                      onChangeText={(val) => updateItem(idx, { qty: Math.max(1, Number(val) || 1) })}
                      style={{ width: 64 }}
                    />
                    <TextInput
                      mode="outlined"
                      dense
                      label={`Price (${currencyInfo.symbol})`}
                      keyboardType="decimal-pad"
                      value={minorToDecimalString(item.priceMinor, userCurrency)}
                      onChangeText={(val) =>
                        updateItem(idx, { priceMinor: parseToMinor(val, userCurrency) })
                      }
                      style={{ flex: 1 }}
                    />
                    <Button
                      mode="outlined"
                      compact
                      icon={catInfo.icon}
                      onPress={() => setEditingItemIdx(idx)}
                    >
                      {catInfo.label.split(' ')[0]}
                    </Button>
                  </View>
                </Surface>
              );
            })}
          </Card.Content>
        </Card>

        <View style={styles.chargesGrid}>
          <TextInput
            mode="outlined"
            label={`Tax (${currencyInfo.symbol})`}
            keyboardType="decimal-pad"
            value={taxText}
            onChangeText={setTaxText}
            style={{ flex: 1 }}
          />
          <TextInput
            mode="outlined"
            label={`Charges (${currencyInfo.symbol})`}
            keyboardType="decimal-pad"
            value={chargesText}
            onChangeText={setChargesText}
            style={{ flex: 1 }}
          />
        </View>
        <View style={styles.chargesGrid}>
          <TextInput
            mode="outlined"
            label={`Discount (${currencyInfo.symbol})`}
            keyboardType="decimal-pad"
            value={discountText}
            onChangeText={setDiscountText}
            style={{ flex: 1 }}
          />
          <TextInput
            mode="outlined"
            label={`Total (${currencyInfo.symbol})`}
            keyboardType="decimal-pad"
            value={totalText}
            onChangeText={setTotalText}
            style={{ flex: 1 }}
          />
        </View>

        {error ? (
          <HelperText type="error" visible>
            {error}
          </HelperText>
        ) : null}

        <Button
          mode="contained"
          icon="check"
          onPress={handleSaveAsExpense}
          loading={saving}
          disabled={saving}
        >
          Save as my expense
        </Button>

        <Button
          mode="outlined"
          icon="account-group"
          onPress={() => {
            if (groups.length === 0) {
              setError('Create a group or add a friend in Splits first.');
              return;
            }
            if (!selectedGroupId) setSelectedGroupId(groups[0].id);
            setSplitPickerOpen(true);
          }}
        >
          Split this bill
        </Button>
      </ScrollView>

      <CategoryPickerModal
        visible={editingItemIdx !== null}
        onDismiss={() => setEditingItemIdx(null)}
        selected={editingItemIdx !== null ? [items[editingItemIdx]?.category ?? 'other'] : []}
        onSelect={(cats) => {
          if (editingItemIdx !== null && cats[0]) {
            updateItem(editingItemIdx, { category: cats[0] });
          }
        }}
      />

      <Portal>
        <Dialog visible={splitPickerOpen} onDismiss={() => setSplitPickerOpen(false)}>
          <Dialog.Title>Split with group or friend</Dialog.Title>
          <Dialog.ScrollArea style={{ maxHeight: 300 }}>
            <ScrollView>
              <RadioButton.Group value={selectedGroupId} onValueChange={setSelectedGroupId}>
                {groups.map((g) => (
                  <RadioButton.Item
                    key={g.id}
                    label={`${g.name} (${g.type === 'direct' ? 'Friend' : 'Group'})`}
                    value={g.id}
                  />
                ))}
              </RadioButton.Group>
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setSplitPickerOpen(false)}>Cancel</Button>
            <Button onPress={handleSplitProceed}>Continue</Button>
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
  warnBox: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: APP_COLORS.warningContainer,
  },
  card: {
    backgroundColor: APP_COLORS.surface,
  },
  itemBox: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: APP_COLORS.surfaceVariant,
    gap: 8,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chargesGrid: {
    flexDirection: 'row',
    gap: 10,
  },
});

import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { Button, Chip, Icon, Surface, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddScanFab } from '../../src/components/AddScanFab';
import { CategoryPickerModal } from '../../src/components/CategoryPickerModal';
import { DateField } from '../../src/components/DateField';
import { EmptyState } from '../../src/components/EmptyState';
import { CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { APP_COLORS } from '../../src/constants/theme';
import { buildUnifiedExpenses, filterUnifiedExpenses } from '../../src/lib/dashboard';
import { PeriodKey, formatDisplayDate, getPeriodRange, todayISO } from '../../src/lib/dates';
import { formatMinor } from '../../src/lib/money';
import { useAuthStore } from '../../src/stores/authStore';
import { useExpenseStore } from '../../src/stores/expenseStore';
import { useGroupStore } from '../../src/stores/groupStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { UnifiedExpenseEntry } from '../../src/types';

const PERIOD_CHIPS: Array<{ key: PeriodKey; label: string }> = [
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'last_3_months', label: 'Last 3 months' },
  { key: 'this_year', label: 'This year' },
  { key: 'custom', label: 'Custom' },
];

export default function ExpensesTabScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const personalExpenses = useExpenseStore((s) => s.expenses);
  const groups = useGroupStore((s) => s.groups);
  const splitExpensesByGroup = useGroupStore((s) => s.splitExpensesByGroup);

  const [period, setPeriod] = useState<PeriodKey>('this_month');
  const [customStart, setCustomStart] = useState(todayISO());
  const [customEnd, setCustomEnd] = useState(todayISO());
  const [selectedCategories, setSelectedCategories] = useState<CategoryKey[]>(
    params.category ? [params.category as CategoryKey] : []
  );
  const [prevParamCategory, setPrevParamCategory] = useState<string | undefined>(params.category);
  const [catModalVisible, setCatModalVisible] = useState(false);

  if (params.category !== prevParamCategory) {
    setPrevParamCategory(params.category);
    if (params.category) {
      setSelectedCategories([params.category as CategoryKey]);
    }
  }

  const currency = profile?.currency ?? 'INR';

  const unified = useMemo(() => {
    if (!user) return [];
    return buildUnifiedExpenses(personalExpenses, groups, splitExpensesByGroup, user.uid, currency);
  }, [personalExpenses, groups, splitExpensesByGroup, user, currency]);

  const range = useMemo(
    () => getPeriodRange(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  const filtered = useMemo(
    () =>
      filterUnifiedExpenses(unified, {
        startDate: range.start,
        endDate: range.end,
        categories: selectedCategories,
      }),
    [unified, range, selectedCategories]
  );

  const sections = useMemo(() => {
    const map = new Map<string, UnifiedExpenseEntry[]>();
    for (const item of filtered) {
      const existing = map.get(item.date) ?? [];
      existing.push(item);
      map.set(item.date, existing);
    }
    return Array.from(map.entries()).map(([date, data]) => ({
      title: formatDisplayDate(date),
      date,
      data,
    }));
  }, [filtered]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Text variant="titleLarge" style={styles.title}>
          Expenses
        </Text>
        <Button
          mode="outlined"
          compact
          icon="filter-variant"
          onPress={() => setCatModalVisible(true)}
        >
          {selectedCategories.length > 0
            ? `Categories (${selectedCategories.length})`
            : 'All categories'}
        </Button>
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {PERIOD_CHIPS.map((c) => (
            <Chip
              key={c.key}
              selected={period === c.key}
              onPress={() => setPeriod(c.key)}
              showSelectedOverlay
            >
              {c.label}
            </Chip>
          ))}
        </ScrollView>

        {period === 'custom' && (
          <View style={styles.customDates}>
            <View style={{ flex: 1 }}>
              <DateField label="From" value={customStart} onChange={setCustomStart} />
            </View>
            <View style={{ flex: 1 }}>
              <DateField label="To" value={customEnd} onChange={setCustomEnd} />
            </View>
          </View>
        )}
      </View>

      {sections.length === 0 ? (
        <EmptyState
          icon="cash-remove"
          title="No matching expenses"
          subtitle="Try changing your date range or category filters, or add a new expense."
        >
          <Button mode="contained" icon="plus" onPress={() => router.push('/expense/add')}>
            Add expense
          </Button>
        </EmptyState>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => `${item.kind}_${item.id}`}
          contentContainerStyle={styles.listContent}
          renderSectionHeader={({ section }) => (
            <Text variant="labelMedium" style={styles.sectionHeader}>
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => {
            const cat = getCategoryInfo(item.category);
            return (
              <Surface style={styles.rowCard} elevation={1}>
                <Pressable
                  style={styles.rowInner}
                  onPress={() => {
                    if (item.kind === 'personal') {
                      router.push(`/expense/${item.id}`);
                    } else if (item.groupId) {
                      router.push(`/group/${item.groupId}`);
                    }
                  }}
                >
                  <View style={[styles.catBadge, { backgroundColor: `${cat.color}20` }]}>
                    <Icon source={cat.icon} size={20} color={cat.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyLarge" style={styles.itemTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text variant="bodySmall" style={styles.muted}>
                      {item.kind === 'split'
                        ? `Split · ${item.groupName ?? 'Group'}`
                        : cat.label}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text variant="bodyLarge" style={styles.itemAmount}>
                      {formatMinor(item.amountMinor, item.currency)}
                    </Text>
                    {item.kind === 'split' && item.fullAmountMinor ? (
                      <Text variant="labelSmall" style={styles.muted}>
                        Your share of {formatMinor(item.fullAmountMinor, item.currency)}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              </Surface>
            );
          }}
        />
      )}

      <CategoryPickerModal
        visible={catModalVisible}
        onDismiss={() => setCatModalVisible(false)}
        selected={selectedCategories}
        onSelect={setSelectedCategories}
        multi
        title="Filter by category"
      />

      <AddScanFab />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: {
    fontWeight: '700',
    color: APP_COLORS.text,
  },
  chipsRow: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  customDates: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 96,
  },
  sectionHeader: {
    color: APP_COLORS.textMuted,
    marginTop: 12,
    marginBottom: 6,
  },
  rowCard: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: 12,
    marginBottom: 8,
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  catBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: {
    fontWeight: '600',
    color: APP_COLORS.text,
  },
  itemAmount: {
    fontWeight: '700',
    color: APP_COLORS.text,
  },
  muted: {
    color: APP_COLORS.textMuted,
  },
});

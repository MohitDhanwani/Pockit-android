import { router, useLocalSearchParams } from 'expo-router';
import { ListFilter, PenLine, Search, SearchX, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddScanFab } from '../../src/components/AddScanFab';
import { CategoryPickerModal } from '../../src/components/CategoryPickerModal';
import { DateField } from '../../src/components/DateField';
import { EmptyState } from '../../src/components/EmptyState';
import { IconButton, IconTile, Pill, PremiumButton, TabHeader } from '../../src/components/ui';
import { CATEGORY_KEYS, CategoryIcon, CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { APP_COLORS } from '../../src/constants/theme';
import { buildUnifiedExpenses, filterUnifiedExpenses, sumUnifiedExpenses } from '../../src/lib/dashboard';
import { PeriodKey, formatDisplayDate, getPeriodRange, todayISO } from '../../src/lib/dates';
import { formatMinor } from '../../src/lib/money';
import { useAuthStore } from '../../src/stores/authStore';
import { useExpenseStore } from '../../src/stores/expenseStore';
import { useGroupStore } from '../../src/stores/groupStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { UnifiedExpenseEntry } from '../../src/types';

const PERIOD_CHIPS: { key: PeriodKey; label: string }[] = [
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'last_3_months', label: '3 months' },
  { key: 'this_year', label: 'This year' },
  { key: 'custom', label: 'Custom' },
];

const PERIOD_KEYS = PERIOD_CHIPS.map((c) => c.key);

function isCategoryKey(v: string | undefined): v is CategoryKey {
  return !!v && (CATEGORY_KEYS as readonly string[]).includes(v);
}

export default function ExpensesTabScreen() {
  const params = useLocalSearchParams<{ category?: string; period?: string; nonce?: string }>();
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const personalExpenses = useExpenseStore((s) => s.expenses);
  const groups = useGroupStore((s) => s.groups);
  const splitExpensesByGroup = useGroupStore((s) => s.splitExpensesByGroup);

  const [period, setPeriod] = useState<PeriodKey>(
    PERIOD_KEYS.includes(params.period as PeriodKey) ? (params.period as PeriodKey) : 'this_month'
  );
  const [customStart, setCustomStart] = useState(todayISO());
  const [customEnd, setCustomEnd] = useState(todayISO());
  const [selectedCategories, setSelectedCategories] = useState<CategoryKey[]>(
    isCategoryKey(params.category) ? [params.category] : []
  );
  const [query, setQuery] = useState('');
  const [catModalVisible, setCatModalVisible] = useState(false);

  // Re-apply deep-link filters every time Home sends us here (nonce changes per tap),
  // so tapping the same category twice still works after the user cleared it.
  const linkKey = `${params.category ?? ''}|${params.period ?? ''}|${params.nonce ?? ''}`;
  const [prevLinkKey, setPrevLinkKey] = useState(linkKey);
  if (linkKey !== prevLinkKey) {
    setPrevLinkKey(linkKey);
    if (isCategoryKey(params.category)) setSelectedCategories([params.category]);
    if (PERIOD_KEYS.includes(params.period as PeriodKey)) setPeriod(params.period as PeriodKey);
  }

  const currency = profile?.currency ?? 'INR';

  const unified = useMemo(() => {
    if (!user) return [];
    return buildUnifiedExpenses(personalExpenses, groups, splitExpensesByGroup, user.uid, currency);
  }, [personalExpenses, groups, splitExpensesByGroup, user, currency]);

  // Custom range: tolerate the user picking "To" before "From".
  const [rangeStart, rangeEnd] =
    customStart <= customEnd ? [customStart, customEnd] : [customEnd, customStart];

  const range = useMemo(
    () => getPeriodRange(period, rangeStart, rangeEnd),
    [period, rangeStart, rangeEnd]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = filterUnifiedExpenses(unified, {
      startDate: range.start,
      endDate: range.end,
      categories: selectedCategories,
    });
    if (!q) return base;
    return base.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        (e.note ?? '').toLowerCase().includes(q) ||
        (e.groupName ?? '').toLowerCase().includes(q)
    );
  }, [unified, range, selectedCategories, query]);

  // Totals only sum the home currency; foreign-currency group shares are listed but not added.
  const totalMinor = useMemo(
    () => sumUnifiedExpenses(filtered.filter((e) => e.currency === currency)),
    [filtered, currency]
  );
  const hasForeign = filtered.some((e) => e.currency !== currency);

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
      dayTotal: sumUnifiedExpenses(data.filter((e) => e.currency === currency)),
      data,
    }));
  }, [filtered, currency]);

  const filterCount = selectedCategories.length;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader
        overline="Ledger"
        title="Expenses"
        right={
          <IconButton
            accessibilityLabel="Filter by category"
            onPress={() => setCatModalVisible(true)}
            variant={filterCount > 0 ? 'light' : 'outline'}
          >
            <ListFilter size={17} color={filterCount > 0 ? '#09090B' : APP_COLORS.text} />
            {filterCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{filterCount}</Text>
              </View>
            ) : null}
          </IconButton>
        }
      />

      <View style={styles.searchWrap}>
        <Search size={16} color={APP_COLORS.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search title, note or group"
          placeholderTextColor={APP_COLORS.textMuted}
          selectionColor={APP_COLORS.primary}
          style={styles.searchInput}
          returnKeyType="search"
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
            <X size={16} color={APP_COLORS.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {PERIOD_CHIPS.map((c) => (
            <Pill
              key={c.key}
              label={c.label}
              active={period === c.key}
              onPress={() => setPeriod(c.key)}
            />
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

        {filterCount > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.activeFilters}
          >
            {selectedCategories.map((k) => {
              const info = getCategoryInfo(k);
              return (
                <Pressable
                  key={k}
                  style={styles.filterChip}
                  onPress={() => setSelectedCategories((prev) => prev.filter((x) => x !== k))}
                >
                  <View style={[styles.filterDot, { backgroundColor: info.color }]} />
                  <Text style={styles.filterChipText}>{info.label}</Text>
                  <X size={12} color={APP_COLORS.textMuted} />
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>

      <View style={styles.summary}>
        <Text style={styles.summaryLabel}>
          {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
        </Text>
        <Text style={styles.summaryValue}>
          {formatMinor(totalMinor, currency)}
          {hasForeign ? <Text style={styles.summaryNote}>  + other currencies</Text> : null}
        </Text>
      </View>

      {sections.length === 0 ? (
        <EmptyState
          icon={
            query || filterCount > 0 ? (
              <SearchX size={24} color={APP_COLORS.textMuted} />
            ) : (
              <PenLine size={22} color={APP_COLORS.textMuted} />
            )
          }
          title={query || filterCount > 0 ? 'Nothing matches' : 'No expenses in this period'}
          subtitle={
            query || filterCount > 0
              ? 'Try a different search term, period or category.'
              : 'Pick another period, or record something new.'
          }
        >
          <PremiumButton
            title="Add expense"
            variant="primary"
            compact
            icon={<PenLine size={14} color="#09090B" />}
            onPress={() => router.push('/expense/add')}
          />
        </EmptyState>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => `${item.kind}_${item.id}`}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{section.title.toUpperCase()}</Text>
              <Text style={styles.sectionTotal}>
                {section.dayTotal > 0 ? formatMinor(section.dayTotal, currency) : ''}
              </Text>
            </View>
          )}
          renderItem={({ item, index, section }) => {
            const cat = getCategoryInfo(item.category);
            const first = index === 0;
            const last = index === section.data.length - 1;
            return (
              <Pressable
                style={({ pressed }) => [
                  styles.row,
                  first ? styles.rowFirst : null,
                  last ? styles.rowLast : styles.rowDivider,
                  pressed ? styles.rowPressed : null,
                ]}
                onPress={() => {
                  if (item.kind === 'personal') router.push(`/expense/${item.id}`);
                  else if (item.groupId) router.push(`/group/${item.groupId}`);
                }}
              >
                <IconTile color={cat.color} size={38}>
                  <CategoryIcon category={item.category} size={17} color={cat.color} />
                </IconTile>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <View style={styles.metaRow}>
                    {item.kind === 'split' ? (
                      <View style={styles.splitTag}>
                        <Text style={styles.splitTagText}>SPLIT</Text>
                      </View>
                    ) : null}
                    <Text style={styles.muted} numberOfLines={1}>
                      {item.kind === 'split' ? item.groupName ?? 'Group' : cat.label}
                    </Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.itemAmount}>{formatMinor(item.amountMinor, item.currency)}</Text>
                  {item.kind === 'split' && item.fullAmountMinor ? (
                    <Text style={styles.shareSub}>
                      of {formatMinor(item.fullAmountMinor, item.currency, { compact: true })}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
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
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  badge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: APP_COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, fontWeight: '800', color: '#09090B' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 12,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  searchInput: { flex: 1, color: APP_COLORS.text, fontSize: 14, paddingVertical: 0 },
  chipsRow: { paddingHorizontal: 16, paddingBottom: 10, gap: 8 },
  customDates: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 10 },
  activeFilters: { paddingHorizontal: 16, paddingBottom: 10, gap: 6 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  filterDot: { width: 7, height: 7, borderRadius: 2 },
  filterChipText: { fontSize: 12, fontWeight: '600', color: APP_COLORS.textSecondary },
  summary: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  summaryLabel: { fontSize: 12, color: APP_COLORS.textMuted, fontWeight: '500' },
  summaryValue: {
    fontSize: 15,
    fontWeight: '800',
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  summaryNote: { fontSize: 11, fontWeight: '500', color: APP_COLORS.textMuted },
  listContent: { paddingHorizontal: 16, paddingBottom: 110 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.9, color: APP_COLORS.textMuted },
  sectionTotal: {
    fontSize: 11,
    fontWeight: '600',
    color: APP_COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: APP_COLORS.surface,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 12,
  },
  rowFirst: { borderTopWidth: 1, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  rowLast: { borderBottomWidth: 1, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: APP_COLORS.borderSubtle },
  rowPressed: { backgroundColor: APP_COLORS.surfaceElevated },
  itemTitle: { fontSize: 15, fontWeight: '600', color: APP_COLORS.text },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  splitTag: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: APP_COLORS.accentContainer,
  },
  splitTagText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5, color: APP_COLORS.accent },
  muted: { fontSize: 12, color: APP_COLORS.textMuted, flexShrink: 1 },
  itemAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  shareSub: { fontSize: 11, color: APP_COLORS.textMuted, fontVariant: ['tabular-nums'] },
});

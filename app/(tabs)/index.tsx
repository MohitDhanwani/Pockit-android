import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Dimensions, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { BarChart, PieChart } from 'react-native-gifted-charts';
import {
  Avatar,
  Button,
  Card,
  Chip,
  Icon,
  ProgressBar,
  Text,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddScanFab } from '../../src/components/AddScanFab';
import { EmptyState } from '../../src/components/EmptyState';
import { getCategoryInfo } from '../../src/constants/categories';
import { APP_COLORS } from '../../src/constants/theme';
import {
  buildUnifiedExpenses,
  computeCategoryPie,
  computeSixMonthTrend,
  filterUnifiedExpenses,
  sumUnifiedExpenses,
} from '../../src/lib/dashboard';
import { PeriodKey, formatDisplayDate, getPeriodRange } from '../../src/lib/dates';
import { formatMinor } from '../../src/lib/money';
import { useAuthStore } from '../../src/stores/authStore';
import { useExpenseStore } from '../../src/stores/expenseStore';
import { useGroupStore } from '../../src/stores/groupStore';
import { useProfileStore } from '../../src/stores/profileStore';

const PERIOD_CHIPS: Array<{ key: PeriodKey; label: string }> = [
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'last_3_months', label: 'Last 3 months' },
  { key: 'this_year', label: 'This year' },
];

export default function HomeDashboardScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const personalExpenses = useExpenseStore((s) => s.expenses);
  const groups = useGroupStore((s) => s.groups);
  const splitExpensesByGroup = useGroupStore((s) => s.splitExpensesByGroup);

  const [period, setPeriod] = useState<PeriodKey>('this_month');
  const currency = profile?.currency ?? 'INR';

  const unified = useMemo(() => {
    if (!user) return [];
    return buildUnifiedExpenses(personalExpenses, groups, splitExpensesByGroup, user.uid, currency);
  }, [personalExpenses, groups, splitExpensesByGroup, user, currency]);

  const range = useMemo(() => getPeriodRange(period), [period]);

  const periodEntries = useMemo(
    () => filterUnifiedExpenses(unified, { startDate: range.start, endDate: range.end }),
    [unified, range]
  );

  const prevEntries = useMemo(
    () => filterUnifiedExpenses(unified, { startDate: range.prevStart, endDate: range.prevEnd }),
    [unified, range]
  );

  const totalMinor = useMemo(() => sumUnifiedExpenses(periodEntries), [periodEntries]);
  const prevTotalMinor = useMemo(() => sumUnifiedExpenses(prevEntries), [prevEntries]);
  const diffMinor = totalMinor - prevTotalMinor;

  const pieSlices = useMemo(() => computeCategoryPie(periodEntries), [periodEntries]);
  const trendPoints = useMemo(() => computeSixMonthTrend(unified), [unified]);

  const budgetMinor = profile?.profile.monthlyBudgetMinor ?? 0;
  const budgetRatio = budgetMinor > 0 ? totalMinor / budgetMinor : 0;
  const budgetColor =
    budgetRatio > 1
      ? APP_COLORS.danger
      : budgetRatio >= 0.8
      ? APP_COLORS.warning
      : APP_COLORS.primary;

  const recent10 = useMemo(() => unified.slice(0, 10), [unified]);

  const chartWidth = Dimensions.get('window').width - 72;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.topBar}>
        <View>
          <Text variant="titleLarge" style={styles.greeting}>
            Hi, {profile?.displayName?.split(' ')[0] || 'there'}
          </Text>
          <Text variant="bodySmall" style={styles.muted}>
            Your money picture
          </Text>
        </View>
        <Pressable onPress={() => router.push('/settings')}>
          {profile?.photoURL ? (
            <Avatar.Image size={40} source={{ uri: profile.photoURL }} />
          ) : (
            <Avatar.Text
              size={40}
              label={(profile?.displayName || 'U').slice(0, 2).toUpperCase()}
            />
          )}
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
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

        {unified.length === 0 ? (
          <Card style={styles.card}>
            <EmptyState
              icon="receipt-text-outline"
              title="No expenses yet"
              subtitle="Add your first expense manually or scan a bill with AI."
            >
              <Button mode="contained" icon="plus" onPress={() => router.push('/expense/add')}>
                Add expense
              </Button>
              <Button mode="outlined" icon="camera" onPress={() => router.push('/scan')}>
                Scan bill
              </Button>
            </EmptyState>
          </Card>
        ) : (
          <>
            <Card style={styles.card}>
              <Card.Content>
                <Text variant="labelMedium" style={styles.muted}>
                  Total spent
                </Text>
                <Text variant="headlineMedium" style={styles.totalText}>
                  {formatMinor(totalMinor, currency)}
                </Text>
                <Text
                  variant="bodySmall"
                  style={{
                    color: diffMinor > 0 ? APP_COLORS.danger : APP_COLORS.success,
                    marginTop: 4,
                  }}
                >
                  {diffMinor === 0
                    ? 'Same as previous period'
                    : `${diffMinor > 0 ? '+' : ''}${formatMinor(
                        diffMinor,
                        currency
                      )} vs previous period`}
                </Text>

                {period === 'this_month' && budgetMinor > 0 && (
                  <View style={styles.budgetSection}>
                    <View style={styles.budgetRow}>
                      <Text variant="labelMedium">Monthly budget</Text>
                      <Text variant="labelMedium" style={{ color: budgetColor }}>
                        {formatMinor(totalMinor, currency)} / {formatMinor(budgetMinor, currency)} (
                        {Math.round(budgetRatio * 100)}%)
                      </Text>
                    </View>
                    <ProgressBar
                      progress={Math.min(1, budgetRatio)}
                      color={budgetColor}
                      style={styles.progressBar}
                    />
                  </View>
                )}
              </Card.Content>
            </Card>

            {pieSlices.length > 0 && (
              <Card style={styles.card}>
                <Card.Title title="Spending by category" />
                <Card.Content>
                  <View style={styles.pieRow}>
                    <PieChart
                      data={pieSlices.map((s) => ({
                        value: s.amountMinor,
                        color: s.color,
                        onPress: () => {
                          if (s.category !== 'other_grouped') {
                            router.push({
                              pathname: '/(tabs)/expenses',
                              params: { category: s.category },
                            });
                          }
                        },
                      }))}
                      donut
                      radius={72}
                      innerRadius={44}
                      centerLabelComponent={() => (
                        <Text variant="labelSmall" style={styles.muted}>
                          {pieSlices.length} cats
                        </Text>
                      )}
                    />
                    <View style={styles.legend}>
                      {pieSlices.map((s) => (
                        <Pressable
                          key={s.category}
                          style={styles.legendItem}
                          onPress={() => {
                            if (s.category !== 'other_grouped') {
                              router.push({
                                pathname: '/(tabs)/expenses',
                                params: { category: s.category },
                              });
                            }
                          }}
                        >
                          <View style={[styles.dot, { backgroundColor: s.color }]} />
                          <Text variant="bodySmall" numberOfLines={1} style={{ flex: 1 }}>
                            {s.label}
                          </Text>
                          <Text variant="bodySmall" style={styles.bold}>
                            {s.percentage}%
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                </Card.Content>
              </Card>
            )}

            <Card style={styles.card}>
              <Card.Title title="6-month trend" />
              <Card.Content>
                <BarChart
                  data={trendPoints.map((p) => ({
                    value: Math.round(p.amountMinor / 100),
                    label: p.label,
                    frontColor: APP_COLORS.primary,
                  }))}
                  width={chartWidth}
                  height={150}
                  barWidth={24}
                  spacing={18}
                  noOfSections={4}
                  yAxisThickness={0}
                  xAxisThickness={1}
                  xAxisColor={APP_COLORS.border}
                  hideRules
                  isAnimated
                />
              </Card.Content>
            </Card>

            <Card style={styles.card}>
              <Card.Title
                title="Recent transactions"
                right={() => (
                  <Button compact onPress={() => router.push('/(tabs)/expenses')}>
                    See all
                  </Button>
                )}
              />
              <Card.Content style={{ gap: 10 }}>
                {recent10.map((item) => {
                  const cat = getCategoryInfo(item.category);
                  return (
                    <Pressable
                      key={`${item.kind}_${item.id}`}
                      style={styles.txRow}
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
                        <Text variant="bodyMedium" style={styles.bold} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text variant="bodySmall" style={styles.muted}>
                          {formatDisplayDate(item.date)}
                          {item.kind === 'split' && item.groupName
                            ? ` · Split · ${item.groupName}`
                            : ` · ${cat.label}`}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text variant="bodyMedium" style={styles.bold}>
                          {formatMinor(item.amountMinor, item.currency)}
                        </Text>
                        {item.kind === 'split' && item.fullAmountMinor ? (
                          <Text variant="labelSmall" style={styles.muted}>
                            of {formatMinor(item.fullAmountMinor, item.currency)}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </Card.Content>
            </Card>
          </>
        )}
      </ScrollView>

      <AddScanFab />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  greeting: {
    fontWeight: '700',
    color: APP_COLORS.text,
  },
  muted: {
    color: APP_COLORS.textMuted,
  },
  bold: {
    fontWeight: '600',
    color: APP_COLORS.text,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 96,
    gap: 12,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 4,
  },
  card: {
    backgroundColor: APP_COLORS.surface,
  },
  totalText: {
    fontWeight: '700',
    color: APP_COLORS.text,
    marginTop: 4,
  },
  budgetSection: {
    marginTop: 14,
    gap: 6,
  },
  budgetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
  },
  pieRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  legend: {
    flex: 1,
    gap: 6,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  catBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

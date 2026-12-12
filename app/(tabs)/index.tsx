import { differenceInCalendarDays, endOfMonth, format } from 'date-fns';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Gift,
  Minus,
  PenLine,
  ReceiptText,
  ScanLine,
  Split,
} from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddScanFab } from '../../src/components/AddScanFab';
import { AdminPausedBanner } from '../../src/components/AdminPanel';
import { EmptyState } from '../../src/components/EmptyState';
import {
  FadeIn,
  IconTile,
  Pill,
  PremiumButton,
  SectionLabel,
  SpotlightCard,
  UserAvatar,
} from '../../src/components/ui';
import { CategoryIcon, getCategoryInfo } from '../../src/constants/categories';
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

const PERIOD_CHIPS: { key: PeriodKey; label: string }[] = [
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'last_3_months', label: '3 months' },
  { key: 'this_year', label: 'This year' },
];

const PREV_LABEL: Partial<Record<PeriodKey, string>> = {
  this_month: 'vs last month',
  last_month: 'vs month before',
  last_3_months: 'vs prior 3 months',
  this_year: 'vs last year',
};

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Good evening';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeDashboardScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const personalExpenses = useExpenseStore((s) => s.expenses);
  const groups = useGroupStore((s) => s.groups);
  const splitExpensesByGroup = useGroupStore((s) => s.splitExpensesByGroup);

  const [period, setPeriod] = useState<PeriodKey>('this_month');
  const currency = profile?.currency ?? 'INR';

  // Only entries in the user's home currency are aggregated: group splits in a
  // different currency cannot be summed with them without FX conversion.
  const unified = useMemo(() => {
    if (!user) return [];
    return buildUnifiedExpenses(
      personalExpenses,
      groups,
      splitExpensesByGroup,
      user.uid,
      currency
    ).filter((e) => e.currency === currency);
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
  const diffPct =
    prevTotalMinor > 0 ? Math.round((diffMinor / prevTotalMinor) * 100) : null;

  const slices = useMemo(() => computeCategoryPie(periodEntries), [periodEntries]);
  const trend = useMemo(() => computeSixMonthTrend(unified), [unified]);
  const trendMax = Math.max(1, ...trend.map((t) => t.amountMinor));

  // Budget pacing (current month only).
  const budgetMinor = profile?.profile.monthlyBudgetMinor ?? 0;
  const budgetRatio = budgetMinor > 0 ? totalMinor / budgetMinor : 0;
  const budgetColor =
    budgetRatio > 1 ? APP_COLORS.danger : budgetRatio >= 0.8 ? APP_COLORS.warning : APP_COLORS.primary;
  const now = new Date();
  const daysLeft = differenceInCalendarDays(endOfMonth(now), now) + 1;
  const remainingMinor = budgetMinor - totalMinor;
  const perDayMinor = remainingMinor > 0 ? Math.floor(remainingMinor / daysLeft) : 0;

  const recent = useMemo(() => unified.slice(0, 6), [unified]);
  const firstName = profile?.displayName?.split(' ')[0] || 'there';

  const linkNonce = useRef(0);
  const openCategory = (category: string) => {
    if (category === 'other_grouped') return;
    linkNonce.current += 1;
    router.push({
      pathname: '/(tabs)/expenses',
      params: { category, period, nonce: String(linkNonce.current) },
    });
  };

  const DeltaIcon = diffMinor > 0 ? ArrowUpRight : diffMinor < 0 ? ArrowDownRight : Minus;
  const deltaColor =
    diffMinor > 0 ? APP_COLORS.danger : diffMinor < 0 ? APP_COLORS.success : APP_COLORS.textMuted;

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['rgba(16, 185, 129, 0.13)', 'rgba(129, 140, 248, 0.04)', 'transparent']}
        style={styles.topGlow}
        pointerEvents="none"
      />

      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.topBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.overline}>{format(now, 'EEEE, d MMM').toUpperCase()}</Text>
            <Text style={styles.greeting} numberOfLines={1}>
              {greeting()}, {firstName}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/settings')}
            style={styles.avatarRing}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Open settings"
          >
            <UserAvatar name={profile?.displayName || 'You'} photoURL={profile?.photoURL} size={36} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <AdminPausedBanner />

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

          {unified.length === 0 ? (
            <FadeIn>
              <SpotlightCard glow>
                <EmptyState
                  icon={<ReceiptText size={26} color={APP_COLORS.primary} strokeWidth={2} />}
                  title="Your ledger is empty"
                  subtitle="Add your first expense by hand, or snap a bill and let Gemini read it for you."
                >
                  <PremiumButton
                    title="Add expense"
                    variant="primary"
                    compact
                    icon={<PenLine size={15} color="#09090B" />}
                    onPress={() => router.push('/expense/add')}
                  />
                  <PremiumButton
                    title="Scan bill"
                    variant="secondary"
                    compact
                    icon={<ScanLine size={15} color={APP_COLORS.primaryLight} />}
                    onPress={() => router.push('/scan')}
                  />
                </EmptyState>
              </SpotlightCard>
            </FadeIn>
          ) : (
            <>
              {/* Hero */}
              <FadeIn index={0}>
                <SpotlightCard glow innerStyle={styles.heroInner}>
                  <Text style={styles.heroLabel}>SPENT</Text>
                  <Text style={styles.totalText} adjustsFontSizeToFit numberOfLines={1}>
                    {formatMinor(totalMinor, currency)}
                  </Text>
                  <View style={styles.deltaRow}>
                    <View style={[styles.deltaBadge, { backgroundColor: `${deltaColor}1F` }]}>
                      <DeltaIcon size={13} color={deltaColor} strokeWidth={2.4} />
                      <Text style={[styles.deltaText, { color: deltaColor }]}>
                        {diffMinor === 0
                          ? 'No change'
                          : diffPct !== null
                            ? `${Math.abs(diffPct)}%`
                            : formatMinor(Math.abs(diffMinor), currency, { compact: true })}
                      </Text>
                    </View>
                    <Text style={styles.deltaCaption}>
                      {PREV_LABEL[period]} · {formatMinor(prevTotalMinor, currency, { compact: true })}
                    </Text>
                  </View>

                  {period === 'this_month' && budgetMinor > 0 && (
                    <View style={styles.budgetSection}>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${Math.min(100, Math.round(budgetRatio * 100))}%`,
                              backgroundColor: budgetColor,
                            },
                          ]}
                        />
                      </View>
                      <View style={styles.budgetRow}>
                        <Text style={styles.budgetLabel}>
                          {Math.round(budgetRatio * 100)}% of{' '}
                          {formatMinor(budgetMinor, currency, { compact: true })} budget
                        </Text>
                        <Text style={[styles.budgetValue, { color: budgetColor }]}>
                          {remainingMinor >= 0
                            ? `${formatMinor(perDayMinor, currency, { compact: true })}/day left`
                            : `${formatMinor(-remainingMinor, currency, { compact: true })} over`}
                        </Text>
                      </View>
                    </View>
                  )}
                </SpotlightCard>
              </FadeIn>

              {/* Quick actions */}
              <FadeIn index={1} style={styles.quickRow}>
                {[
                  { label: 'Scan', Icon: ScanLine, color: APP_COLORS.primary, path: '/scan' as const },
                  { label: 'Add', Icon: PenLine, color: '#FAFAFA', path: '/expense/add' as const },
                  { label: 'Split', Icon: Split, color: APP_COLORS.accent, path: '/(tabs)/splits' as const },
                ].map(({ label, Icon, color, path }) => (
                  <Pressable
                    key={label}
                    onPress={() => router.push(path)}
                    style={({ pressed }) => [styles.quickTile, pressed ? styles.quickPressed : null]}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                  >
                    <IconTile color={color} size={34}>
                      <Icon size={16} color={color} strokeWidth={2.2} />
                    </IconTile>
                    <Text style={styles.quickLabel}>{label}</Text>
                  </Pressable>
                ))}
              </FadeIn>

              {/* Categories */}
              {slices.length > 0 && (
                <FadeIn index={2}>
                  <SpotlightCard innerStyle={{ gap: 14 }}>
                    <SectionLabel>Where it went</SectionLabel>
                    <View style={styles.stackBar}>
                      {slices.map((s) => (
                        <View
                          key={s.category}
                          style={{ flex: Math.max(s.amountMinor, 1), backgroundColor: s.color }}
                        />
                      ))}
                    </View>
                    <View style={{ gap: 2 }}>
                      {slices.map((s) => (
                        <Pressable
                          key={s.category}
                          onPress={() => openCategory(s.category)}
                          style={({ pressed }) => [styles.catRow, pressed ? styles.rowPressed : null]}
                        >
                          <View style={[styles.dot, { backgroundColor: s.color }]} />
                          <Text style={styles.catName} numberOfLines={1}>
                            {s.label}
                          </Text>
                          <Text style={styles.catPct}>{s.percentage}%</Text>
                          <Text style={styles.catAmount}>
                            {formatMinor(s.amountMinor, currency, { compact: true })}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </SpotlightCard>
                </FadeIn>
              )}

              {/* Trend */}
              <FadeIn index={3}>
                <SpotlightCard innerStyle={{ gap: 14 }}>
                  <View style={styles.cardHeader}>
                    <SectionLabel>Last 6 months</SectionLabel>
                    <Text style={styles.cardHeaderValue}>
                      avg{' '}
                      {formatMinor(
                        Math.round(trend.reduce((s, t) => s + t.amountMinor, 0) / trend.length),
                        currency,
                        { compact: true }
                      )}
                    </Text>
                  </View>
                  <View style={styles.bars}>
                    {trend.map((t, i) => {
                      const isCurrent = i === trend.length - 1;
                      const h = Math.max(4, Math.round((t.amountMinor / trendMax) * 112));
                      return (
                        <View key={t.monthKey} style={styles.barCol}>
                          <Text
                            style={[styles.barValue, isCurrent ? { color: APP_COLORS.text } : null]}
                            numberOfLines={1}
                          >
                            {t.amountMinor > 0 ? formatMinor(t.amountMinor, currency, { compact: true }) : ''}
                          </Text>
                          {isCurrent ? (
                            <LinearGradient
                              colors={[APP_COLORS.primaryLight, APP_COLORS.primary]}
                              style={[styles.bar, { height: h }]}
                            />
                          ) : (
                            <View style={[styles.bar, styles.barMuted, { height: h }]} />
                          )}
                          <Text style={[styles.barLabel, isCurrent ? styles.barLabelActive : null]}>
                            {t.label}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </SpotlightCard>
              </FadeIn>

              {/* Recent */}
              <FadeIn index={4}>
                <SpotlightCard innerStyle={{ gap: 2 }}>
                  <View style={styles.cardHeader}>
                    <SectionLabel>Recent</SectionLabel>
                    <Pressable
                      style={styles.seeAllBtn}
                      hitSlop={8}
                      onPress={() => router.push('/(tabs)/expenses')}
                    >
                      <Text style={styles.seeAllText}>See all</Text>
                      <ArrowRight size={13} color={APP_COLORS.textSecondary} />
                    </Pressable>
                  </View>

                  {recent.map((item, idx) => {
                    const cat = getCategoryInfo(item.category);
                    return (
                      <Pressable
                        key={`${item.kind}_${item.id}`}
                        style={({ pressed }) => [
                          styles.txRow,
                          idx < recent.length - 1 ? styles.txDivider : null,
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
                          <Text style={styles.txTitle} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={styles.txMeta} numberOfLines={1}>
                            {formatDisplayDate(item.date)}
                            {item.kind === 'split' && item.groupName
                              ? ` · ${item.groupName}`
                              : ` · ${cat.label}`}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.txAmount}>
                            {formatMinor(item.amountMinor, item.currency)}
                          </Text>
                          {item.kind === 'split' && item.fullAmountMinor ? (
                            <Text style={styles.txSubAmount}>
                              your share of {formatMinor(item.fullAmountMinor, item.currency, { compact: true })}
                            </Text>
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </SpotlightCard>
              </FadeIn>
            </>
          )}

          <Pressable style={styles.inviteCard} onPress={() => router.push('/invite')}>
            <Text style={styles.inviteEmoji}>🍕</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.inviteTitle}>Invite friends, you both get a treat</Text>
              <Text style={styles.inviteSub}>Pizza, burgers, Starbucks & more</Text>
            </View>
            <Gift size={18} color={APP_COLORS.primaryLight} />
          </Pressable>
        </ScrollView>

        <AddScanFab />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: APP_COLORS.background },
  topGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 300 },
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
  },
  overline: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: APP_COLORS.primaryLight,
    marginBottom: 2,
  },
  greeting: { fontSize: 22, fontWeight: '800', letterSpacing: -0.6, color: APP_COLORS.text },
  avatarRing: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    padding: 2,
  },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 110, gap: 12 },
  chipsRow: { gap: 8, paddingVertical: 4 },
  inviteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: APP_COLORS.primaryContainer,
    borderWidth: 1,
    borderColor: APP_COLORS.borderGlow,
  },
  inviteEmoji: { fontSize: 26 },
  inviteTitle: { fontSize: 14, fontWeight: '700', color: APP_COLORS.text },
  inviteSub: { fontSize: 12, color: APP_COLORS.textSecondary, marginTop: 2 },

  heroInner: { gap: 6, paddingVertical: 20 },
  heroLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1, color: APP_COLORS.textMuted },
  totalText: {
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1.4,
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  deltaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deltaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  deltaText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  deltaCaption: { fontSize: 12, color: APP_COLORS.textMuted, fontVariant: ['tabular-nums'] },
  budgetSection: { marginTop: 14, gap: 8 },
  budgetRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  budgetLabel: { fontSize: 12, color: APP_COLORS.textMuted, fontVariant: ['tabular-nums'] },
  budgetValue: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: APP_COLORS.surfaceHover,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 3 },

  quickRow: { flexDirection: 'row', gap: 10 },
  quickTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  quickPressed: { backgroundColor: APP_COLORS.surfaceElevated, transform: [{ scale: 0.98 }] },
  quickLabel: { fontSize: 13, fontWeight: '600', color: APP_COLORS.text },

  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardHeaderValue: {
    fontSize: 12,
    color: APP_COLORS.textMuted,
    marginBottom: 8,
    fontVariant: ['tabular-nums'],
  },

  stackBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    gap: 2,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  rowPressed: { backgroundColor: APP_COLORS.surfaceElevated },
  dot: { width: 8, height: 8, borderRadius: 2 },
  catName: { flex: 1, fontSize: 13, fontWeight: '500', color: APP_COLORS.textSecondary },
  catPct: {
    width: 40,
    textAlign: 'right',
    fontSize: 12,
    color: APP_COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  catAmount: {
    minWidth: 76,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '700',
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },

  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 150,
  },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  bar: { width: 22, borderRadius: 6 },
  barMuted: { backgroundColor: APP_COLORS.surfaceHover },
  barValue: {
    fontSize: 9,
    fontWeight: '600',
    color: APP_COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  barLabel: { fontSize: 11, color: APP_COLORS.textMuted, fontWeight: '500' },
  barLabelActive: { color: APP_COLORS.text, fontWeight: '700' },

  seeAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 8 },
  seeAllText: { fontSize: 12, fontWeight: '600', color: APP_COLORS.textSecondary },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderRadius: 8,
  },
  txDivider: { borderBottomWidth: 1, borderBottomColor: APP_COLORS.borderSubtle },
  txTitle: { fontSize: 14, fontWeight: '600', color: APP_COLORS.text },
  txMeta: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
  txAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  txSubAmount: { fontSize: 11, color: APP_COLORS.textMuted, fontVariant: ['tabular-nums'] },
});

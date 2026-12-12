import { router } from 'expo-router';
import { CalendarClock, Plus, RefreshCcw } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '../../src/components/EmptyState';
import {
  FadeIn,
  IconButton,
  IconTile,
  PremiumButton,
  SectionLabel,
  SpotlightCard,
  TabHeader,
} from '../../src/components/ui';
import { getCategoryInfo } from '../../src/constants/categories';
import { APP_COLORS } from '../../src/constants/theme';
import { daysUntilISO, formatShortDate, todayISO } from '../../src/lib/dates';
import { formatMinor } from '../../src/lib/money';
import { computeSubscriptionTotals } from '../../src/lib/subscriptions';
import { useProfileStore } from '../../src/stores/profileStore';
import { useSubscriptionStore } from '../../src/stores/subscriptionStore';
import { SubscriptionCycle, SubscriptionDoc } from '../../src/types';

const CYCLE_SHORT: Record<SubscriptionCycle, string> = {
  weekly: 'wk',
  monthly: 'mo',
  quarterly: '3 mo',
  yearly: 'yr',
};

/** Days before renewal that a subscription counts as "renewing soon". */
const SOON_WINDOW_DAYS = 7;
/** Days before renewal that the badge switches to the warning tint. */
const URGENT_DAYS = 3;

function monogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/** A fixed-term (non auto-renewing) plan whose end date has passed. */
function isExpired(sub: SubscriptionDoc, today: string): boolean {
  return !sub.autoRenew && sub.nextRenewalDate < today;
}

type Badge = { label: string; tone: 'neutral' | 'warning' | 'danger' | 'muted' };

function badgeFor(sub: SubscriptionDoc, today: string): Badge {
  if (sub.status === 'paused') return { label: 'Paused', tone: 'muted' };
  if (sub.status === 'cancelled') return { label: 'Cancelled', tone: 'muted' };
  if (isExpired(sub, today)) return { label: 'Expired', tone: 'danger' };
  const days = daysUntilISO(sub.nextRenewalDate, today);
  // Auto-renewing plans whose date is in the past are rolled forward by the listener;
  // until that lands, they are effectively due now.
  if (days <= 0) return { label: sub.autoRenew ? 'Today' : 'Ends today', tone: 'warning' };
  if (days === 1) return { label: 'Tomorrow', tone: 'warning' };
  return { label: `${days}d`, tone: days <= URGENT_DAYS ? 'warning' : 'neutral' };
}

const BADGE_STYLES: Record<Badge['tone'], { bg: string; fg: string; border: string }> = {
  neutral: { bg: APP_COLORS.surfaceElevated, fg: APP_COLORS.textSecondary, border: APP_COLORS.border },
  warning: {
    bg: APP_COLORS.warningContainer,
    fg: APP_COLORS.warning,
    border: 'rgba(245, 158, 11, 0.3)',
  },
  danger: {
    bg: APP_COLORS.dangerContainer,
    fg: APP_COLORS.danger,
    border: 'rgba(239, 68, 68, 0.3)',
  },
  muted: { bg: 'transparent', fg: APP_COLORS.textMuted, border: APP_COLORS.border },
};

export default function SubscriptionsTabScreen() {
  const profile = useProfileStore((s) => s.profile);
  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const loading = useSubscriptionStore((s) => s.loading);
  const currency = profile?.currency ?? 'INR';
  const today = todayISO();

  const { renewingSoon, active, inactive, billable } = useMemo(() => {
    const soon: SubscriptionDoc[] = [];
    const rest: SubscriptionDoc[] = [];
    const off: SubscriptionDoc[] = [];
    const bill: SubscriptionDoc[] = [];

    for (const sub of subscriptions) {
      if (sub.status !== 'active' || isExpired(sub, today)) {
        off.push(sub);
        continue;
      }
      bill.push(sub);
      if (daysUntilISO(sub.nextRenewalDate, today) <= SOON_WINDOW_DAYS) soon.push(sub);
      else rest.push(sub);
    }
    return { renewingSoon: soon, active: rest, inactive: off, billable: bill };
  }, [subscriptions, today]);

  // Expired fixed-term plans are excluded: they no longer cost anything.
  const totals = useMemo(() => computeSubscriptionTotals(billable), [billable]);
  const nextUp = renewingSoon[0] ?? active[0];

  const goAdd = () => router.push('/subscription/add');

  const renderRow = (sub: SubscriptionDoc, index: number, dimmed = false) => {
    const cat = getCategoryInfo(sub.category);
    const badge = badgeFor(sub, today);
    const b = BADGE_STYLES[badge.tone];
    const dateVerb = sub.status !== 'active'
      ? 'Was due'
      : sub.autoRenew
        ? 'Renews'
        : isExpired(sub, today)
          ? 'Ended'
          : 'Ends';

    return (
      <FadeIn key={sub.id} index={index}>
        <Pressable
          onPress={() => router.push(`/subscription/${sub.id}`)}
          style={({ pressed }) => [
            styles.row,
            pressed ? styles.rowPressed : null,
            dimmed ? styles.rowDimmed : null,
          ]}
        >
          <IconTile color={cat.color} size={42}>
            <Text style={[styles.monogram, { color: cat.color }]}>{monogram(sub.name)}</Text>
          </IconTile>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {sub.name}
            </Text>
            <Text style={styles.rowMeta} numberOfLines={1}>
              {dateVerb} {formatShortDate(sub.nextRenewalDate)}
              {!sub.autoRenew && sub.status === 'active' ? ' · fixed term' : ''}
            </Text>
          </View>
          <View style={styles.rowRight}>
            <Text style={styles.rowAmount}>
              {formatMinor(sub.amountMinor, currency)}
              <Text style={styles.rowCycle}> /{CYCLE_SHORT[sub.cycle]}</Text>
            </Text>
            <View style={[styles.badge, { backgroundColor: b.bg, borderColor: b.border }]}>
              <Text style={[styles.badgeText, { color: b.fg }]}>{badge.label}</Text>
            </View>
          </View>
        </Pressable>
      </FadeIn>
    );
  };

  let cascade = 1;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader
        overline="Recurring"
        title="Subscriptions"
        right={
          <IconButton accessibilityLabel="Add subscription" onPress={goAdd} variant="light">
            <Plus size={18} color="#09090B" strokeWidth={2.4} />
          </IconButton>
        }
      />

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={APP_COLORS.textMuted} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <FadeIn index={0}>
            <SpotlightCard glow innerStyle={styles.hero}>
              <Text style={styles.heroLabel}>MONTHLY SPEND</Text>
              <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>
                {formatMinor(totals.monthlyTotalMinor, currency)}
              </Text>
              <Text style={styles.heroHint}>
                {nextUp
                  ? `Next: ${nextUp.name} on ${formatShortDate(nextUp.nextRenewalDate)}`
                  : 'Nothing renewing right now'}
              </Text>
              <View style={styles.statsRow}>
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>Per year</Text>
                  <Text style={styles.statValue}>
                    {formatMinor(totals.yearlyTotalMinor, currency)}
                  </Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>Active</Text>
                  <Text style={styles.statValue}>{totals.activeCount}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.stat}>
                  <Text style={styles.statLabel}>Next 7 days</Text>
                  <Text style={styles.statValue}>{renewingSoon.length}</Text>
                </View>
              </View>
            </SpotlightCard>
          </FadeIn>

          {subscriptions.length === 0 ? (
            <FadeIn index={1}>
              <SpotlightCard>
                <EmptyState
                  icon={<RefreshCcw size={24} color={APP_COLORS.accent} strokeWidth={2} />}
                  title="No subscriptions yet"
                  subtitle="Track streaming, music, cloud storage or any plan that bills on repeat. We'll nudge you before each renewal."
                >
                  <PremiumButton
                    title="Add subscription"
                    compact
                    icon={<Plus size={15} color="#09090B" strokeWidth={2.4} />}
                    onPress={goAdd}
                  />
                </EmptyState>
              </SpotlightCard>
            </FadeIn>
          ) : (
            <>
              {renewingSoon.length > 0 && (
                <View style={styles.section}>
                  <View style={styles.sectionHead}>
                    <CalendarClock size={13} color={APP_COLORS.warning} strokeWidth={2.2} />
                    <SectionLabel>Renewing soon</SectionLabel>
                  </View>
                  {renewingSoon.map((s) => renderRow(s, cascade++))}
                </View>
              )}

              {active.length > 0 && (
                <View style={styles.section}>
                  <SectionLabel>Active</SectionLabel>
                  {active.map((s) => renderRow(s, cascade++))}
                </View>
              )}

              {inactive.length > 0 && (
                <View style={styles.section}>
                  <SectionLabel>Paused, cancelled & ended</SectionLabel>
                  {inactive.map((s) => renderRow(s, cascade++, true))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 48,
    gap: 20,
  },
  hero: {
    padding: 20,
    gap: 4,
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: APP_COLORS.textMuted,
  },
  heroAmount: {
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -1.2,
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  heroHint: {
    fontSize: 13,
    color: APP_COLORS.textMuted,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.borderSubtle,
  },
  stat: {
    flex: 1,
    gap: 3,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: APP_COLORS.borderSubtle,
    marginHorizontal: 12,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: APP_COLORS.textMuted,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  section: {
    gap: 8,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  rowPressed: {
    backgroundColor: APP_COLORS.surfaceElevated,
  },
  rowDimmed: {
    opacity: 0.55,
  },
  monogram: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: APP_COLORS.text,
    letterSpacing: -0.2,
  },
  rowMeta: {
    fontSize: 12,
    color: APP_COLORS.textMuted,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  rowAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  rowCycle: {
    fontSize: 12,
    fontWeight: '500',
    color: APP_COLORS.textMuted,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});

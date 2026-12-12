import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, FAB, Icon, Surface, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '../../src/components/EmptyState';
import { APP_COLORS } from '../../src/constants/theme';
import { daysUntilISO, formatShortDate, todayISO } from '../../src/lib/dates';
import { formatMinor } from '../../src/lib/money';
import { computeSubscriptionTotals } from '../../src/lib/subscriptions';
import { useProfileStore } from '../../src/stores/profileStore';
import { useSubscriptionStore } from '../../src/stores/subscriptionStore';
import { SubscriptionDoc } from '../../src/types';

export default function SubscriptionsTabScreen() {
  const profile = useProfileStore((s) => s.profile);
  const subscriptions = useSubscriptionStore((s) => s.subscriptions);
  const currency = profile?.currency ?? 'INR';
  const today = todayISO();

  const totals = useMemo(() => computeSubscriptionTotals(subscriptions), [subscriptions]);

  const { dueSoon, activeOther, pausedOrCancelled } = useMemo(() => {
    const due: SubscriptionDoc[] = [];
    const active: SubscriptionDoc[] = [];
    const inactive: SubscriptionDoc[] = [];

    for (const sub of subscriptions) {
      if (sub.status !== 'active') {
        inactive.push(sub);
      } else {
        const diff = daysUntilISO(sub.nextRenewalDate, today);
        if (diff <= 7) {
          due.push(sub);
        } else {
          active.push(sub);
        }
      }
    }
    return { dueSoon: due, activeOther: active, pausedOrCancelled: inactive };
  }, [subscriptions, today]);

  const renderRow = (sub: SubscriptionDoc) => {
    const daysLeft = daysUntilISO(sub.nextRenewalDate, today);
    const isExpired = !sub.autoRenew && daysLeft < 0;
    const dateLabel = sub.autoRenew ? 'Renews' : isExpired ? 'Expired' : 'Expires';

    return (
      <Surface key={sub.id} style={styles.rowCard} elevation={1}>
        <Pressable
          style={styles.rowInner}
          onPress={() => router.push(`/subscription/${sub.id}`)}
        >
          <View style={styles.iconCircle}>
            <Icon source="repeat" size={20} color={APP_COLORS.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="bodyLarge" style={styles.bold}>
              {sub.name}
            </Text>
            <Text variant="bodySmall" style={styles.muted}>
              {dateLabel} {formatShortDate(sub.nextRenewalDate)}
              {sub.status === 'active'
                ? isExpired
                  ? ' · Expired'
                  : daysLeft === 0
                  ? ' · Today'
                  : ` · in ${daysLeft}d`
                : ` · ${sub.status}`}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text variant="bodyLarge" style={styles.bold}>
              {formatMinor(sub.amountMinor, currency)}
            </Text>
            <Text variant="labelSmall" style={styles.muted}>
              /{sub.cycle}
            </Text>
          </View>
        </Pressable>
      </Surface>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Text variant="titleLarge" style={styles.title}>
          Subscriptions
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <Card.Content style={styles.summaryRow}>
            <View style={{ flex: 1 }}>
              <Text variant="labelMedium" style={styles.muted}>
                Per month
              </Text>
              <Text variant="titleLarge" style={styles.bold}>
                {formatMinor(totals.monthlyTotalMinor, currency)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="labelMedium" style={styles.muted}>
                Per year
              </Text>
              <Text variant="titleLarge" style={styles.bold}>
                {formatMinor(totals.yearlyTotalMinor, currency)}
              </Text>
            </View>
            <Chip compact>{totals.activeCount} active</Chip>
          </Card.Content>
        </Card>

        {subscriptions.length === 0 ? (
          <Card style={styles.card}>
            <EmptyState
              icon="repeat"
              title="No subscriptions yet"
              subtitle="Track Netflix, Spotify, cloud storage, or any recurring plan."
            >
              <Button mode="contained" icon="plus" onPress={() => router.push('/subscription/add')}>
                Add subscription
              </Button>
            </EmptyState>
          </Card>
        ) : (
          <>
            {dueSoon.length > 0 && (
              <View style={styles.section}>
                <Text variant="labelLarge" style={styles.sectionTitle}>
                  Due in the next 7 days
                </Text>
                {dueSoon.map(renderRow)}
              </View>
            )}

            {activeOther.length > 0 && (
              <View style={styles.section}>
                <Text variant="labelLarge" style={styles.sectionTitle}>
                  Active
                </Text>
                {activeOther.map(renderRow)}
              </View>
            )}

            {pausedOrCancelled.length > 0 && (
              <View style={styles.section}>
                <Text variant="labelLarge" style={styles.sectionTitle}>
                  Paused / Cancelled
                </Text>
                {pausedOrCancelled.map(renderRow)}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <FAB
        icon="plus"
        color="#FFFFFF"
        style={styles.fab}
        onPress={() => router.push('/subscription/add')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: {
    fontWeight: '700',
    color: APP_COLORS.text,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 96,
  },
  card: {
    backgroundColor: APP_COLORS.surface,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    color: APP_COLORS.textMuted,
    fontWeight: '700',
  },
  rowCard: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: 12,
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: APP_COLORS.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bold: {
    fontWeight: '700',
    color: APP_COLORS.text,
  },
  muted: {
    color: APP_COLORS.textMuted,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    backgroundColor: APP_COLORS.primary,
  },
});

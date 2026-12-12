import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Icon, Surface, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '../../src/components/EmptyState';
import { APP_COLORS } from '../../src/constants/theme';
import { computeGroupBalances, getUserMemberId } from '../../src/lib/balances';
import { formatMinor } from '../../src/lib/money';
import { useAuthStore } from '../../src/stores/authStore';
import { useGroupStore } from '../../src/stores/groupStore';
import { useProfileStore } from '../../src/stores/profileStore';

export default function SplitsTabScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const groups = useGroupStore((s) => s.groups);
  const splitExpensesByGroup = useGroupStore((s) => s.splitExpensesByGroup);
  const settlementsByGroup = useGroupStore((s) => s.settlementsByGroup);

  const userCurrency = profile?.currency ?? 'INR';

  const groupSummaries = useMemo(() => {
    if (!user) return [];
    return groups.map((group) => {
      const expenses = splitExpensesByGroup[group.id] ?? [];
      const settlements = settlementsByGroup[group.id] ?? [];
      const balances = computeGroupBalances(group.members, expenses, settlements);
      const myMemberId = getUserMemberId(group, user.uid);
      const myBalance = myMemberId ? balances[myMemberId] ?? 0 : 0;
      return {
        group,
        myBalance,
      };
    });
  }, [groups, splitExpensesByGroup, settlementsByGroup, user]);

  const totalOwedToYou = useMemo(
    () =>
      groupSummaries.reduce(
        (sum, s) => (s.myBalance > 0 ? sum + s.myBalance : sum),
        0
      ),
    [groupSummaries]
  );

  const totalYouOwe = useMemo(
    () =>
      groupSummaries.reduce(
        (sum, s) => (s.myBalance < 0 ? sum + Math.abs(s.myBalance) : sum),
        0
      ),
    [groupSummaries]
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Text variant="titleLarge" style={styles.title}>
          Splits
        </Text>
        <View style={styles.headerBtns}>
          <Button mode="outlined" compact icon="account-plus" onPress={() => router.push('/friend/new')}>
            Add friend
          </Button>
          <Button mode="contained" compact icon="account-group" onPress={() => router.push('/group/new')}>
            New group
          </Button>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.summaryRow}>
          <Card style={[styles.summaryCard, { flex: 1 }]}>
            <Card.Content>
              <Text variant="labelMedium" style={styles.muted}>
                You are owed
              </Text>
              <Text variant="titleLarge" style={{ color: APP_COLORS.success, fontWeight: '700' }}>
                {formatMinor(totalOwedToYou, userCurrency)}
              </Text>
            </Card.Content>
          </Card>
          <Card style={[styles.summaryCard, { flex: 1 }]}>
            <Card.Content>
              <Text variant="labelMedium" style={styles.muted}>
                You owe
              </Text>
              <Text variant="titleLarge" style={{ color: APP_COLORS.danger, fontWeight: '700' }}>
                {formatMinor(totalYouOwe, userCurrency)}
              </Text>
            </Card.Content>
          </Card>
        </View>

        {groupSummaries.length === 0 ? (
          <Card style={styles.card}>
            <EmptyState
              icon="account-group-outline"
              title="No groups or friends yet"
              subtitle="Create a group for a trip or add a friend for 1-to-1 bill splitting."
            >
              <Button mode="contained" onPress={() => router.push('/group/new')}>
                New group
              </Button>
              <Button mode="outlined" onPress={() => router.push('/friend/new')}>
                Add friend
              </Button>
            </EmptyState>
          </Card>
        ) : (
          groupSummaries.map(({ group, myBalance }) => {
            const memberCount = Object.keys(group.members).length;
            let statusText = 'Settled up';
            let statusColor = APP_COLORS.textMuted;
            if (myBalance > 0) {
              statusText = `Owes you ${formatMinor(myBalance, group.currency)}`;
              statusColor = APP_COLORS.success;
            } else if (myBalance < 0) {
              statusText = `You owe ${formatMinor(Math.abs(myBalance), group.currency)}`;
              statusColor = APP_COLORS.danger;
            }

            return (
              <Surface key={group.id} style={styles.groupCard} elevation={1}>
                <Pressable
                  style={styles.groupRow}
                  onPress={() => router.push(`/group/${group.id}`)}
                >
                  <View style={styles.iconCircle}>
                    <Icon
                      source={group.type === 'direct' ? 'account' : 'account-group'}
                      size={22}
                      color={APP_COLORS.primary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text variant="titleMedium" style={styles.bold} numberOfLines={1}>
                        {group.name}
                      </Text>
                      <Chip compact style={{ height: 24 }}>
                        {group.type === 'direct' ? 'Friend' : `${memberCount} members`}
                      </Chip>
                    </View>
                    <Text variant="bodyMedium" style={{ color: statusColor, fontWeight: '600' }}>
                      {statusText}
                    </Text>
                  </View>
                  <Icon source="chevron-right" size={22} color={APP_COLORS.textMuted} />
                </Pressable>
              </Surface>
            );
          })
        )}
      </ScrollView>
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
  headerBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  content: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  summaryCard: {
    backgroundColor: APP_COLORS.surface,
  },
  card: {
    backgroundColor: APP_COLORS.surface,
  },
  muted: {
    color: APP_COLORS.textMuted,
  },
  bold: {
    fontWeight: '700',
    color: APP_COLORS.text,
  },
  groupCard: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: 12,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: APP_COLORS.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
});

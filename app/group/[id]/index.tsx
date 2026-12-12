import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Button, Card, Icon, IconButton, Text } from 'react-native-paper';
import { EmptyState } from '../../../src/components/EmptyState';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { getCategoryInfo } from '../../../src/constants/categories';
import { APP_COLORS } from '../../../src/constants/theme';
import { computeGroupBalances, getUserMemberId, simplifyDebts } from '../../../src/lib/balances';
import { formatDisplayDate } from '../../../src/lib/dates';
import { formatMinor } from '../../../src/lib/money';
import { deleteGroup, deleteSettlement, deleteSplitExpense } from '../../../src/services/groups';
import { useAuthStore } from '../../../src/stores/authStore';
import { useGroupStore } from '../../../src/stores/groupStore';

export default function GroupDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const group = useGroupStore((s) => s.groups.find((g) => g.id === id));
  const splitExpenses = useGroupStore((s) => (id ? s.splitExpensesByGroup[id] ?? [] : []));
  const settlements = useGroupStore((s) => (id ? s.settlementsByGroup[id] ?? [] : []));

  const balances = useMemo(() => {
    if (!group) return {};
    return computeGroupBalances(group.members, splitExpenses, settlements);
  }, [group, splitExpenses, settlements]);

  const simplified = useMemo(() => simplifyDebts(balances), [balances]);

  if (!group || !user) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Group" />
        <View style={{ padding: 24 }}>
          <Text>Group not found.</Text>
        </View>
      </View>
    );
  }

  const myMemberId = getUserMemberId(group, user.uid);
  const isCreator = group.createdBy === user.uid;

  const memberName = (memberId: string) => {
    if (memberId === myMemberId) return 'You';
    return group.members[memberId]?.name ?? 'Member';
  };

  const handleDeleteGroup = () => {
    Alert.alert(
      'Delete group',
      'This will delete the group and all its expenses and settlements. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteGroup(group.id);
            router.replace('/(tabs)/splits');
          },
        },
      ]
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={group.name}
        right={
          <>
            <Appbar.Action
              icon="account-multiple"
              onPress={() => router.push(`/group/${group.id}/members`)}
            />
            {isCreator ? (
              <Appbar.Action icon="delete-outline" onPress={handleDeleteGroup} />
            ) : null}
          </>
        }
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.actionRow}>
          <Button
            mode="contained"
            icon="plus"
            style={{ flex: 1 }}
            onPress={() => router.push(`/group/${group.id}/add-expense`)}
          >
            Add expense
          </Button>
          <Button
            mode="outlined"
            icon="handshake-outline"
            style={{ flex: 1 }}
            onPress={() => router.push(`/group/${group.id}/settle`)}
          >
            Settle up
          </Button>
        </View>

        <Card style={styles.card}>
          <Card.Title title="Simplified balances" />
          <Card.Content style={{ gap: 8 }}>
            {simplified.length === 0 ? (
              <Text variant="bodyMedium" style={{ color: APP_COLORS.success, fontWeight: '600' }}>
                All settled up!
              </Text>
            ) : (
              simplified.map((debt, idx) => (
                <View key={idx} style={styles.debtRow}>
                  <Text variant="bodyMedium" style={{ flex: 1 }}>
                    <Text style={styles.bold}>{memberName(debt.fromMemberId)}</Text> owes{' '}
                    <Text style={styles.bold}>{memberName(debt.toMemberId)}</Text>{' '}
                    <Text style={{ fontWeight: '700', color: APP_COLORS.primary }}>
                      {formatMinor(debt.amountMinor, group.currency)}
                    </Text>
                  </Text>
                  <Button
                    compact
                    mode="text"
                    onPress={() =>
                      router.push({
                        pathname: `/group/${group.id}/settle`,
                        params: {
                          from: debt.fromMemberId,
                          to: debt.toMemberId,
                          amountMinor: String(debt.amountMinor),
                        },
                      })
                    }
                  >
                    Settle
                  </Button>
                </View>
              ))
            )}
          </Card.Content>
        </Card>

        <Card style={styles.card}>
          <Card.Title title={`Expenses (${splitExpenses.length})`} />
          <Card.Content style={{ gap: 8 }}>
            {splitExpenses.length === 0 ? (
              <EmptyState
                icon="receipt-text-outline"
                title="No split expenses"
                subtitle="Tap Add expense to split a bill."
              />
            ) : (
              splitExpenses.map((exp) => {
                const cat = getCategoryInfo(exp.category);
                const mySplit = myMemberId
                  ? exp.splits.find((s) => s.memberId === myMemberId)?.shareMinor ?? 0
                  : 0;
                return (
                  <Pressable
                    key={exp.id}
                    style={styles.txRow}
                    onPress={() =>
                      router.push({
                        pathname: `/group/${group.id}/add-expense`,
                        params: { expenseId: exp.id },
                      })
                    }
                  >
                    <View style={[styles.catBadge, { backgroundColor: `${cat.color}20` }]}>
                      <Icon source={cat.icon} size={20} color={cat.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyMedium" style={styles.bold}>
                        {exp.description}
                      </Text>
                      <Text variant="bodySmall" style={styles.muted}>
                        {formatDisplayDate(exp.date)} · Paid by {memberName(exp.paidBy)}
                      </Text>
                      {mySplit > 0 ? (
                        <Text variant="labelSmall" style={{ color: APP_COLORS.primary }}>
                          Your share: {formatMinor(mySplit, group.currency)}
                        </Text>
                      ) : null}
                    </View>
                    <Text variant="bodyMedium" style={styles.bold}>
                      {formatMinor(exp.totalMinor, group.currency)}
                    </Text>
                    <IconButton
                      icon="delete-outline"
                      size={18}
                      onPress={() =>
                        Alert.alert('Delete split expense', 'Delete this expense?', [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => deleteSplitExpense(group.id, exp.id),
                          },
                        ])
                      }
                    />
                  </Pressable>
                );
              })
            )}
          </Card.Content>
        </Card>

        {settlements.length > 0 && (
          <Card style={styles.card}>
            <Card.Title title={`Settlements (${settlements.length})`} />
            <Card.Content style={{ gap: 8 }}>
              {settlements.map((s) => (
                <View key={s.id} style={styles.txRow}>
                  <Icon source="handshake-outline" size={20} color={APP_COLORS.success} />
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyMedium">
                      {memberName(s.fromMemberId)} paid {memberName(s.toMemberId)}
                    </Text>
                    <Text variant="bodySmall" style={styles.muted}>
                      {formatDisplayDate(s.date)}
                      {s.note ? ` · ${s.note}` : ''}
                    </Text>
                  </View>
                  <Text variant="bodyMedium" style={styles.bold}>
                    {formatMinor(s.amountMinor, group.currency)}
                  </Text>
                  <IconButton
                    icon="delete-outline"
                    size={18}
                    onPress={() => deleteSettlement(group.id, s.id)}
                  />
                </View>
              ))}
            </Card.Content>
          </Card>
        )}
      </ScrollView>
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
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  card: {
    backgroundColor: APP_COLORS.surface,
  },
  debtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  catBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bold: {
    fontWeight: '600',
    color: APP_COLORS.text,
  },
  muted: {
    color: APP_COLORS.textMuted,
  },
});

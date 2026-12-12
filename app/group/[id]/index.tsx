import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowRight,
  CircleCheck,
  HandCoins,
  Plus,
  ReceiptText,
  Trash2,
  Users,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { EmptyState } from '../../../src/components/EmptyState';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import {
  FadeIn,
  IconButton,
  IconTile,
  PremiumButton,
  SectionLabel,
  SpotlightCard,
  UserAvatar,
} from '../../../src/components/ui';
import { CategoryIcon, getCategoryInfo } from '../../../src/constants/categories';
import { APP_COLORS } from '../../../src/constants/theme';
import { computeGroupBalances, getUserMemberId, simplifyDebts } from '../../../src/lib/balances';
import { formatDisplayDate } from '../../../src/lib/dates';
import { formatMinor } from '../../../src/lib/money';
import { deleteGroup, deleteSettlement, deleteSplitExpense } from '../../../src/services/groups';
import { useAuthStore } from '../../../src/stores/authStore';
import { useGroupStore } from '../../../src/stores/groupStore';
import { SettlementDoc, SplitExpenseDoc } from '../../../src/types';
import { userMessage } from '../../../src/lib/userError';

// Stable fallbacks: returning a fresh `[]` from a zustand selector re-renders forever.
const EMPTY_EXPENSES: SplitExpenseDoc[] = [];
const EMPTY_SETTLEMENTS: SettlementDoc[] = [];

type TimelineItem =
  | { kind: 'expense'; date: string; key: string; expense: SplitExpenseDoc }
  | { kind: 'settlement'; date: string; key: string; settlement: SettlementDoc };

export default function GroupDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const groupsLoading = useGroupStore((s) => s.loading);
  const group = useGroupStore((s) => s.groups.find((g) => g.id === id));
  const splitExpenses = useGroupStore((s) =>
    id ? s.splitExpensesByGroup[id] ?? EMPTY_EXPENSES : EMPTY_EXPENSES
  );
  const settlements = useGroupStore((s) =>
    id ? s.settlementsByGroup[id] ?? EMPTY_SETTLEMENTS : EMPTY_SETTLEMENTS
  );
  const [deleting, setDeleting] = useState(false);

  const balances = useMemo(() => {
    if (!group) return {} as Record<string, number>;
    return computeGroupBalances(group.members, splitExpenses, settlements);
  }, [group, splitExpenses, settlements]);

  const simplified = useMemo(() => simplifyDebts(balances), [balances]);

  const timeline = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [
      ...splitExpenses.map((e) => ({ kind: 'expense' as const, date: e.date, key: `e_${e.id}`, expense: e })),
      ...settlements.map((s) => ({ kind: 'settlement' as const, date: s.date, key: `s_${s.id}`, settlement: s })),
    ];
    return items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [splitExpenses, settlements]);

  if (!group || !user) {
    const stillLoading = deleting || (groupsLoading && !group);
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Group" />
        {stillLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={APP_COLORS.textMuted} />
          </View>
        ) : (
          <EmptyState
            icon={<Users size={24} color={APP_COLORS.textMuted} strokeWidth={2} />}
            title="Group not found"
            subtitle="It may have been deleted, or you're no longer a member."
          >
            <PremiumButton
              title="Back to splits"
              variant="secondary"
              compact
              onPress={() => router.replace('/(tabs)/splits')}
            />
          </EmptyState>
        )}
      </View>
    );
  }

  const myMemberId = getUserMemberId(group, user.uid);
  const isCreator = group.createdBy === user.uid;
  const isDirect = group.type === 'direct';
  const currency = group.currency;
  const myBalance = myMemberId ? balances[myMemberId] ?? 0 : 0;
  const memberIds = Object.keys(group.members);

  const memberName = (memberId: string) => {
    if (memberId === myMemberId) return 'You';
    return group.members[memberId]?.name ?? 'Former member';
  };
  const avatarName = (memberId: string) => group.members[memberId]?.name ?? '?';

  const groupSpend = splitExpenses.reduce((s, e) => s + e.totalMinor, 0);
  const myShareTotal = myMemberId
    ? splitExpenses.reduce(
        (s, e) => s + (e.splits.find((x) => x.memberId === myMemberId)?.shareMinor ?? 0),
        0
      )
    : 0;

  const balanceColor =
    myBalance > 0 ? APP_COLORS.success : myBalance < 0 ? APP_COLORS.danger : APP_COLORS.text;
  const balanceCaption =
    myBalance > 0
      ? isDirect
        ? `${group.name} owes you`
        : 'You are owed in total'
      : myBalance < 0
      ? isDirect
        ? `You owe ${group.name}`
        : 'You owe in total'
      : 'You are all settled up';

  const goSettle = (params?: { from: string; to: string; amountMinor: number }) =>
    router.push({
      pathname: '/group/[id]/settle',
      params: params
        ? { id: group.id, from: params.from, to: params.to, amountMinor: String(params.amountMinor) }
        : { id: group.id },
    });

  const handleDeleteGroup = () => {
    Alert.alert(
      `Delete ${isDirect ? 'friend' : 'group'}?`,
      'All expenses and settlements in it will be permanently deleted for everyone. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteGroup(group.id);
              if (router.canGoBack()) router.back();
              else router.replace('/(tabs)/splits');
            } catch (err) {
              setDeleting(false);
              Alert.alert('Couldn’t delete', userMessage(err, 'Please try again.'));
            }
          },
        },
      ]
    );
  };

  const confirmDeleteExpense = (exp: SplitExpenseDoc) => {
    Alert.alert('Delete expense?', `“${exp.description}” will be removed for everyone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteSplitExpense(group.id, exp.id).catch((err: unknown) =>
            Alert.alert('Couldn’t delete', userMessage(err, 'Please try again.'))
          );
        },
      },
    ]);
  };

  const confirmDeleteSettlement = (s: SettlementDoc) => {
    Alert.alert(
      'Delete settlement?',
      `${memberName(s.fromMemberId)} → ${memberName(s.toMemberId)} · ${formatMinor(s.amountMinor, currency)}. Balances will be recalculated.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteSettlement(group.id, s.id).catch((err: unknown) =>
              Alert.alert('Couldn’t delete', userMessage(err, 'Please try again.'))
            );
          },
        },
      ]
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={group.name}
        subtitle={isDirect ? `Friend · ${currency}` : `${memberIds.length} members · ${currency}`}
        right={
          <>
            <IconButton
              accessibilityLabel="Members"
              onPress={() => router.push({ pathname: '/group/[id]/members', params: { id: group.id } })}
              size={36}
            >
              <Users size={17} color={APP_COLORS.text} strokeWidth={2} />
            </IconButton>
            {isCreator ? (
              <IconButton accessibilityLabel="Delete group" onPress={handleDeleteGroup} size={36}>
                <Trash2 size={17} color={APP_COLORS.danger} strokeWidth={2} />
              </IconButton>
            ) : null}
          </>
        }
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Hero balance */}
        <FadeIn index={0}>
          <SpotlightCard glow innerStyle={styles.hero}>
            <Text style={styles.overline}>YOUR BALANCE</Text>
            <Text style={[styles.heroAmount, { color: balanceColor }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatMinor(myBalance, currency, { showSign: myBalance !== 0 })}
            </Text>
            <Text style={styles.heroCaption} numberOfLines={1}>
              {balanceCaption}
            </Text>

            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>Group spend</Text>
                <Text style={styles.statValue}>{formatMinor(groupSpend, currency, { compact: true })}</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.stat}>
                <Text style={styles.statLabel}>Your share</Text>
                <Text style={styles.statValue}>{formatMinor(myShareTotal, currency, { compact: true })}</Text>
              </View>
            </View>

            <View style={styles.actions}>
              <PremiumButton
                title="Add expense"
                style={{ flex: 1 }}
                icon={<Plus size={16} color="#09090B" strokeWidth={2.4} />}
                onPress={() =>
                  router.push({ pathname: '/group/[id]/add-expense', params: { id: group.id } })
                }
              />
              <PremiumButton
                title="Settle up"
                variant="secondary"
                style={{ flex: 1 }}
                icon={<HandCoins size={16} color={APP_COLORS.text} strokeWidth={2} />}
                onPress={() => goSettle()}
              />
            </View>
          </SpotlightCard>
        </FadeIn>

        {/* Members */}
        {!isDirect ? (
          <FadeIn index={1} style={{ gap: 8 }}>
            <View style={styles.sectionHead}>
              <SectionLabel>Members</SectionLabel>
              <Pressable
                hitSlop={8}
                onPress={() => router.push({ pathname: '/group/[id]/members', params: { id: group.id } })}
              >
                <Text style={styles.link}>Manage</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {memberIds.map((mid) => {
                const bal = balances[mid] ?? 0;
                return (
                  <View key={mid} style={styles.chip}>
                    <UserAvatar name={avatarName(mid)} size={22} />
                    <Text style={styles.chipName} numberOfLines={1}>
                      {mid === myMemberId ? 'You' : avatarName(mid).split(' ')[0]}
                    </Text>
                    <Text
                      style={[
                        styles.chipAmount,
                        {
                          color:
                            bal > 0 ? APP_COLORS.success : bal < 0 ? APP_COLORS.danger : APP_COLORS.textMuted,
                        },
                      ]}
                    >
                      {bal === 0 ? '—' : formatMinor(bal, currency, { compact: true, showSign: true })}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          </FadeIn>
        ) : null}

        {/* Who owes whom */}
        <FadeIn index={2} style={{ gap: 8 }}>
          <SectionLabel>Who owes whom</SectionLabel>
          <View style={styles.card}>
            {simplified.length === 0 ? (
              <View style={styles.settledRow}>
                <IconTile color={APP_COLORS.success} size={34}>
                  <CircleCheck size={17} color={APP_COLORS.success} strokeWidth={2} />
                </IconTile>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>Everyone’s square</Text>
                  <Text style={styles.rowSub}>No outstanding balances in this {isDirect ? 'split' : 'group'}.</Text>
                </View>
              </View>
            ) : (
              simplified.map((debt, idx) => {
                const involvesMe = debt.fromMemberId === myMemberId || debt.toMemberId === myMemberId;
                const amtColor =
                  debt.toMemberId === myMemberId
                    ? APP_COLORS.success
                    : debt.fromMemberId === myMemberId
                    ? APP_COLORS.danger
                    : APP_COLORS.text;
                return (
                  <View
                    key={`${debt.fromMemberId}_${debt.toMemberId}`}
                    style={[styles.debtRow, idx < simplified.length - 1 ? styles.divider : null]}
                  >
                    <View style={styles.debtAvatars}>
                      <UserAvatar name={avatarName(debt.fromMemberId)} size={28} />
                      <ArrowRight size={13} color={APP_COLORS.textMuted} strokeWidth={2.2} />
                      <UserAvatar name={avatarName(debt.toMemberId)} size={28} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {memberName(debt.fromMemberId)}
                        <Text style={styles.muted}>
                          {debt.fromMemberId === myMemberId ? ' owe ' : ' owes '}
                        </Text>
                        {memberName(debt.toMemberId)}
                      </Text>
                      <Text style={[styles.debtAmount, { color: amtColor }]}>
                        {formatMinor(debt.amountMinor, currency)}
                      </Text>
                    </View>
                    <PremiumButton
                      title="Settle"
                      compact
                      variant={involvesMe ? 'emerald' : 'secondary'}
                      onPress={() =>
                        goSettle({
                          from: debt.fromMemberId,
                          to: debt.toMemberId,
                          amountMinor: debt.amountMinor,
                        })
                      }
                    />
                  </View>
                );
              })
            )}
          </View>
        </FadeIn>

        {/* Activity */}
        <FadeIn index={3} style={{ gap: 8 }}>
          <View style={styles.sectionHead}>
            <SectionLabel>Activity</SectionLabel>
            {timeline.length > 0 ? (
              <Text style={styles.hint}>Hold a row to delete</Text>
            ) : null}
          </View>
          <View style={styles.card}>
            {timeline.length === 0 ? (
              <EmptyState
                icon={<ReceiptText size={24} color={APP_COLORS.primary} strokeWidth={2} />}
                title="No expenses yet"
                subtitle="Add the first bill and we’ll work out who owes what."
              />
            ) : (
              timeline.map((item, idx) => {
                const last = idx === timeline.length - 1;
                if (item.kind === 'expense') {
                  const exp = item.expense;
                  const cat = getCategoryInfo(exp.category);
                  const myShare = myMemberId
                    ? exp.splits.find((s) => s.memberId === myMemberId)?.shareMinor ?? 0
                    : 0;
                  const iPaid = exp.paidBy === myMemberId;
                  const lent = iPaid ? exp.totalMinor - myShare : 0;
                  let impactText = 'not involved';
                  let impactColor: string = APP_COLORS.textMuted;
                  if (iPaid && lent > 0) {
                    impactText = `you lent ${formatMinor(lent, currency, { compact: true })}`;
                    impactColor = APP_COLORS.success;
                  } else if (!iPaid && myShare > 0) {
                    impactText = `you owe ${formatMinor(myShare, currency, { compact: true })}`;
                    impactColor = APP_COLORS.danger;
                  } else if (iPaid) {
                    impactText = 'just you';
                  }
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() =>
                        router.push({
                          pathname: '/group/[id]/add-expense',
                          params: { id: group.id, expenseId: exp.id },
                        })
                      }
                      onLongPress={() => confirmDeleteExpense(exp)}
                      style={({ pressed }) => [
                        styles.txRow,
                        !last ? styles.divider : null,
                        pressed ? styles.pressed : null,
                      ]}
                    >
                      <IconTile color={cat.color} size={36}>
                        <CategoryIcon category={exp.category} size={17} color={cat.color} />
                      </IconTile>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                          {exp.description}
                        </Text>
                        <Text style={styles.rowSub} numberOfLines={1}>
                          {memberName(exp.paidBy)} paid · {formatDisplayDate(exp.date)}
                        </Text>
                      </View>
                      <View style={styles.txRight}>
                        <Text style={styles.txAmount}>{formatMinor(exp.totalMinor, currency, { compact: true })}</Text>
                        <Text style={[styles.txImpact, { color: impactColor }]} numberOfLines={1}>
                          {impactText}
                        </Text>
                      </View>
                    </Pressable>
                  );
                }
                const s = item.settlement;
                return (
                  <Pressable
                    key={item.key}
                    onLongPress={() => confirmDeleteSettlement(s)}
                    style={({ pressed }) => [
                      styles.txRow,
                      !last ? styles.divider : null,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    <IconTile color={APP_COLORS.success} size={36}>
                      <HandCoins size={17} color={APP_COLORS.success} strokeWidth={2} />
                    </IconTile>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {memberName(s.fromMemberId)} paid {memberName(s.toMemberId)}
                      </Text>
                      <Text style={styles.rowSub} numberOfLines={1}>
                        Settlement · {formatDisplayDate(s.date)}
                        {s.note ? ` · ${s.note}` : ''}
                      </Text>
                    </View>
                    <View style={styles.txRight}>
                      <Text style={[styles.txAmount, { color: APP_COLORS.success }]}>
                        {formatMinor(s.amountMinor, currency, { compact: true })}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </View>
        </FadeIn>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, gap: 22, paddingBottom: 48 },

  hero: { padding: 18, gap: 4 },
  overline: { fontSize: 11, fontWeight: '700', letterSpacing: 0.9, color: APP_COLORS.textMuted },
  heroAmount: {
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -1.2,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  heroCaption: { fontSize: 13, color: APP_COLORS.textMuted },
  statsRow: {
    flexDirection: 'row',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.borderSubtle,
  },
  stat: { flex: 1, gap: 3 },
  statDivider: { width: 1, backgroundColor: APP_COLORS.borderSubtle, marginHorizontal: 14 },
  statLabel: { fontSize: 12, color: APP_COLORS.textMuted },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    color: APP_COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },

  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  link: { fontSize: 13, fontWeight: '600', color: APP_COLORS.primaryLight, marginBottom: 8 },
  hint: { fontSize: 11, color: APP_COLORS.textMuted, marginBottom: 8 },

  chips: { gap: 8, paddingRight: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 4,
    paddingRight: 11,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  chipName: { fontSize: 13, fontWeight: '600', color: APP_COLORS.text, maxWidth: 90 },
  chipAmount: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },

  card: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    overflow: 'hidden',
  },
  divider: { borderBottomWidth: 1, borderBottomColor: APP_COLORS.borderSubtle },
  pressed: { backgroundColor: APP_COLORS.surfaceElevated },
  settledRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  debtRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  debtAvatars: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  debtAmount: { fontSize: 14, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] },
  rowTitle: { fontSize: 14.5, fontWeight: '600', color: APP_COLORS.text, letterSpacing: -0.1 },
  rowSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
  muted: { color: APP_COLORS.textMuted, fontWeight: '500' },

  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  txRight: { alignItems: 'flex-end', maxWidth: 130 },
  txAmount: { fontSize: 14.5, fontWeight: '700', color: APP_COLORS.text, fontVariant: ['tabular-nums'] },
  txImpact: { fontSize: 11, fontWeight: '500', marginTop: 2 },
});

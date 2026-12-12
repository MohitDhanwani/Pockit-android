import { router } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  HandCoins,
  UserRoundPlus,
  UsersRound,
} from 'lucide-react-native';
import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '../../src/components/EmptyState';
import {
  AvatarStack,
  FadeIn,
  IconButton,
  PremiumButton,
  SectionLabel,
  SpotlightCard,
  TabHeader,
  UserAvatar,
} from '../../src/components/ui';
import { APP_COLORS } from '../../src/constants/theme';
import { computeGroupBalances, getUserMemberId } from '../../src/lib/balances';
import { formatMinor } from '../../src/lib/money';
import { useAuthStore } from '../../src/stores/authStore';
import { useGroupStore } from '../../src/stores/groupStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { GroupDoc } from '../../src/types';

interface GroupSummary {
  group: GroupDoc;
  myBalance: number;
  otherNames: string[];
}

interface CurrencyTotals {
  owed: number;
  owe: number;
}

export default function SplitsTabScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const groups = useGroupStore((s) => s.groups);
  const loading = useGroupStore((s) => s.loading);
  const splitExpensesByGroup = useGroupStore((s) => s.splitExpensesByGroup);
  const settlementsByGroup = useGroupStore((s) => s.settlementsByGroup);

  const userCurrency = profile?.currency ?? 'INR';

  const summaries = useMemo<GroupSummary[]>(() => {
    if (!user) return [];
    return groups
      .map((group) => {
        const expenses = splitExpensesByGroup[group.id] ?? [];
        const settlements = settlementsByGroup[group.id] ?? [];
        const balances = computeGroupBalances(group.members, expenses, settlements);
        const myMemberId = getUserMemberId(group, user.uid);
        const myBalance = myMemberId ? balances[myMemberId] ?? 0 : 0;
        const otherNames = Object.entries(group.members)
          .filter(([mid]) => mid !== myMemberId)
          .map(([, m]) => m.name);
        return { group, myBalance, otherNames };
      })
      .sort((a, b) => {
        // Open balances first, then alphabetical.
        const aOpen = a.myBalance !== 0 ? 0 : 1;
        const bOpen = b.myBalance !== 0 ? 0 : 1;
        if (aOpen !== bOpen) return aOpen - bOpen;
        return a.group.name.localeCompare(b.group.name);
      });
  }, [groups, splitExpensesByGroup, settlementsByGroup, user]);

  // Balances are aggregated per currency — groups in different currencies must never be summed.
  const totalsByCurrency = useMemo(() => {
    const map = new Map<string, CurrencyTotals>();
    for (const s of summaries) {
      const cur = s.group.currency || userCurrency;
      const t = map.get(cur) ?? { owed: 0, owe: 0 };
      if (s.myBalance > 0) t.owed += s.myBalance;
      else if (s.myBalance < 0) t.owe += -s.myBalance;
      map.set(cur, t);
    }
    return map;
  }, [summaries, userCurrency]);

  const primary = totalsByCurrency.get(userCurrency) ?? { owed: 0, owe: 0 };
  const otherCurrencies = Array.from(totalsByCurrency.entries()).filter(
    ([cur, t]) => cur !== userCurrency && (t.owed > 0 || t.owe > 0)
  );
  const net = primary.owed - primary.owe;
  const ratioTotal = primary.owed + primary.owe;
  const owedRatio = ratioTotal > 0 ? primary.owed / ratioTotal : 0;

  const groupList = summaries.filter((s) => s.group.type !== 'direct');
  const friendList = summaries.filter((s) => s.group.type === 'direct');

  const netColor =
    net > 0 ? APP_COLORS.success : net < 0 ? APP_COLORS.danger : APP_COLORS.text;
  const netCaption =
    net > 0 ? 'Overall, you are owed' : net < 0 ? 'Overall, you owe' : 'You are all settled up';

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader
        overline="Shared"
        title="Splits"
        right={
          <>
            <IconButton accessibilityLabel="Add friend" onPress={() => router.push('/friend/new')}>
              <UserRoundPlus size={18} color={APP_COLORS.text} strokeWidth={2} />
            </IconButton>
            <IconButton
              accessibilityLabel="New group"
              variant="light"
              onPress={() => router.push('/group/new')}
            >
              <UsersRound size={18} color="#09090B" strokeWidth={2.2} />
            </IconButton>
          </>
        }
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading && summaries.length === 0 ? (
          <View style={styles.loading}>
            <ActivityIndicator color={APP_COLORS.textMuted} />
          </View>
        ) : summaries.length === 0 ? (
          <FadeIn>
            <SpotlightCard glow>
              <EmptyState
                icon={<HandCoins size={26} color={APP_COLORS.primary} strokeWidth={2} />}
                title="Nothing to split yet"
                subtitle="Start a group for a trip or flat, or add a friend to split bills one-on-one."
              >
                <PremiumButton
                  title="New group"
                  compact
                  icon={<UsersRound size={15} color="#09090B" strokeWidth={2.2} />}
                  onPress={() => router.push('/group/new')}
                />
                <PremiumButton
                  title="Add friend"
                  variant="secondary"
                  compact
                  icon={<UserRoundPlus size={15} color={APP_COLORS.text} strokeWidth={2} />}
                  onPress={() => router.push('/friend/new')}
                />
              </EmptyState>
            </SpotlightCard>
          </FadeIn>
        ) : (
          <>
            <FadeIn index={0}>
              <SpotlightCard glow innerStyle={styles.heroInner}>
                <View style={styles.heroTop}>
                  <Text style={styles.overline}>NET BALANCE</Text>
                  <View style={styles.currencyTag}>
                    <Text style={styles.currencyTagText}>{userCurrency}</Text>
                  </View>
                </View>
                <Text style={[styles.heroAmount, { color: netColor }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatMinor(net, userCurrency, { showSign: net !== 0 })}
                </Text>
                <Text style={styles.heroCaption}>{netCaption}</Text>

                <View style={styles.ratioTrack}>
                  {ratioTotal > 0 ? (
                    <>
                      <View style={[styles.ratioSeg, { flex: owedRatio, backgroundColor: APP_COLORS.success }]} />
                      <View
                        style={[styles.ratioSeg, { flex: 1 - owedRatio, backgroundColor: APP_COLORS.danger }]}
                      />
                    </>
                  ) : null}
                </View>

                <View style={styles.splitRow}>
                  <View style={styles.splitCell}>
                    <View style={styles.splitLabelRow}>
                      <ArrowDownLeft size={13} color={APP_COLORS.success} strokeWidth={2.2} />
                      <Text style={styles.splitLabel}>Owed to you</Text>
                    </View>
                    <Text style={[styles.splitValue, { color: primary.owed > 0 ? APP_COLORS.success : APP_COLORS.textMuted }]}>
                      {formatMinor(primary.owed, userCurrency, { compact: true })}
                    </Text>
                  </View>
                  <View style={styles.splitDivider} />
                  <View style={styles.splitCell}>
                    <View style={styles.splitLabelRow}>
                      <ArrowUpRight size={13} color={APP_COLORS.danger} strokeWidth={2.2} />
                      <Text style={styles.splitLabel}>You owe</Text>
                    </View>
                    <Text style={[styles.splitValue, { color: primary.owe > 0 ? APP_COLORS.danger : APP_COLORS.textMuted }]}>
                      {formatMinor(primary.owe, userCurrency, { compact: true })}
                    </Text>
                  </View>
                </View>

                {otherCurrencies.length > 0 ? (
                  <View style={styles.otherCur}>
                    {otherCurrencies.map(([cur, t]) => (
                      <Text key={cur} style={styles.otherCurText}>
                        <Text style={styles.otherCurCode}>{cur}</Text>
                        {t.owed > 0 ? (
                          <Text style={{ color: APP_COLORS.success }}>
                            {'  '}+{formatMinor(t.owed, cur, { compact: true })}
                          </Text>
                        ) : null}
                        {t.owe > 0 ? (
                          <Text style={{ color: APP_COLORS.danger }}>
                            {'  '}-{formatMinor(t.owe, cur, { compact: true })}
                          </Text>
                        ) : null}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </SpotlightCard>
            </FadeIn>

            {groupList.length > 0 ? (
              <FadeIn index={1}>
                <SectionLabel>{`Groups · ${groupList.length}`}</SectionLabel>
                <View style={styles.list}>
                  {groupList.map((s, i) => (
                    <GroupRow key={s.group.id} summary={s} last={i === groupList.length - 1} />
                  ))}
                </View>
              </FadeIn>
            ) : null}

            {friendList.length > 0 ? (
              <FadeIn index={2}>
                <SectionLabel>{`Friends · ${friendList.length}`}</SectionLabel>
                <View style={styles.list}>
                  {friendList.map((s, i) => (
                    <GroupRow key={s.group.id} summary={s} last={i === friendList.length - 1} />
                  ))}
                </View>
              </FadeIn>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function GroupRow({ summary, last }: { summary: GroupSummary; last: boolean }) {
  const { group, myBalance, otherNames } = summary;
  const isDirect = group.type === 'direct';
  const memberCount = Object.keys(group.members).length;

  const amountColor =
    myBalance > 0 ? APP_COLORS.success : myBalance < 0 ? APP_COLORS.danger : APP_COLORS.textMuted;
  const statusLabel =
    myBalance > 0 ? (isDirect ? 'owes you' : 'you are owed') : myBalance < 0 ? 'you owe' : 'settled';

  return (
    <Pressable
      onPress={() => router.push(`/group/${group.id}`)}
      style={({ pressed }) => [
        styles.row,
        !last ? styles.rowDivider : null,
        pressed ? styles.rowPressed : null,
      ]}
    >
      {isDirect ? (
        <UserAvatar name={otherNames[0] ?? group.name} size={38} />
      ) : (
        <View style={styles.stackWrap}>
          <AvatarStack names={otherNames.length > 0 ? otherNames : [group.name]} size={24} />
        </View>
      )}

      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {group.name}
        </Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {isDirect ? 'Friend' : `${memberCount} members`}
          {group.currency ? ` · ${group.currency}` : ''}
        </Text>
      </View>

      <View style={styles.rowRight}>
        {myBalance !== 0 ? (
          <Text style={[styles.rowAmount, { color: amountColor }]} numberOfLines={1}>
            {formatMinor(Math.abs(myBalance), group.currency, { compact: true })}
          </Text>
        ) : null}
        <Text style={[styles.rowStatus, myBalance === 0 ? { color: APP_COLORS.textMuted } : null]}>
          {statusLabel}
        </Text>
      </View>
      <ChevronRight size={16} color={APP_COLORS.textMuted} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 22 },
  loading: { paddingVertical: 80, alignItems: 'center' },

  heroInner: { padding: 18, gap: 4 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  overline: { fontSize: 11, fontWeight: '700', letterSpacing: 0.9, color: APP_COLORS.textMuted },
  currencyTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    backgroundColor: APP_COLORS.surfaceElevated,
  },
  currencyTagText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, color: APP_COLORS.textSecondary },
  heroAmount: {
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -1.2,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  heroCaption: { fontSize: 13, color: APP_COLORS.textMuted },
  ratioTrack: {
    flexDirection: 'row',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: APP_COLORS.surfaceHover,
    marginTop: 16,
    gap: 2,
  },
  ratioSeg: { height: 4, borderRadius: 2 },
  splitRow: { flexDirection: 'row', alignItems: 'stretch', marginTop: 14 },
  splitCell: { flex: 1, gap: 4 },
  splitDivider: { width: 1, backgroundColor: APP_COLORS.borderSubtle, marginHorizontal: 14 },
  splitLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  splitLabel: { fontSize: 12, fontWeight: '500', color: APP_COLORS.textMuted },
  splitValue: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  otherCur: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.borderSubtle,
    gap: 4,
  },
  otherCurText: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  otherCurCode: { color: APP_COLORS.textMuted, letterSpacing: 0.5 },

  list: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    minHeight: 64,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: APP_COLORS.borderSubtle },
  rowPressed: { backgroundColor: APP_COLORS.surfaceElevated },
  stackWrap: { minWidth: 38 },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '600', color: APP_COLORS.text, letterSpacing: -0.2 },
  rowSub: { fontSize: 12, color: APP_COLORS.textMuted },
  rowRight: { alignItems: 'flex-end', gap: 1, maxWidth: 140 },
  rowAmount: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.2 },
  rowStatus: { fontSize: 11, fontWeight: '500', color: APP_COLORS.textMuted },
});

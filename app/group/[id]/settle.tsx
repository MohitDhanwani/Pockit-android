import { router, useLocalSearchParams } from 'expo-router';
import { ArrowRightLeft, Check, HandCoins, StickyNote, Users } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DateField } from '../../../src/components/DateField';
import { EmptyState } from '../../../src/components/EmptyState';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import {
  FadeIn,
  IconButton,
  PremiumButton,
  PremiumInput,
  SectionLabel,
  SpotlightCard,
  UserAvatar,
} from '../../../src/components/ui';
import { getCurrencyInfo } from '../../../src/constants/currencies';
import { APP_COLORS } from '../../../src/constants/theme';
import { computeGroupBalances, getUserMemberId, simplifyDebts } from '../../../src/lib/balances';
import { todayISO } from '../../../src/lib/dates';
import { formatMinor, minorToDecimalString, parseToMinor } from '../../../src/lib/money';
import { addSettlement } from '../../../src/services/groups';
import { useAuthStore } from '../../../src/stores/authStore';
import { useGroupStore } from '../../../src/stores/groupStore';
import { GroupDoc, SettlementDoc, SplitExpenseDoc } from '../../../src/types';
import { userMessage } from '../../../src/lib/userError';

const EMPTY_EXPENSES: SplitExpenseDoc[] = [];
const EMPTY_SETTLEMENTS: SettlementDoc[] = [];

function MemberPicker({
  group,
  value,
  onChange,
  myMemberId,
  disabledId,
}: {
  group: GroupDoc;
  value: string;
  onChange: (id: string) => void;
  myMemberId: string | null;
  disabledId?: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.pickerRow}
    >
      {Object.entries(group.members).map(([mid, m]) => {
        const active = mid === value;
        const dimmed = mid === disabledId && !active;
        return (
          <Pressable
            key={mid}
            onPress={() => onChange(mid)}
            style={[styles.memberChip, active ? styles.memberChipActive : null, dimmed ? { opacity: 0.45 } : null]}
          >
            <UserAvatar name={m.name} size={22} />
            <Text style={[styles.memberChipText, active ? styles.memberChipTextActive : null]} numberOfLines={1}>
              {mid === myMemberId ? 'You' : m.name.split(' ')[0]}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export default function SettleUpScreen() {
  const { id, from, to, amountMinor: paramAmount } = useLocalSearchParams<{
    id: string;
    from?: string;
    to?: string;
    amountMinor?: string;
  }>();

  const user = useAuthStore((s) => s.user);
  const groupsLoading = useGroupStore((s) => s.loading);
  const group = useGroupStore((s) => s.groups.find((g) => g.id === id));
  const splitExpenses = useGroupStore((s) =>
    id ? s.splitExpensesByGroup[id] ?? EMPTY_EXPENSES : EMPTY_EXPENSES
  );
  const settlements = useGroupStore((s) =>
    id ? s.settlementsByGroup[id] ?? EMPTY_SETTLEMENTS : EMPTY_SETTLEMENTS
  );

  const currency = group?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(currency);

  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [amountText, setAmountText] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const submittingRef = useRef(false);

  const balances = useMemo(
    () => (group ? computeGroupBalances(group.members, splitExpenses, settlements) : {}),
    [group, splitExpenses, settlements]
  );
  const debts = useMemo(() => simplifyDebts(balances), [balances]);

  // Initialise from route params once the group is available (it may load after mount).
  if (group && user && !hydrated) {
    const ids = Object.keys(group.members);
    const me = getUserMemberId(group, user.uid);
    const validFrom = from && group.members[from] ? from : undefined;
    const validTo = to && group.members[to] ? to : undefined;
    // Default: the largest debt involving me, else the first simplified debt.
    const suggested =
      debts.find((d) => d.fromMemberId === me || d.toMemberId === me) ?? debts[0];
    const f = validFrom ?? suggested?.fromMemberId ?? me ?? ids[0] ?? '';
    const t = validTo ?? suggested?.toMemberId ?? ids.find((x) => x !== f) ?? '';
    const paramMinor = Number(paramAmount);
    const initialMinor =
      paramAmount && Number.isFinite(paramMinor) && paramMinor > 0
        ? Math.round(paramMinor)
        : !validFrom && !validTo && suggested
        ? suggested.amountMinor
        : 0;
    setFromId(f);
    setToId(t);
    setAmountText(initialMinor > 0 ? minorToDecimalString(initialMinor, currency) : '');
    setHydrated(true);
  }

  if (!group || !user) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Settle up" />
        {groupsLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={APP_COLORS.textMuted} />
          </View>
        ) : (
          <EmptyState
            icon={<Users size={24} color={APP_COLORS.textMuted} strokeWidth={2} />}
            title="Group not found"
            subtitle="It may have been deleted."
          />
        )}
      </View>
    );
  }

  const myMemberId = getUserMemberId(group, user.uid);
  const nameOf = (mid: string) =>
    mid === myMemberId ? 'You' : group.members[mid]?.name ?? 'Select';
  const amountMinor = parseToMinor(amountText, currency);
  const pairDebt = debts.find((d) => d.fromMemberId === fromId && d.toMemberId === toId);
  const reverseDebt = debts.find((d) => d.fromMemberId === toId && d.toMemberId === fromId);

  const pickFrom = (mid: string) => {
    if (mid === toId) setToId(fromId);
    setFromId(mid);
    setError(null);
  };
  const pickTo = (mid: string) => {
    if (mid === fromId) setFromId(toId);
    setToId(mid);
    setError(null);
  };
  const swap = () => {
    setFromId(toId);
    setToId(fromId);
  };

  const handleSave = async () => {
    if (submittingRef.current) return;
    if (!group.members[fromId] || !group.members[toId]) {
      setError('Pick who paid and who received the money.');
      return;
    }
    if (fromId === toId) {
      setError('Payer and recipient must be different people.');
      return;
    }
    if (amountMinor <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }

    submittingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await addSettlement(group.id, {
        fromMemberId: fromId,
        toMemberId: toId,
        amountMinor,
        date,
        note: note.trim() || undefined,
        createdBy: user.uid,
      });
      router.back();
    } catch (err) {
      setError(userMessage(err, 'Failed to record settlement.'));
      submittingRef.current = false;
      setSaving(false);
    }
  };

  let hint: React.ReactNode = null;
  if (pairDebt) {
    hint = (
      <Pressable
        style={styles.hint}
        onPress={() => setAmountText(minorToDecimalString(pairDebt.amountMinor, currency))}
      >
        <Text style={styles.hintText}>
          {nameOf(fromId)} {fromId === myMemberId ? 'owe' : 'owes'} {nameOf(toId)}{' '}
          <Text style={styles.hintAmount}>{formatMinor(pairDebt.amountMinor, currency)}</Text>
        </Text>
        {amountMinor !== pairDebt.amountMinor ? <Text style={styles.hintAction}>Use full amount</Text> : null}
      </Pressable>
    );
  } else if (reverseDebt) {
    hint = (
      <View style={styles.hint}>
        <Text style={styles.hintText}>
          Heads up — it’s {nameOf(toId)} who {toId === myMemberId ? 'owe' : 'owes'} {nameOf(fromId)}.
        </Text>
        <Pressable onPress={swap} hitSlop={6}>
          <Text style={styles.hintAction}>Swap</Text>
        </Pressable>
      </View>
    );
  } else if (fromId && toId) {
    hint = (
      <View style={styles.hint}>
        <Text style={styles.hintText}>No outstanding balance between them.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Settle up" subtitle={group.name} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <FadeIn index={0}>
            <SpotlightCard glow innerStyle={styles.transfer}>
              <View style={styles.party}>
                <UserAvatar name={group.members[fromId]?.name ?? '?'} size={52} />
                <Text style={styles.partyName} numberOfLines={1}>
                  {nameOf(fromId)}
                </Text>
                <Text style={styles.partyRole}>pays</Text>
              </View>
              <IconButton accessibilityLabel="Swap payer and recipient" onPress={swap} size={36}>
                <ArrowRightLeft size={16} color={APP_COLORS.text} strokeWidth={2} />
              </IconButton>
              <View style={styles.party}>
                <UserAvatar name={group.members[toId]?.name ?? '?'} size={52} />
                <Text style={styles.partyName} numberOfLines={1}>
                  {nameOf(toId)}
                </Text>
                <Text style={styles.partyRole}>receives</Text>
              </View>
            </SpotlightCard>
          </FadeIn>

          <FadeIn index={1} style={{ gap: 14 }}>
            <View>
              <SectionLabel>Paid by</SectionLabel>
              <MemberPicker group={group} value={fromId} onChange={pickFrom} myMemberId={myMemberId} disabledId={toId} />
            </View>
            <View>
              <SectionLabel>Paid to</SectionLabel>
              <MemberPicker group={group} value={toId} onChange={pickTo} myMemberId={myMemberId} disabledId={fromId} />
            </View>
          </FadeIn>

          <FadeIn index={2} style={{ gap: 10 }}>
            <PremiumInput
              label="Amount"
              keyboardType="decimal-pad"
              value={amountText}
              onChangeText={(t) => {
                setAmountText(t);
                if (error) setError(null);
              }}
              placeholder={currencyInfo.decimals === 0 ? '0' : '0.00'}
              left={<Text style={styles.currencySymbol}>{currencyInfo.symbol}</Text>}
              style={styles.amountInput}
            />
            {hint}
          </FadeIn>

          <FadeIn index={3} style={{ gap: 14 }}>
            <DateField label="Date" value={date} onChange={setDate} />
            <PremiumInput
              label="Note (optional)"
              value={note}
              onChangeText={setNote}
              placeholder="e.g. Paid via UPI"
              left={<StickyNote size={16} color={APP_COLORS.textMuted} strokeWidth={2} />}
            />
          </FadeIn>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </ScrollView>

        <SafeAreaView edges={['bottom']} style={styles.footer}>
          <PremiumButton
            title={amountMinor > 0 ? `Record ${formatMinor(amountMinor, currency)}` : 'Record payment'}
            variant="emerald"
            icon={
              saving ? undefined : amountMinor > 0 ? (
                <Check size={16} color="#09090B" strokeWidth={2.6} />
              ) : (
                <HandCoins size={16} color="#09090B" strokeWidth={2.2} />
              )
            }
            onPress={handleSave}
            loading={saving}
            disabled={amountMinor <= 0 || !fromId || !toId || fromId === toId}
          />
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, gap: 22, paddingBottom: 32 },

  transfer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 22,
    paddingHorizontal: 14,
  },
  party: { flex: 1, alignItems: 'center', gap: 2 },
  partyName: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: '700',
    color: APP_COLORS.text,
    letterSpacing: -0.2,
    maxWidth: 120,
  },
  partyRole: { fontSize: 11, fontWeight: '600', letterSpacing: 0.4, color: APP_COLORS.textMuted },

  pickerRow: { gap: 8, paddingRight: 8 },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 4,
    paddingRight: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  memberChipActive: { backgroundColor: '#FAFAFA', borderColor: '#FAFAFA' },
  memberChipText: { fontSize: 13, fontWeight: '600', color: APP_COLORS.textSecondary, maxWidth: 100 },
  memberChipTextActive: { color: '#09090B' },

  currencySymbol: { fontSize: 20, fontWeight: '600', color: APP_COLORS.textMuted },
  amountInput: { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  hintText: { flex: 1, fontSize: 12.5, color: APP_COLORS.textSecondary },
  hintAmount: { fontWeight: '700', color: APP_COLORS.text, fontVariant: ['tabular-nums'] },
  hintAction: { fontSize: 12.5, fontWeight: '600', color: APP_COLORS.primaryLight },

  errorText: { color: APP_COLORS.danger, fontSize: 13, textAlign: 'center' },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.borderSubtle,
    backgroundColor: APP_COLORS.background,
  },
});

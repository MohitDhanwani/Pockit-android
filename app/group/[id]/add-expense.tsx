import { router, useLocalSearchParams } from 'expo-router';
import {
  Check,
  ChevronRight,
  ReceiptText,
  StickyNote,
  Trash2,
  TriangleAlert,
  Users,
} from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CategoryPickerModal } from '../../../src/components/CategoryPickerModal';
import { DateField } from '../../../src/components/DateField';
import { EmptyState } from '../../../src/components/EmptyState';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import {
  FadeIn,
  IconButton,
  PremiumButton,
  PremiumInput,
  SectionLabel,
  SegmentedControl,
  UserAvatar,
} from '../../../src/components/ui';
import { CategoryIcon, CategoryKey, getCategoryInfo } from '../../../src/constants/categories';
import { getCurrencyInfo } from '../../../src/constants/currencies';
import { APP_COLORS } from '../../../src/constants/theme';
import { getUserMemberId } from '../../../src/lib/balances';
import { todayISO } from '../../../src/lib/dates';
import { formatMinor, minorToDecimalString, parseToMinor } from '../../../src/lib/money';
import {
  computeEqualSplits,
  validateAndComputeExactSplits,
  validateAndComputePercentSplits,
} from '../../../src/lib/splits';
import {
  addSplitExpense,
  deleteSplitExpense,
  updateSplitExpense,
} from '../../../src/services/groups';
import { useAuthStore } from '../../../src/stores/authStore';
import { useGroupStore } from '../../../src/stores/groupStore';
import { useScanStore } from '../../../src/stores/scanStore';
import { SplitShare, SplitType } from '../../../src/types';
import { userMessage } from '../../../src/lib/userError';

const SPLIT_SEGMENTS = [
  { value: 'equal', label: 'Equally' },
  { value: 'exact', label: 'Exact' },
  { value: 'percent', label: 'Percent' },
] as const;

/** Strict numeric check so "abc" or "1.2.3" are flagged instead of silently becoming 0. */
function isValidNumber(text: string): boolean {
  const t = text.replace(/,/g, '').trim();
  return t === '' || (/^\d*\.?\d*$/.test(t) && t !== '.');
}

export default function AddSplitExpenseScreen() {
  const { id, expenseId, fromScan, category: paramCat } = useLocalSearchParams<{
    id: string;
    expenseId?: string;
    fromScan?: string;
    category?: string;
  }>();

  const user = useAuthStore((s) => s.user);
  const groupsLoading = useGroupStore((s) => s.loading);
  const group = useGroupStore((s) => s.groups.find((g) => g.id === id));
  const expensesLoaded = useGroupStore((s) => (id ? s.splitExpensesByGroup[id] !== undefined : false));
  const existingExpense = useGroupStore((s) =>
    id && expenseId ? (s.splitExpensesByGroup[id] ?? []).find((e) => e.id === expenseId) : undefined
  );
  const scanDraft = useScanStore((s) => s.draft);

  const currency = group?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(currency);
  const isEdit = !!expenseId;

  const [description, setDescription] = useState('');
  const [amountText, setAmountText] = useState('');
  const [category, setCategory] = useState<CategoryKey>('food_dining');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [exactTexts, setExactTexts] = useState<Record<string, string>>({});
  const [percentTexts, setPercentTexts] = useState<Record<string, string>>({});
  const [scanCurrency, setScanCurrency] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  // Hydrate the form once the group (and, when editing, the expense) is available.
  // Doing this with initial useState values broke deep links / cold starts where the
  // store fills in after mount (empty participants, empty payer, edit opened as "add").
  const ready = !!group && !!user && (!isEdit || !!existingExpense);
  if (ready && !hydrated && group && user) {
    const memberIds = Object.keys(group.members);
    const me = getUserMemberId(group, user.uid) ?? memberIds[0] ?? '';
    if (existingExpense) {
      setDescription(existingExpense.description);
      setAmountText(minorToDecimalString(existingExpense.totalMinor, currency));
      setCategory(existingExpense.category);
      setDate(existingExpense.date);
      setNote(existingExpense.note ?? '');
      setPaidBy(existingExpense.paidBy);
      setSelectedMembers(existingExpense.splits.map((s) => s.memberId));
      setSplitType(existingExpense.splitType);
      const ex: Record<string, string> = {};
      const pc: Record<string, string> = {};
      for (const s of existingExpense.splits) {
        ex[s.memberId] = minorToDecimalString(s.shareMinor, currency);
        if (s.percent !== undefined) pc[s.memberId] = String(s.percent);
      }
      setExactTexts(ex);
      setPercentTexts(pc);
    } else {
      const draft = fromScan === '1' ? scanDraft : null;
      const draftCur = draft?.currency || currency;
      if (draft) {
        setDescription(draft.merchant ?? '');
        // Use the draft's own currency to interpret its minor units.
        setAmountText(minorToDecimalString(draft.totalMinor, draftCur));
        setDate(draft.date || todayISO());
        if (draft.items.length > 0) {
          const lines = draft.items.map(
            (it) => `${it.qty}x ${it.name}: ${formatMinor(it.priceMinor, draftCur)}`
          );
          setNote(`Items:\n${lines.join('\n')}`);
        }
        if (draftCur.toUpperCase() !== currency.toUpperCase()) setScanCurrency(draftCur.toUpperCase());
      }
      if (paramCat && getCategoryInfo(paramCat).key === paramCat) setCategory(paramCat as CategoryKey);
      setPaidBy(me);
      setSelectedMembers(memberIds);
    }
    setHydrated(true);
  }

  if (!group || !user || (isEdit && !existingExpense) || !hydrated) {
    const loading =
      deleting || (!group && groupsLoading) || (!!group && isEdit && !expensesLoaded) || (ready && !hydrated);
    return (
      <View style={styles.screen}>
        <ScreenHeader title={isEdit ? 'Edit expense' : 'Split expense'} />
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={APP_COLORS.textMuted} />
          </View>
        ) : (
          <EmptyState
            icon={
              group ? (
                <ReceiptText size={24} color={APP_COLORS.textMuted} strokeWidth={2} />
              ) : (
                <Users size={24} color={APP_COLORS.textMuted} strokeWidth={2} />
              )
            }
            title={group ? 'Expense not found' : 'Group not found'}
            subtitle={group ? 'It may have been deleted by another member.' : 'It may have been deleted.'}
          >
            <PremiumButton title="Go back" variant="secondary" compact onPress={() => router.back()} />
          </EmptyState>
        )}
      </View>
    );
  }

  const memberIds = Object.keys(group.members);
  const myMemberId = getUserMemberId(group, user.uid);
  const nameOf = (mid: string) =>
    mid === myMemberId ? 'You' : group.members[mid]?.name ?? 'Former member';

  const totalMinor = parseToMinor(amountText, currency);
  const catInfo = getCategoryInfo(category);
  // Keep participant order stable (group order), even after toggling.
  const participants = memberIds.filter((m) => selectedMembers.includes(m));
  // Members referenced by an old expense who are no longer in the group.
  const orphanParticipants = selectedMembers.filter((m) => !group.members[m]);

  const toggleParticipant = (memberId: string) => {
    setSelectedMembers((prev) =>
      prev.includes(memberId) ? prev.filter((m) => m !== memberId) : [...prev, memberId]
    );
    setError(null);
  };
  const allSelected = participants.length === memberIds.length;

  // Live allocation figures
  const exactSumMinor = participants.reduce(
    (s, mid) => s + parseToMinor(exactTexts[mid] ?? '', currency),
    0
  );
  const exactRemainingMinor = totalMinor - exactSumMinor;
  const percentSum = participants.reduce((s, mid) => s + (Number(percentTexts[mid] ?? '') || 0), 0);
  const percentRemaining = Math.round((100 - percentSum) * 100) / 100;

  let equalPreview: Record<string, number> = {};
  if (splitType === 'equal' && totalMinor > 0 && participants.length > 0) {
    equalPreview = Object.fromEntries(
      computeEqualSplits(totalMinor, participants).map((s) => [s.memberId, s.shareMinor])
    );
  }

  // Progress indicator state
  let progress = 0;
  let progressColor: string = APP_COLORS.primary;
  let progressLabel = '';
  let progressValue = '';
  if (splitType === 'exact') {
    progress = totalMinor > 0 ? exactSumMinor / totalMinor : 0;
    if (totalMinor <= 0) {
      progressLabel = 'Enter a total first';
    } else if (exactRemainingMinor === 0) {
      progressLabel = 'Fully allocated';
      progressColor = APP_COLORS.success;
    } else if (exactRemainingMinor > 0) {
      progressLabel = 'Left to allocate';
      progressValue = formatMinor(exactRemainingMinor, currency);
      progressColor = APP_COLORS.accent;
    } else {
      progressLabel = 'Over by';
      progressValue = formatMinor(-exactRemainingMinor, currency);
      progressColor = APP_COLORS.danger;
    }
  } else if (splitType === 'percent') {
    progress = percentSum / 100;
    if (Math.abs(percentRemaining) < 0.01) {
      progressLabel = 'Adds up to 100%';
      progressColor = APP_COLORS.success;
    } else if (percentRemaining > 0) {
      progressLabel = 'Left to assign';
      progressValue = `${percentRemaining}%`;
      progressColor = APP_COLORS.accent;
    } else {
      progressLabel = 'Over by';
      progressValue = `${-percentRemaining}%`;
      progressColor = APP_COLORS.danger;
    }
  }

  const handleSave = async () => {
    if (submittingRef.current) return;
    if (!description.trim()) {
      setError('Add a short description.');
      return;
    }
    if (!isValidNumber(amountText) || totalMinor <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (!group.members[paidBy]) {
      setError('Choose who paid.');
      return;
    }
    if (participants.length === 0) {
      setError('Select at least one person to split between.');
      return;
    }

    let splits: SplitShare[];
    try {
      if (splitType === 'equal') {
        splits = computeEqualSplits(totalMinor, participants);
      } else if (splitType === 'exact') {
        if (participants.some((mid) => !isValidNumber(exactTexts[mid] ?? ''))) {
          throw new Error('One of the amounts isn’t a valid number.');
        }
        splits = validateAndComputeExactSplits(
          totalMinor,
          participants.map((mid) => ({
            memberId: mid,
            shareMinor: parseToMinor(exactTexts[mid] ?? '', currency),
          }))
        );
      } else {
        if (participants.some((mid) => !isValidNumber(percentTexts[mid] ?? ''))) {
          throw new Error('One of the percentages isn’t a valid number.');
        }
        splits = validateAndComputePercentSplits(
          totalMinor,
          participants.map((mid) => ({
            memberId: mid,
            percent: Number(percentTexts[mid] ?? '') || 0,
          }))
        );
      }
    } catch (err) {
      setError(userMessage(err, 'Invalid split values.'));
      return;
    }

    submittingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      if (existingExpense) {
        await updateSplitExpense(group.id, existingExpense.id, {
          description: description.trim(),
          totalMinor,
          category,
          date,
          note: note.trim(),
          paidBy,
          splitType,
          splits,
        });
      } else {
        await addSplitExpense(group.id, {
          description: description.trim(),
          totalMinor,
          category,
          date,
          note: note.trim() || undefined,
          paidBy,
          splitType,
          splits,
          createdBy: user.uid,
        });
      }
      if (fromScan === '1') {
        useScanStore.getState().setDraft(null);
      }
      router.back();
    } catch (err) {
      setError(userMessage(err, 'Failed to save split expense.'));
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!existingExpense) return;
    Alert.alert('Delete expense?', `“${existingExpense.description}” will be removed for everyone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await deleteSplitExpense(group.id, existingExpense.id);
            router.back();
          } catch (err) {
            setDeleting(false);
            Alert.alert('Couldn’t delete', userMessage(err, 'Please try again.'));
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={isEdit ? 'Edit expense' : 'Split expense'}
        subtitle={group.name}
        right={
          isEdit ? (
            <IconButton accessibilityLabel="Delete expense" onPress={handleDelete} size={36}>
              <Trash2 size={17} color={APP_COLORS.danger} strokeWidth={2} />
            </IconButton>
          ) : undefined
        }
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {scanCurrency ? (
            <View style={styles.warn}>
              <TriangleAlert size={15} color={APP_COLORS.warning} strokeWidth={2} />
              <Text style={styles.warnText}>
                This bill was scanned in {scanCurrency}, but the group uses {currency}. The amount
                is not converted — adjust it before saving.
              </Text>
            </View>
          ) : null}

          {/* Amount + description */}
          <FadeIn index={0} style={{ gap: 14 }}>
            <View style={styles.amountBox}>
              <Text style={styles.amountSymbol}>{currencyInfo.symbol}</Text>
              <TextInput
                value={amountText}
                onChangeText={(t) => {
                  setAmountText(t);
                  if (error) setError(null);
                }}
                keyboardType="decimal-pad"
                placeholder={currencyInfo.decimals === 0 ? '0' : '0.00'}
                placeholderTextColor={APP_COLORS.textMuted}
                selectionColor={APP_COLORS.primary}
                style={styles.amountInput}
                autoFocus={!isEdit && !amountText}
              />
            </View>
            <PremiumInput
              label="Description"
              value={description}
              onChangeText={(t) => {
                setDescription(t);
                if (error) setError(null);
              }}
              placeholder="Dinner, cab, groceries…"
            />
            <View style={styles.row2}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.fieldLabel}>Category</Text>
                <Pressable style={styles.selector} onPress={() => setCatOpen(true)}>
                  <View style={[styles.catBadge, { backgroundColor: `${catInfo.color}1E` }]}>
                    <CategoryIcon category={category} size={15} color={catInfo.color} />
                  </View>
                  <Text style={styles.selectorText} numberOfLines={1}>
                    {catInfo.label}
                  </Text>
                  <ChevronRight size={16} color={APP_COLORS.textMuted} strokeWidth={2} />
                </Pressable>
              </View>
              <View style={{ flex: 1 }}>
                <DateField label="Date" value={date} onChange={setDate} />
              </View>
            </View>
          </FadeIn>

          {/* Paid by */}
          <FadeIn index={1}>
            <SectionLabel>Paid by</SectionLabel>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.chips}
            >
              {memberIds.map((mid) => {
                const active = mid === paidBy;
                return (
                  <Pressable
                    key={mid}
                    onPress={() => setPaidBy(mid)}
                    style={[styles.chip, active ? styles.chipActive : null]}
                  >
                    <UserAvatar name={group.members[mid].name} size={22} />
                    <Text style={[styles.chipText, active ? styles.chipTextActive : null]} numberOfLines={1}>
                      {mid === myMemberId ? 'You' : group.members[mid].name.split(' ')[0]}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </FadeIn>

          {/* Split */}
          <FadeIn index={2} style={{ gap: 12 }}>
            <View style={styles.sectionHead}>
              <SectionLabel>Split</SectionLabel>
              <Pressable
                hitSlop={8}
                onPress={() => setSelectedMembers(allSelected ? [] : memberIds)}
              >
                <Text style={styles.link}>{allSelected ? 'Clear all' : 'Select all'}</Text>
              </Pressable>
            </View>
            <SegmentedControl
              segments={SPLIT_SEGMENTS}
              value={splitType}
              onChange={(v) => {
                setSplitType(v);
                setError(null);
              }}
            />

            {splitType !== 'equal' ? (
              <View style={styles.progressWrap}>
                <View style={styles.progressHead}>
                  <Text style={styles.progressLabel}>{progressLabel}</Text>
                  <Text style={[styles.progressValue, { color: progressColor }]}>
                    {splitType === 'exact'
                      ? `${formatMinor(exactSumMinor, currency, { compact: true })} / ${formatMinor(totalMinor, currency, { compact: true })}`
                      : `${Math.round(percentSum * 100) / 100}% / 100%`}
                  </Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.max(0, Math.min(1, progress)) * 100}%`,
                        backgroundColor: progressColor,
                      },
                    ]}
                  />
                </View>
                {progressValue ? (
                  <Text style={[styles.progressHint, { color: progressColor }]}>
                    {progressLabel} {progressValue}
                  </Text>
                ) : null}
              </View>
            ) : participants.length > 0 && totalMinor > 0 ? (
              <Text style={styles.equalHint}>
                {formatMinor(Math.floor(totalMinor / participants.length), currency)} each ·{' '}
                {participants.length} {participants.length === 1 ? 'person' : 'people'}
              </Text>
            ) : null}

            <View style={styles.card}>
              {memberIds.map((mid, idx) => {
                const checked = selectedMembers.includes(mid);
                const last = idx === memberIds.length - 1;
                const pct = Number(percentTexts[mid] ?? '') || 0;
                return (
                  <Pressable
                    key={mid}
                    onPress={() => toggleParticipant(mid)}
                    style={[styles.partRow, !last ? styles.divider : null]}
                  >
                    <View style={[styles.checkbox, checked ? styles.checkboxOn : null]}>
                      {checked ? <Check size={13} color="#09090B" strokeWidth={3} /> : null}
                    </View>
                    <UserAvatar name={group.members[mid].name} size={30} />
                    <Text
                      style={[styles.partName, !checked ? { color: APP_COLORS.textMuted } : null]}
                      numberOfLines={1}
                    >
                      {nameOf(mid)}
                    </Text>

                    {checked && splitType === 'equal' ? (
                      <Text style={styles.partShare}>
                        {equalPreview[mid] !== undefined ? formatMinor(equalPreview[mid], currency) : '—'}
                      </Text>
                    ) : null}
                    {checked && splitType === 'exact' ? (
                      <View style={styles.miniInput}>
                        <Text style={styles.miniAffix}>{currencyInfo.symbol}</Text>
                        <TextInput
                          keyboardType="decimal-pad"
                          placeholder="0"
                          placeholderTextColor={APP_COLORS.textMuted}
                          selectionColor={APP_COLORS.primary}
                          value={exactTexts[mid] ?? ''}
                          onChangeText={(val) => setExactTexts((p) => ({ ...p, [mid]: val }))}
                          style={styles.miniField}
                        />
                      </View>
                    ) : null}
                    {checked && splitType === 'percent' ? (
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <View style={styles.miniInput}>
                          <TextInput
                            keyboardType="decimal-pad"
                            placeholder="0"
                            placeholderTextColor={APP_COLORS.textMuted}
                            selectionColor={APP_COLORS.primary}
                            value={percentTexts[mid] ?? ''}
                            onChangeText={(val) => setPercentTexts((p) => ({ ...p, [mid]: val }))}
                            style={styles.miniField}
                          />
                          <Text style={styles.miniAffix}>%</Text>
                        </View>
                        {totalMinor > 0 && pct > 0 ? (
                          <Text style={styles.miniCaption}>
                            {formatMinor(Math.round((totalMinor * pct) / 100), currency, { compact: true })}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
            {orphanParticipants.length > 0 ? (
              <Text style={styles.equalHint}>
                {orphanParticipants.length} former member
                {orphanParticipants.length === 1 ? ' is' : 's are'} no longer in the group and will be
                removed from this split when you save.
              </Text>
            ) : null}
          </FadeIn>

          <FadeIn index={3}>
            <PremiumInput
              label="Note (optional)"
              value={note}
              onChangeText={setNote}
              multiline
              placeholder="Anything worth remembering…"
              left={<StickyNote size={16} color={APP_COLORS.textMuted} strokeWidth={2} />}
            />
          </FadeIn>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </ScrollView>

        <SafeAreaView edges={['bottom']} style={styles.footer}>
          <PremiumButton
            title={
              isEdit
                ? 'Save changes'
                : totalMinor > 0
                ? `Add ${formatMinor(totalMinor, currency)}`
                : 'Add expense'
            }
            onPress={handleSave}
            loading={saving}
            disabled={deleting}
          />
        </SafeAreaView>
      </KeyboardAvoidingView>

      <CategoryPickerModal
        visible={catOpen}
        onDismiss={() => setCatOpen(false)}
        selected={[category]}
        onSelect={(cats) => {
          if (cats[0]) setCategory(cats[0]);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, gap: 22, paddingBottom: 32 },

  warn: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: APP_COLORS.warningContainer,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.28)',
  },
  warnText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: APP_COLORS.textSecondary },

  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  amountSymbol: { fontSize: 26, fontWeight: '600', color: APP_COLORS.textMuted },
  amountInput: {
    flex: 1,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1,
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
  },

  row2: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  fieldLabel: { fontSize: 13, fontWeight: '500', color: APP_COLORS.textSecondary },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 12,
  },
  catBadge: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  selectorText: { flex: 1, fontSize: 14, fontWeight: '500', color: APP_COLORS.text },

  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  link: { fontSize: 13, fontWeight: '600', color: APP_COLORS.primaryLight, marginBottom: 8 },

  chips: { gap: 8, paddingRight: 8 },
  chip: {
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
  chipActive: { backgroundColor: '#FAFAFA', borderColor: '#FAFAFA' },
  chipText: { fontSize: 13, fontWeight: '600', color: APP_COLORS.textSecondary, maxWidth: 100 },
  chipTextActive: { color: '#09090B' },

  progressWrap: { gap: 8 },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { fontSize: 12, fontWeight: '500', color: APP_COLORS.textMuted },
  progressValue: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: APP_COLORS.surfaceHover,
    overflow: 'hidden',
  },
  progressFill: { height: 4, borderRadius: 2 },
  progressHint: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  equalHint: { fontSize: 12, color: APP_COLORS.textMuted, fontVariant: ['tabular-nums'] },

  card: {
    backgroundColor: APP_COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    overflow: 'hidden',
  },
  divider: { borderBottomWidth: 1, borderBottomColor: APP_COLORS.borderSubtle },
  partRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 56,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: APP_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: APP_COLORS.primary, borderColor: APP_COLORS.primary },
  partName: { flex: 1, fontSize: 15, fontWeight: '600', color: APP_COLORS.text },
  partShare: {
    fontSize: 14,
    fontWeight: '600',
    color: APP_COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  miniInput: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: 104,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  miniAffix: { fontSize: 13, fontWeight: '600', color: APP_COLORS.textMuted },
  miniField: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: APP_COLORS.text,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
  },
  miniCaption: { fontSize: 11, color: APP_COLORS.textMuted, fontVariant: ['tabular-nums'] },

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

import { router } from 'expo-router';
import {
  Check,
  CircleAlert,
  Coins,
  Plus,
  ReceiptText,
  ScanLine,
  Sparkles,
  Store,
  Trash2,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryPickerModal } from '../../src/components/CategoryPickerModal';
import { DateField } from '../../src/components/DateField';
import { EmptyState } from '../../src/components/EmptyState';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import {
  FadeIn,
  IconButton,
  IconTile,
  ListGroup,
  ListRow,
  PremiumButton,
  PremiumInput,
  SpotlightCard,
  UserAvatar,
} from '../../src/components/ui';
import { CategoryIcon, CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { CURRENCIES, getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS, RADIUS, SPACE, TYPE } from '../../src/constants/theme';
import {
  computeScanBreakdown,
  formatMinor,
  minorToDecimalString,
  parseToMinor,
} from '../../src/lib/money';
import { formatDisplayDate, monthCountNote, pickScanDate } from '../../src/lib/dates';
import { addPersonalExpense } from '../../src/services/expenses';
import { useAuthStore } from '../../src/stores/authStore';
import { useGroupStore } from '../../src/stores/groupStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { useScanStore } from '../../src/stores/scanStore';
import { ExpenseItem } from '../../src/types';
import { userMessage } from '../../src/lib/userError';

/** Editable line item. Prices/qty are kept as raw text so typing "12." or clearing a field works. */
interface ItemRow {
  key: string;
  name: string;
  qtyText: string;
  priceText: string;
  category: CategoryKey;
  /** Last valid quantity, so changing qty can rescale the line amount. */
  lastQty: number;
}

let rowSeq = 0;
const nextKey = () => `row_${Date.now()}_${rowSeq++}`;

/** Gemini may return a symbol or "Rs" instead of an ISO code; normalise before comparing. */
function normalizeCurrency(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().toUpperCase().replace(/\.$/, '');
  if (!v) return null;
  if (['RS', 'INR', '₹', 'RUPEE', 'RUPEES'].includes(v)) return 'INR';
  const byCode = CURRENCIES.find((c) => c.code === v);
  if (byCode) return byCode.code;
  const bySymbol = CURRENCIES.find((c) => c.symbol.toUpperCase() === v);
  return bySymbol ? bySymbol.code : v;
}

export default function ScanReviewScreen() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const groups = useGroupStore((s) => s.groups);
  const draft = useScanStore((s) => s.draft);
  const userCurrency = profile?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(userCurrency);

  const [merchant, setMerchant] = useState(draft?.merchant ?? '');
  // Saved as today unless the bill is from this month (see pickScanDate), so the
  // expense shows up in this month's Spent.
  const [scanDate] = useState(() => pickScanDate(draft?.date));
  const [date, setDate] = useState(scanDate.date);
  const [rows, setRows] = useState<ItemRow[]>(() =>
    (draft?.items ?? []).map((it) => ({
      key: nextKey(),
      name: it.name,
      qtyText: String(it.qty),
      priceText: minorToDecimalString(it.priceMinor, userCurrency),
      category: it.category,
      lastQty: Math.max(1, Math.round(it.qty)),
    }))
  );
  const [taxText, setTaxText] = useState(
    draft ? minorToDecimalString(draft.taxMinor, userCurrency) : '0'
  );
  const [chargesText, setChargesText] = useState(
    draft ? minorToDecimalString(draft.otherChargesMinor, userCurrency) : '0'
  );
  const [discountText, setDiscountText] = useState(
    draft ? minorToDecimalString(draft.discountMinor, userCurrency) : '0'
  );
  const [totalText, setTotalText] = useState(
    draft ? minorToDecimalString(draft.totalMinor, userCurrency) : '0'
  );
  // The total follows items + tax + charges − discount unless the user typed their
  // own, or the scan didn't add up (then Gemini's printed total is kept and flagged).
  const [totalEdited, setTotalEdited] = useState(draft?.reconcile === 'mismatch');

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [splitPickerOpen, setSplitPickerOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const items: ExpenseItem[] = useMemo(
    () =>
      rows.map((r) => ({
        name: r.name.trim() || 'Item',
        qty: Math.max(1, Math.round(Number(r.qtyText) || 1)),
        priceMinor: parseToMinor(r.priceText, userCurrency),
        category: r.category,
      })),
    [rows, userCurrency]
  );

  if (!draft) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Review bill" />
        <View style={styles.emptyWrap}>
          <EmptyState
            icon={<ScanLine size={28} color={APP_COLORS.primaryLight} />}
            title="Nothing to review"
            subtitle="Scan a bill first and the extracted details will appear here."
          >
            <PremiumButton
              title="Scan a bill"
              variant="emerald"
              icon={<ScanLine size={18} color="#09090B" />}
              onPress={() => router.replace('/scan')}
            />
          </EmptyState>
        </View>
      </View>
    );
  }

  const taxMinor = parseToMinor(taxText, userCurrency);
  const chargesMinor = parseToMinor(chargesText, userCurrency);
  const discountMinor = parseToMinor(discountText, userCurrency);
  const itemsSumMinor = items.reduce((s, it) => s + it.priceMinor, 0);
  const computedTotal = Math.max(0, itemsSumMinor + taxMinor + chargesMinor - discountMinor);
  const totalMinor = totalEdited ? parseToMinor(totalText, userCurrency) : computedTotal;
  // Without line items there is nothing to reconcile against — don't nag.
  const mismatch = items.length > 0 && Math.abs(computedTotal - totalMinor) > 1;
  const billCurrency = normalizeCurrency(draft.currency);
  const currencyMismatch = billCurrency !== null && billCurrency !== userCurrency;

  const updateRow = (key: string, patch: Partial<ItemRow>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const removeRow = (key: string) => setRows((prev) => prev.filter((r) => r.key !== key));
  const addRow = () =>
    setRows((prev) => [
      ...prev,
      {
        key: nextKey(),
        name: '',
        qtyText: '1',
        priceText: '',
        category: 'other',
        lastQty: 1,
      },
    ]);

  /** Quantity change rescales the line amount (amounts are line totals). */
  const changeQty = (row: ItemRow, text: string) => {
    const qtyText = text.replace(/[^0-9]/g, '');
    const qty = Number(qtyText);
    if (!(qty >= 1) || qty === row.lastQty) {
      updateRow(row.key, { qtyText });
      return;
    }
    const price = parseToMinor(row.priceText, userCurrency);
    updateRow(row.key, {
      qtyText,
      lastQty: qty,
      ...(price > 0
        ? { priceText: minorToDecimalString(Math.round((price / row.lastQty) * qty), userCurrency) }
        : {}),
    });
  };

  const getBreakdown = () => {
    const breakdown = computeScanBreakdown(items, totalMinor, items[0]?.category ?? 'other');
    const topCategory: CategoryKey =
      breakdown.length > 0
        ? [...breakdown].sort((a, b) => b.amountMinor - a.amountMinor)[0].category
        : 'other';
    return { breakdown, topCategory };
  };

  const handleSaveAsExpense = async () => {
    if (!user || savingRef.current) return;
    if (totalMinor <= 0) {
      setError('Total must be greater than zero.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const { breakdown, topCategory } = getBreakdown();
      await addPersonalExpense(user.uid, {
        title: merchant.trim() || 'Scanned Bill',
        merchant: merchant.trim() || undefined,
        amountMinor: totalMinor,
        category: topCategory,
        date,
        source: 'scan',
        items,
        breakdown,
      });
      useScanStore.getState().setDraft(null);
      // Pop back to the existing tabs navigator instead of stacking a second copy on top
      // (router.replace left the old tabs instance underneath, so back looped).
      router.dismissTo('/(tabs)/expenses');
    } catch (err) {
      setError(userMessage(err, 'Failed to save scanned expense.'));
      savingRef.current = false;
      setSaving(false);
    }
  };

  const openSplitPicker = () => {
    if (groups.length === 0) {
      setError('Create a group or add a friend in Splits first.');
      return;
    }
    if (totalMinor <= 0) {
      setError('Total must be greater than zero.');
      return;
    }
    setError(null);
    // Keep a valid selection even if groups changed since the last open.
    if (!groups.some((g) => g.id === selectedGroupId)) setSelectedGroupId(groups[0].id);
    setSplitPickerOpen(true);
  };

  const handleSplitProceed = () => {
    if (!selectedGroupId) return;
    const { topCategory } = getBreakdown();
    useScanStore.getState().setDraft({
      ...draft,
      merchant: merchant.trim() || 'Scanned Bill',
      date,
      items,
      taxMinor,
      otherChargesMinor: chargesMinor,
      discountMinor,
      totalMinor,
    });
    setSplitPickerOpen(false);
    router.replace({
      pathname: '/group/[id]/add-expense',
      params: { id: selectedGroupId, fromScan: '1', category: topCategory },
    });
  };

  const editingRow = rows.find((r) => r.key === editingKey) ?? null;

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Review bill"
        subtitle={`${rows.length} ${rows.length === 1 ? 'item' : 'items'} · check before saving`}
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
          <FadeIn>
            <SpotlightCard glow innerStyle={styles.hero}>
              <View style={styles.heroTop}>
                <Text style={TYPE.overline}>TOTAL</Text>
                <View style={styles.aiBadge}>
                  <Sparkles size={11} color={APP_COLORS.primaryLight} />
                  <Text style={styles.aiBadgeText}>Scanned</Text>
                </View>
              </View>
              <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>
                {formatMinor(totalMinor, userCurrency)}
              </Text>
              <Text style={styles.heroMeta} numberOfLines={1}>
                {merchant.trim() || 'Scanned bill'}
              </Text>
            </SpotlightCard>
          </FadeIn>

          {currencyMismatch ? (
            <Banner
              tone="warning"
              title={`Bill looks like ${billCurrency}`}
              body={`Your account uses ${userCurrency}. Amounts are not converted — check them before saving.`}
            />
          ) : null}

          {mismatch ? (
            <Banner
              tone="warning"
              title="Totals don't add up"
              body={`Items + tax + charges − discount = ${formatMinor(computedTotal, userCurrency)}, but the bill total is ${formatMinor(totalMinor, userCurrency)}.`}
              actionLabel={`Use ${formatMinor(computedTotal, userCurrency)}`}
              onAction={() => setTotalEdited(false)}
            />
          ) : null}

          <FadeIn index={1} style={styles.section}>
            <PremiumInput
              label="Merchant"
              value={merchant}
              onChangeText={setMerchant}
              placeholder="Where was this?"
              left={<Store size={16} color={APP_COLORS.textMuted} />}
            />
            <DateField label="Date" value={date} onChange={setDate} hint={monthCountNote(date)} />
            {scanDate.usedToday && scanDate.billDate && date !== scanDate.billDate ? (
              <Pressable onPress={() => setDate(scanDate.billDate!)} hitSlop={6}>
                <Text style={styles.dateHint}>
                  {`Bill is dated ${formatDisplayDate(scanDate.billDate)}. Saving as today so it counts in this month. `}
                  <Text style={styles.dateHintLink}>Use bill date</Text>
                </Text>
              </Pressable>
            ) : null}
          </FadeIn>

          <FadeIn index={2}>
            <ListGroup
              title={`Line items · ${rows.length}`}
              footer="Tap the icon to change an item's category. Prices are line totals."
            >
              {rows.map((row) => {
                const cat = getCategoryInfo(row.category);
                return (
                  <View key={row.key} style={styles.itemRow}>
                    <Pressable
                      onPress={() => setEditingKey(row.key)}
                      accessibilityLabel={`Category: ${cat.label}`}
                      hitSlop={4}
                    >
                      <IconTile color={cat.color} size={36}>
                        <CategoryIcon category={row.category} size={16} />
                      </IconTile>
                    </Pressable>
                    <View style={styles.itemMain}>
                      <TextInput
                        value={row.name}
                        onChangeText={(v) => updateRow(row.key, { name: v })}
                        placeholder="Item name"
                        placeholderTextColor={APP_COLORS.textMuted}
                        selectionColor={APP_COLORS.primary}
                        style={styles.itemName}
                      />
                      <View style={styles.itemSubRow}>
                        <Text style={styles.itemCat}>{cat.label}</Text>
                        <Text style={styles.itemDot}>·</Text>
                        <Text style={styles.itemCat}>Qty</Text>
                        <TextInput
                          value={row.qtyText}
                          onChangeText={(v) => changeQty(row, v)}
                          onEndEditing={() => {
                            if (!(Number(row.qtyText) >= 1)) updateRow(row.key, { qtyText: String(row.lastQty) });
                          }}
                          keyboardType="number-pad"
                          selectionColor={APP_COLORS.primary}
                          style={styles.qtyInput}
                        />
                      </View>
                    </View>
                    <View style={styles.priceBox}>
                      <Text style={styles.priceSymbol}>{currencyInfo.symbol}</Text>
                      <TextInput
                        value={row.priceText}
                        onChangeText={(v) => updateRow(row.key, { priceText: v })}
                        placeholder="0"
                        placeholderTextColor={APP_COLORS.textMuted}
                        keyboardType="decimal-pad"
                        selectionColor={APP_COLORS.primary}
                        style={styles.priceInput}
                      />
                    </View>
                    <IconButton
                      accessibilityLabel="Remove item"
                      onPress={() => removeRow(row.key)}
                      size={30}
                    >
                      <Trash2 size={14} color={APP_COLORS.textMuted} />
                    </IconButton>
                  </View>
                );
              })}
              <ListRow
                title="Add item"
                chevron={false}
                onPress={addRow}
                left={
                  <View style={styles.addIcon}>
                    <Plus size={16} color={APP_COLORS.primaryLight} />
                  </View>
                }
                value={rows.length ? formatMinor(itemsSumMinor, userCurrency) : undefined}
              />
            </ListGroup>
          </FadeIn>

          <FadeIn index={3}>
            <ListGroup title="Adjustments" footer={`All amounts in ${userCurrency}.`}>
              <AmountRow
                label="Tax"
                symbol={currencyInfo.symbol}
                value={taxText}
                onChange={setTaxText}
              />
              <AmountRow
                label="Service & other charges"
                symbol={currencyInfo.symbol}
                value={chargesText}
                onChange={setChargesText}
              />
              <AmountRow
                label="Discount"
                symbol={`−${currencyInfo.symbol}`}
                value={discountText}
                onChange={setDiscountText}
              />
              <ListRow
                title="Calculated"
                subtitle="Items + tax + charges − discount"
                value={formatMinor(computedTotal, userCurrency)}
                valueColor={mismatch ? APP_COLORS.warning : APP_COLORS.textSecondary}
              />
            </ListGroup>
          </FadeIn>

          <FadeIn index={4}>
            <PremiumInput
              label={`Bill total (${currencyInfo.symbol})`}
              keyboardType="decimal-pad"
              value={totalEdited ? totalText : minorToDecimalString(computedTotal, userCurrency)}
              onChangeText={(v) => {
                setTotalEdited(true);
                setTotalText(v);
              }}
              left={<Coins size={16} color={APP_COLORS.textMuted} />}
              style={styles.totalInput}
            />
            <Text style={styles.totalHint}>
              {totalEdited
                ? 'Entered by you. Use the button above to match the items again.'
                : 'Updates automatically as you edit items, tax, charges or discount.'}
            </Text>
          </FadeIn>

          {error ? <Banner tone="danger" title="Can't continue" body={error} /> : null}
        </ScrollView>

        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, SPACE.lg) }]}>
          <PremiumButton
            title="Save as my expense"
            variant="emerald"
            icon={<Check size={18} color="#09090B" strokeWidth={2.4} />}
            onPress={handleSaveAsExpense}
            loading={saving}
          />
          <PremiumButton
            title="Split this bill"
            variant="secondary"
            icon={<Users size={17} color={APP_COLORS.text} />}
            onPress={openSplitPicker}
            disabled={saving}
          />
        </View>
      </KeyboardAvoidingView>

      <CategoryPickerModal
        visible={editingRow !== null}
        onDismiss={() => setEditingKey(null)}
        selected={editingRow ? [editingRow.category] : []}
        onSelect={(cats) => {
          if (editingRow && cats[0]) updateRow(editingRow.key, { category: cats[0] });
        }}
      />

      <Modal
        visible={splitPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSplitPickerOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setSplitPickerOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, SPACE.lg) }]}>
          <View style={styles.grabber} />
          <View style={styles.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={TYPE.heading}>Split with…</Text>
              <Text style={styles.sheetSub}>
                {formatMinor(totalMinor, userCurrency)} · pick a group or friend
              </Text>
            </View>
            <IconButton
              accessibilityLabel="Close"
              onPress={() => setSplitPickerOpen(false)}
              size={32}
            >
              <X size={16} color={APP_COLORS.textSecondary} />
            </IconButton>
          </View>
          <ScrollView
            style={{ maxHeight: 360 }}
            contentContainerStyle={{ paddingBottom: SPACE.sm }}
          >
            <ListGroup>
              {groups.map((g) => {
                const active = g.id === selectedGroupId;
                const otherCurrency = g.currency && g.currency !== userCurrency;
                return (
                  <ListRow
                    key={g.id}
                    title={g.name}
                    subtitle={
                      (g.type === 'direct'
                        ? 'Friend'
                        : `Group · ${Object.keys(g.members ?? {}).length} members`) +
                      (otherCurrency ? ` · uses ${g.currency}` : '')
                    }
                    left={<UserAvatar name={g.name} size={34} />}
                    right={
                      active ? (
                        <View style={styles.radioOn}>
                          <Check size={12} color="#09090B" strokeWidth={3} />
                        </View>
                      ) : (
                        <View style={styles.radioOff} />
                      )
                    }
                    chevron={false}
                    onPress={() => setSelectedGroupId(g.id)}
                  />
                );
              })}
            </ListGroup>
          </ScrollView>
          <PremiumButton
            title="Continue"
            variant="primary"
            icon={<ReceiptText size={17} color="#09090B" />}
            onPress={handleSplitProceed}
            disabled={!selectedGroupId}
            style={{ marginTop: SPACE.md }}
          />
        </View>
      </Modal>
    </View>
  );
}

/* ───────────────────────── pieces ───────────────────────── */

function Banner({
  tone,
  title,
  body,
  actionLabel,
  onAction,
}: {
  tone: 'warning' | 'danger';
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const color = tone === 'warning' ? APP_COLORS.warning : APP_COLORS.danger;
  const Icon = tone === 'warning' ? TriangleAlert : CircleAlert;
  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor:
            tone === 'warning' ? APP_COLORS.warningContainer : APP_COLORS.dangerContainer,
          borderColor: tone === 'warning' ? 'rgba(245, 158, 11, 0.28)' : 'rgba(239, 68, 68, 0.28)',
        },
      ]}
    >
      <Icon size={16} color={color} strokeWidth={2.2} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.bannerTitle, { color }]}>{title}</Text>
        <Text style={styles.bannerBody}>{body}</Text>
        {actionLabel && onAction ? (
          <Pressable onPress={onAction} hitSlop={6} style={styles.bannerAction}>
            <Text style={[styles.bannerActionText, { color }]}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function AmountRow({
  label,
  symbol,
  value,
  onChange,
}: {
  label: string;
  symbol: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={styles.amountRow}>
      <Text style={styles.amountLabel}>{label}</Text>
      <View style={styles.priceBox}>
        <Text style={styles.priceSymbol}>{symbol}</Text>
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder="0"
          placeholderTextColor={APP_COLORS.textMuted}
          keyboardType="decimal-pad"
          selectionColor={APP_COLORS.primary}
          style={styles.priceInput}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  content: { padding: SPACE.lg, gap: SPACE.xl, paddingBottom: SPACE.xxl },
  emptyWrap: {
    flex: 1,
    padding: SPACE.xl,
    justifyContent: 'center',
    gap: SPACE.lg,
  },
  section: { gap: SPACE.md },

  hero: { gap: SPACE.xs, paddingVertical: SPACE.xl },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    backgroundColor: APP_COLORS.primaryContainer,
  },
  aiBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: APP_COLORS.primaryLight,
  },
  heroAmount: { ...TYPE.display, fontVariant: ['tabular-nums'], marginTop: 2 },
  heroMeta: { fontSize: 13, color: APP_COLORS.textMuted, fontWeight: '500' },

  banner: {
    flexDirection: 'row',
    gap: SPACE.sm + 2,
    padding: SPACE.md + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  bannerTitle: { fontSize: 13, fontWeight: '700' },
  bannerBody: { fontSize: 13, lineHeight: 18, color: APP_COLORS.textSecondary },
  bannerAction: { alignSelf: 'flex-start', marginTop: 6 },
  bannerActionText: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },

  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm + 2,
    paddingLeft: 14,
    paddingRight: 10,
    paddingVertical: 10,
    minHeight: 62,
  },
  itemMain: { flex: 1, minWidth: 0 },
  itemName: {
    fontSize: 15,
    fontWeight: '600',
    color: APP_COLORS.text,
    paddingVertical: 2,
    paddingHorizontal: 0,
  },
  itemSubRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  itemCat: { fontSize: 12, color: APP_COLORS.textMuted },
  itemDot: { fontSize: 12, color: APP_COLORS.textMuted },
  qtyInput: {
    minWidth: 28,
    paddingVertical: 0,
    paddingHorizontal: 6,
    marginLeft: 2,
    borderRadius: 6,
    backgroundColor: APP_COLORS.surfaceElevated,
    color: APP_COLORS.text,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  priceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    height: 36,
    minWidth: 84,
    borderRadius: RADIUS.sm + 2,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  priceSymbol: { fontSize: 13, color: APP_COLORS.textMuted, fontWeight: '600' },
  priceInput: {
    flex: 1,
    minWidth: 48,
    paddingVertical: 0,
    color: APP_COLORS.text,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  addIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: APP_COLORS.borderGlow,
  },

  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 56,
  },
  amountLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: APP_COLORS.text,
  },
  dateHint: { fontSize: 12, lineHeight: 17, color: APP_COLORS.textMuted, paddingHorizontal: 4 },
  dateHintLink: { color: APP_COLORS.primaryLight, fontWeight: '600' },
  totalHint: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 6, paddingHorizontal: 4 },
  totalInput: {
    fontSize: 17,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },

  bottomBar: {
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.md,
    gap: SPACE.sm + 2,
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.borderSubtle,
    backgroundColor: APP_COLORS.background,
  },

  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  sheet: {
    backgroundColor: APP_COLORS.surface,
    borderTopLeftRadius: RADIUS.xl + 4,
    borderTopRightRadius: RADIUS.xl + 4,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: APP_COLORS.borderSubtle,
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.sm,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: APP_COLORS.border,
    marginBottom: SPACE.md,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    marginBottom: SPACE.lg,
  },
  sheetSub: {
    fontSize: 13,
    color: APP_COLORS.textMuted,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  radioOn: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: APP_COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOff: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: APP_COLORS.border,
  },
});

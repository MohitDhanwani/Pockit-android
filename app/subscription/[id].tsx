import { router, useLocalSearchParams } from 'expo-router';
import {
  Ban,
  CalendarClock,
  ChevronRight,
  CircleCheck,
  CirclePause,
  CirclePlay,
  CircleSlash,
  Hourglass,
  Pencil,
  RefreshCcw,
  Trash2,
  X,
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
  View,
} from 'react-native';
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
  SegmentedControl,
  SpotlightCard,
  Toggle,
} from '../../src/components/ui';
import { CategoryIcon, CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS } from '../../src/constants/theme';
import { daysUntilISO, formatDisplayDate, todayISO } from '../../src/lib/dates';
import { formatMinor, minorToDecimalString, parseToMinor } from '../../src/lib/money';
import {
  monthlyEquivalentMinor,
  rollForwardRenewalDate,
  yearlyEquivalentMinor,
} from '../../src/lib/subscriptions';
import { deleteSubscription, updateSubscription } from '../../src/services/subscriptions';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { useSubscriptionStore } from '../../src/stores/subscriptionStore';
import { SubscriptionCycle, SubscriptionDoc, SubscriptionStatus } from '../../src/types';

const CYCLE_SEGMENTS = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
] as const satisfies readonly { value: SubscriptionCycle; label: string }[];

const CYCLE_LABEL: Record<SubscriptionCycle, string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Every 3 months',
  yearly: 'Yearly',
};

const CYCLE_UNIT: Record<SubscriptionCycle, string> = {
  weekly: 'week',
  monthly: 'month',
  quarterly: 'quarter',
  yearly: 'year',
};

function monogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function leaveScreen() {
  if (router.canGoBack()) router.back();
  else router.replace('/(tabs)/subscriptions');
}

export default function SubscriptionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const loading = useSubscriptionStore((s) => s.loading);
  const liveSub = useSubscriptionStore((s) => s.subscriptions.find((x) => x.id === id));
  const currency = profile?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(currency);

  // Keeps the screen rendered while the delete round-trip + back navigation finishes,
  // instead of flashing "not found" when the snapshot drops the document.
  const [deletedSnapshot, setDeletedSnapshot] = useState<SubscriptionDoc | null>(null);
  const sub = liveSub ?? deletedSnapshot ?? undefined;

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [cycle, setCycle] = useState<SubscriptionCycle>('monthly');
  const [nextRenewalDate, setNextRenewalDate] = useState('');
  const [autoRenew, setAutoRenew] = useState(true);
  const [category, setCategory] = useState<CategoryKey>('subscriptions');
  const [notes, setNotes] = useState('');
  const [catOpen, setCatOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  if (!sub || !user) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Subscription" />
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={APP_COLORS.textMuted} />
          </View>
        ) : (
          <EmptyState
            icon={<CircleSlash size={24} color={APP_COLORS.textMuted} strokeWidth={2} />}
            title="Subscription not found"
            subtitle="It may have been deleted on another device."
          >
            <PremiumButton title="Go back" variant="secondary" compact onPress={leaveScreen} />
          </EmptyState>
        )}
      </View>
    );
  }

  const today = todayISO();
  const cat = getCategoryInfo(sub.category);
  const daysLeft = daysUntilISO(sub.nextRenewalDate, today);
  const expired = !sub.autoRenew && sub.nextRenewalDate < today;
  const monthlyEq = monthlyEquivalentMinor(sub.amountMinor, sub.cycle);
  const yearlyEq = yearlyEquivalentMinor(sub.amountMinor, sub.cycle);

  const startEditing = () => {
    // Seed the form from the latest synced values (not the values at mount, which
    // were empty when the screen opened before the store had loaded).
    setName(sub.name);
    setAmountText(minorToDecimalString(sub.amountMinor, currency));
    setCycle(sub.cycle);
    setNextRenewalDate(sub.nextRenewalDate);
    setAutoRenew(sub.autoRenew);
    setCategory(sub.category);
    setNotes(sub.notes ?? '');
    setError(null);
    setEditing(true);
  };

  const runExclusive = async (task: () => Promise<void>, failMsg: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await task();
    } catch (err) {
      Alert.alert('Something went wrong', err instanceof Error ? err.message : failMsg);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (busyRef.current) return;
    const amountMinor = parseToMinor(amountText, currency);
    if (!name.trim()) {
      setError('Give the subscription a name.');
      return;
    }
    if (amountMinor <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }

    let renewal = nextRenewalDate;
    if (renewal < today) {
      if (autoRenew) {
        renewal = rollForwardRenewalDate(renewal, cycle, today);
      } else if (renewal !== sub.nextRenewalDate) {
        setError('The expiry date is in the past. Pick today or a later date.');
        return;
      }
    }

    busyRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await updateSubscription(user.uid, sub.id, {
        name: name.trim(),
        amountMinor,
        cycle,
        nextRenewalDate: renewal,
        // Keep the existing anchor unless the user changed the date or the cycle.
        ...(renewal === sub.nextRenewalDate && cycle === sub.cycle && sub.renewalAnchorDate
          ? { renewalAnchorDate: sub.renewalAnchorDate }
          : {}),
        autoRenew,
        category,
        notes: notes.trim(),
      });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update subscription.');
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const setStatus = (status: SubscriptionStatus) =>
    runExclusive(async () => {
      const patch: Partial<SubscriptionDoc> = { status };
      // Resuming a recurring plan after a pause: move a stale renewal date to the next
      // upcoming cycle so reminders and "renewing soon" are correct immediately.
      if (status === 'active' && sub.autoRenew && sub.nextRenewalDate < today) {
        // Roll from the original anchor so month-end plans (e.g. 31st) don't drift.
        const anchor = sub.renewalAnchorDate ?? sub.nextRenewalDate;
        patch.nextRenewalDate = rollForwardRenewalDate(anchor, sub.cycle, today);
        patch.renewalAnchorDate = anchor;
      }
      await updateSubscription(user.uid, sub.id, patch);
    }, 'Could not update the subscription.');

  const handleResume = () => {
    if (expired) {
      Alert.alert(
        'Term has ended',
        `This fixed-term plan ended on ${formatDisplayDate(sub.nextRenewalDate)}. Set a new expiry date or turn on auto-renew to reactivate it.`,
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Edit plan', onPress: startEditing },
        ]
      );
      return;
    }
    void setStatus('active');
  };

  const handleCancel = () => {
    Alert.alert(
      `Cancel ${sub.name}?`,
      'It will stop counting toward your monthly spend and you will not get renewal reminders. You can reactivate it later.',
      [
        { text: 'Keep it', style: 'cancel' },
        { text: 'Cancel subscription', style: 'destructive', onPress: () => void setStatus('cancelled') },
      ]
    );
  };

  const handleDelete = () => {
    Alert.alert(`Delete ${sub.name}?`, 'This permanently removes the subscription. This cannot be undone.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (busyRef.current) return;
          busyRef.current = true;
          // Firestore applies the delete locally right away but only resolves the promise
          // on server ack (never while offline), so leave immediately and surface failures.
          setDeletedSnapshot(sub);
          leaveScreen();
          deleteSubscription(user.uid, sub.id).catch((err: unknown) => {
            Alert.alert(
              'Could not delete',
              err instanceof Error ? err.message : 'The subscription could not be deleted.'
            );
          });
        },
      },
    ]);
  };

  const formCat = getCategoryInfo(category);

  const statusMeta = (() => {
    if (sub.status === 'paused')
      return {
        icon: <CirclePause size={15} color={APP_COLORS.warning} strokeWidth={2.2} />,
        text: 'Paused, not counted in your spend',
        color: APP_COLORS.warning,
      };
    if (sub.status === 'cancelled')
      return {
        icon: <Ban size={15} color={APP_COLORS.textMuted} strokeWidth={2.2} />,
        text: 'Cancelled',
        color: APP_COLORS.textMuted,
      };
    if (expired)
      return {
        icon: <Hourglass size={15} color={APP_COLORS.danger} strokeWidth={2.2} />,
        text: `Ended ${formatDisplayDate(sub.nextRenewalDate)}`,
        color: APP_COLORS.danger,
      };
    const verb = sub.autoRenew ? 'Renews' : 'Ends';
    const when =
      daysLeft <= 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`;
    return {
      icon: (
        <CalendarClock
          size={15}
          color={daysLeft <= 3 ? APP_COLORS.warning : APP_COLORS.primaryLight}
          strokeWidth={2.2}
        />
      ),
      text: `${verb} ${when}`,
      color: daysLeft <= 3 ? APP_COLORS.warning : APP_COLORS.textSecondary,
    };
  })();

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={editing ? 'Edit subscription' : sub.name}
        subtitle={editing ? undefined : cat.label}
        right={
          editing ? (
            <IconButton accessibilityLabel="Discard changes" onPress={() => setEditing(false)}>
              <X size={17} color={APP_COLORS.text} strokeWidth={2.2} />
            </IconButton>
          ) : (
            <IconButton accessibilityLabel="Edit subscription" onPress={startEditing}>
              <Pencil size={16} color={APP_COLORS.text} strokeWidth={2.2} />
            </IconButton>
          )
        }
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {editing ? (
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            <PremiumInput label="Name" value={name} onChangeText={setName} />
            <PremiumInput
              label="Amount"
              keyboardType="decimal-pad"
              value={amountText}
              onChangeText={setAmountText}
              left={<Text style={styles.currency}>{currencyInfo.symbol}</Text>}
              style={styles.amountInput}
            />

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Billing cycle</Text>
              <SegmentedControl segments={CYCLE_SEGMENTS} value={cycle} onChange={setCycle} />
            </View>

            <DateField
              label={autoRenew ? 'Next renewal date' : 'Expiry date'}
              value={nextRenewalDate}
              onChange={setNextRenewalDate}
            />

            <View style={styles.toggleRow}>
              <IconTile color={APP_COLORS.primary} size={34}>
                <RefreshCcw size={16} color={APP_COLORS.primaryLight} strokeWidth={2.2} />
              </IconTile>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>Auto-renew</Text>
                <Text style={styles.toggleSub}>
                  {autoRenew ? 'Renews automatically every cycle' : 'Fixed term, ends on the date above'}
                </Text>
              </View>
              <Toggle value={autoRenew} onValueChange={setAutoRenew} />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Category</Text>
              <Pressable style={styles.catSelector} onPress={() => setCatOpen(true)}>
                <View style={[styles.catBadge, { backgroundColor: `${formCat.color}1E` }]}>
                  <CategoryIcon category={category} size={16} color={formCat.color} />
                </View>
                <Text style={styles.catText}>{formCat.label}</Text>
                <ChevronRight size={18} color={APP_COLORS.textMuted} />
              </Pressable>
            </View>

            <PremiumInput label="Notes (optional)" value={notes} onChangeText={setNotes} multiline />

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <View style={styles.buttonRow}>
              <PremiumButton
                title="Discard"
                variant="secondary"
                onPress={() => setEditing(false)}
                disabled={saving}
                style={{ flex: 1 }}
              />
              <PremiumButton
                title="Save changes"
                onPress={handleSave}
                loading={saving}
                style={{ flex: 2 }}
              />
            </View>
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <FadeIn index={0}>
              <SpotlightCard
                glow={sub.status === 'active' && !expired}
                innerStyle={[styles.hero, sub.status !== 'active' ? styles.heroDimmed : null]}
              >
                <View style={styles.heroTop}>
                  <IconTile color={cat.color} size={48}>
                    <Text style={[styles.monogram, { color: cat.color }]}>{monogram(sub.name)}</Text>
                  </IconTile>
                  <View style={[styles.statusPill, { borderColor: `${statusMeta.color}40` }]}>
                    {statusMeta.icon}
                    <Text style={[styles.statusText, { color: statusMeta.color }]}>
                      {statusMeta.text}
                    </Text>
                  </View>
                </View>

                <View style={{ gap: 2 }}>
                  <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>
                    {formatMinor(sub.amountMinor, currency)}
                    <Text style={styles.heroUnit}> / {CYCLE_UNIT[sub.cycle]}</Text>
                  </Text>
                  {sub.cycle !== 'monthly' ? (
                    <Text style={styles.heroHint}>
                      About {formatMinor(monthlyEq, currency)} a month
                    </Text>
                  ) : null}
                </View>

                <View style={styles.heroFooter}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.footLabel}>
                      {sub.autoRenew ? 'Next renewal' : 'Expires'}
                    </Text>
                    <Text style={styles.footValue}>{formatDisplayDate(sub.nextRenewalDate)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.footLabel}>Per year</Text>
                    <Text style={styles.footValue}>{formatMinor(yearlyEq, currency)}</Text>
                  </View>
                </View>
              </SpotlightCard>
            </FadeIn>

            <FadeIn index={1}>
              <ListGroup title="Details">
                <ListRow title="Billing cycle" value={CYCLE_LABEL[sub.cycle]} />
                <ListRow
                  title={sub.autoRenew ? 'Next renewal' : 'Expiry date'}
                  value={formatDisplayDate(sub.nextRenewalDate)}
                />
                <ListRow
                  title="Auto-renew"
                  value={sub.autoRenew ? 'On' : 'Off'}
                  valueColor={sub.autoRenew ? APP_COLORS.primaryLight : APP_COLORS.textMuted}
                />
                <ListRow
                  title="Category"
                  value={cat.label}
                  left={
                    <IconTile color={cat.color} size={30}>
                      <CategoryIcon category={sub.category} size={14} color={cat.color} />
                    </IconTile>
                  }
                />
                {sub.notes ? <ListRow title="Notes" subtitle={sub.notes} /> : null}
              </ListGroup>
            </FadeIn>

            <FadeIn index={2}>
              <ListGroup title="Manage">
                {sub.status === 'active' ? (
                  <ListRow
                    title="Pause"
                    subtitle="Stop counting it without losing the details"
                    chevron={false}
                    onPress={() => void setStatus('paused')}
                    left={
                      <IconTile color={APP_COLORS.warning} size={30}>
                        <CirclePause size={15} color={APP_COLORS.warning} strokeWidth={2.2} />
                      </IconTile>
                    }
                  />
                ) : (
                  <ListRow
                    title={sub.status === 'paused' ? 'Resume' : 'Reactivate'}
                    subtitle="Count it toward your spend again"
                    chevron={false}
                    onPress={handleResume}
                    left={
                      <IconTile color={APP_COLORS.primary} size={30}>
                        <CirclePlay size={15} color={APP_COLORS.primaryLight} strokeWidth={2.2} />
                      </IconTile>
                    }
                  />
                )}
                {sub.status !== 'cancelled' ? (
                  <ListRow
                    title="Cancel subscription"
                    subtitle="Mark it as cancelled with the provider"
                    destructive
                    chevron={false}
                    onPress={handleCancel}
                    left={
                      <IconTile color={APP_COLORS.danger} size={30}>
                        <Ban size={15} color={APP_COLORS.danger} strokeWidth={2.2} />
                      </IconTile>
                    }
                  />
                ) : null}
              </ListGroup>
            </FadeIn>

            <FadeIn index={3}>
              <PremiumButton
                title="Delete subscription"
                variant="destructive"
                icon={<Trash2 size={16} color={APP_COLORS.danger} strokeWidth={2.2} />}
                onPress={handleDelete}
                disabled={busy || !!deletedSnapshot}
              />
            </FadeIn>

            {busy && !deletedSnapshot ? (
              <View style={styles.busyRow}>
                <ActivityIndicator size="small" color={APP_COLORS.textMuted} />
                <Text style={styles.busyText}>Updating…</Text>
              </View>
            ) : sub.status === 'active' && !expired ? (
              <View style={styles.busyRow}>
                <CircleCheck size={13} color={APP_COLORS.textMuted} strokeWidth={2.2} />
                <Text style={styles.busyText}>Counted in your monthly subscription spend</Text>
              </View>
            ) : null}
          </ScrollView>
        )}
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
  screen: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 16,
    gap: 18,
    paddingBottom: 48,
  },
  hero: {
    padding: 20,
    gap: 18,
  },
  heroDimmed: {
    opacity: 0.75,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  monogram: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: APP_COLORS.surfaceElevated,
    flexShrink: 1,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  heroAmount: {
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -1.1,
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  heroUnit: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: APP_COLORS.textMuted,
  },
  heroHint: {
    fontSize: 13,
    color: APP_COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  heroFooter: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.borderSubtle,
  },
  footLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: APP_COLORS.textMuted,
  },
  footValue: {
    marginTop: 3,
    fontSize: 15,
    fontWeight: '700',
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  busyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  busyText: {
    fontSize: 12,
    color: APP_COLORS.textMuted,
  },
  currency: {
    fontSize: 17,
    fontWeight: '600',
    color: APP_COLORS.textMuted,
  },
  amountInput: {
    fontSize: 17,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
    color: APP_COLORS.textSecondary,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  toggleTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: APP_COLORS.text,
  },
  toggleSub: {
    fontSize: 12,
    color: APP_COLORS.textMuted,
    marginTop: 2,
  },
  catSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 14,
  },
  catBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: APP_COLORS.text,
  },
  errorText: {
    color: APP_COLORS.danger,
    fontSize: 13,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
});

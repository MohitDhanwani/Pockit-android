import { router } from 'expo-router';
import { ChevronRight, RefreshCcw } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import {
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
import { ScreenHeader } from '../../src/components/ScreenHeader';
import {
  IconTile,
  PremiumButton,
  PremiumInput,
  SectionLabel,
  SegmentedControl,
  Toggle,
} from '../../src/components/ui';
import { CategoryIcon, CategoryKey, getCategoryInfo } from '../../src/constants/categories';
import { getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS } from '../../src/constants/theme';
import { todayISO } from '../../src/lib/dates';
import { formatMinor, parseToMinor } from '../../src/lib/money';
import { monthlyEquivalentMinor, rollForwardRenewalDate } from '../../src/lib/subscriptions';
import { addSubscription } from '../../src/services/subscriptions';
import { useAuthStore } from '../../src/stores/authStore';
import { useProfileStore } from '../../src/stores/profileStore';
import { SubscriptionCycle } from '../../src/types';
import { userMessage } from '../../src/lib/userError';

const QUICK_PICKS: readonly { name: string; mark: string; color: string }[] = [
  { name: 'Netflix', mark: 'N', color: '#F87171' },
  { name: 'Spotify', mark: 'S', color: '#34D399' },
  { name: 'Prime', mark: 'P', color: '#38BDF8' },
  { name: 'YouTube Premium', mark: 'YT', color: '#FB7185' },
  { name: 'iCloud', mark: 'iC', color: '#60A5FA' },
  { name: 'ChatGPT', mark: 'AI', color: '#2DD4BF' },
  { name: 'Disney+', mark: 'D+', color: '#818CF8' },
  { name: 'Apple Music', mark: 'AM', color: '#F472B6' },
];

const CYCLE_SEGMENTS = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
] as const satisfies readonly { value: SubscriptionCycle; label: string }[];

export default function AddSubscriptionScreen() {
  const user = useAuthStore((s) => s.user);
  const profile = useProfileStore((s) => s.profile);
  const currency = profile?.currency ?? 'INR';
  const currencyInfo = getCurrencyInfo(currency);

  const [name, setName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [cycle, setCycle] = useState<SubscriptionCycle>('monthly');
  const [nextRenewalDate, setNextRenewalDate] = useState(todayISO());
  const [autoRenew, setAutoRenew] = useState(true);
  const [category, setCategory] = useState<CategoryKey>('subscriptions');
  const [notes, setNotes] = useState('');
  const [catOpen, setCatOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savingRef = useRef(false);

  const catInfo = getCategoryInfo(category);
  const amountMinor = parseToMinor(amountText, currency);
  const monthlyEq = amountMinor > 0 ? monthlyEquivalentMinor(amountMinor, cycle) : 0;

  const handleSave = async () => {
    if (savingRef.current) return;
    if (!user) {
      setError('You are signed out. Sign in again to save.');
      return;
    }
    if (!name.trim()) {
      setError('Give the subscription a name.');
      return;
    }
    if (amountMinor <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }

    const today = todayISO();
    let renewal = nextRenewalDate;
    if (renewal < today) {
      if (!autoRenew) {
        setError('The expiry date is in the past. Pick today or a later date.');
        return;
      }
      // A past start date on a recurring plan means the next charge is the next cycle
      // boundary after today; the background roll-forward only runs once per session.
      renewal = rollForwardRenewalDate(renewal, cycle, today);
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await addSubscription(user.uid, {
        name: name.trim(),
        amountMinor,
        cycle,
        nextRenewalDate: renewal,
        autoRenew,
        category,
        status: 'active',
        notes: notes.trim() || undefined,
      });
      router.back();
    } catch (err) {
      setError(userMessage(err, 'Failed to save subscription.'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="New subscription" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View>
            <SectionLabel>Quick pick</SectionLabel>
            <View style={styles.grid}>
              {QUICK_PICKS.map((pick) => {
                const selected = name.trim() === pick.name;
                return (
                  <Pressable
                    key={pick.name}
                    onPress={() => setName(pick.name)}
                    style={({ pressed }) => [
                      styles.tile,
                      selected ? styles.tileSelected : null,
                      pressed ? styles.tilePressed : null,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <IconTile color={pick.color} size={36}>
                      <Text style={[styles.mark, { color: pick.color }]}>{pick.mark}</Text>
                    </IconTile>
                    <Text style={styles.tileLabel} numberOfLines={1}>
                      {pick.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <PremiumInput
            label="Name"
            placeholder="e.g. Netflix"
            value={name}
            onChangeText={setName}
            returnKeyType="next"
          />

          <PremiumInput
            label="Amount"
            placeholder="0"
            keyboardType="decimal-pad"
            value={amountText}
            onChangeText={setAmountText}
            left={<Text style={styles.currency}>{currencyInfo.symbol}</Text>}
            style={styles.amountInput}
            helper={
              monthlyEq > 0 && cycle !== 'monthly'
                ? `About ${formatMinor(monthlyEq, currency)} a month`
                : undefined
            }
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
              <View style={[styles.catBadge, { backgroundColor: `${catInfo.color}1E` }]}>
                <CategoryIcon category={category} size={16} color={catInfo.color} />
              </View>
              <Text style={styles.catText}>{catInfo.label}</Text>
              <ChevronRight size={18} color={APP_COLORS.textMuted} />
            </Pressable>
          </View>

          <PremiumInput
            label="Notes (optional)"
            placeholder="Shared with family, billed to card ending 42..."
            value={notes}
            onChangeText={setNotes}
            multiline
          />

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <PremiumButton title="Save subscription" onPress={handleSave} loading={saving} />
        </ScrollView>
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
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 48,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    width: '22%',
    flexGrow: 1,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderRadius: 14,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
  },
  tileSelected: {
    borderColor: APP_COLORS.text,
    backgroundColor: APP_COLORS.surfaceElevated,
  },
  tilePressed: {
    opacity: 0.8,
  },
  mark: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  tileLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: APP_COLORS.textSecondary,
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
});

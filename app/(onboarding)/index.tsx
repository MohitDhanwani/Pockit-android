import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  BellRing,
  Check,
  PieChart,
  PiggyBank,
  Repeat,
  Sparkles,
  Users,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pill } from '../../src/components/ui/Pill';
import { PremiumButton } from '../../src/components/ui/PremiumButton';
import { PremiumInput } from '../../src/components/ui/PremiumInput';
import { SpotlightCard } from '../../src/components/ui/SpotlightCard';
import { CATEGORIES, CategoryIcon, CategoryKey } from '../../src/constants/categories';
import { CURRENCIES, DEFAULT_CURRENCY, getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS } from '../../src/constants/theme';
import { formatMinor, minorToDecimalString, parseToMinor } from '../../src/lib/money';
import { updateUserProfile } from '../../src/services/auth';
import { requestNotificationPermissions } from '../../src/services/notifications';
import { useAuthStore } from '../../src/stores/authStore';
import { AppGoal } from '../../src/types';
import { userMessage } from '../../src/lib/userError';

const TOTAL_STEPS = 9;

const GOAL_OPTIONS: { key: AppGoal; label: string; icon: typeof PieChart }[] = [
  { key: 'track_spending', label: 'Track spending', icon: PieChart },
  { key: 'split_friends', label: 'Split with friends', icon: Users },
  { key: 'track_subscriptions', label: 'Track subscriptions', icon: Repeat },
  { key: 'save_more', label: 'Save more', icon: PiggyBank },
];

export default function OnboardingScreen() {
  const user = useAuthStore((s) => s.user);
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [incomeText, setIncomeText] = useState('');
  const [savingsPercent, setSavingsPercent] = useState(20);
  const [budgetText, setBudgetText] = useState('');
  const [funMoneyText, setFunMoneyText] = useState('');
  const [goals, setGoals] = useState<AppGoal[]>(['track_spending']);
  const [topCategories, setTopCategories] = useState<CategoryKey[]>(['food_dining', 'groceries']);
  const [notifGranted, setNotifGranted] = useState<boolean | null>(null);

  const currencyInfo = getCurrencyInfo(currency);
  const incomeMinor = parseToMinor(incomeText, currency);
  const budgetMinor = parseToMinor(budgetText, currency);
  const funMoneyMinor = parseToMinor(funMoneyText, currency);

  const maxRecommendedBudgetMinor =
    incomeMinor > 0 ? Math.round(incomeMinor * (1 - savingsPercent / 100)) : 0;
  const budgetExceedsHint = incomeMinor > 0 && budgetMinor > maxRecommendedBudgetMinor;

  const canGoNext = (): boolean => {
    if (step === 2) return Boolean(currency);
    if (step === 5) return budgetMinor > 0;
    if (step === 7) return goals.length >= 1;
    if (step === 8) return topCategories.length >= 1 && topCategories.length <= 5;
    return true;
  };

  const handleNext = () => {
    setError(null);
    if (!canGoNext()) {
      if (step === 5) setError('Please enter your monthly spending budget.');
      if (step === 7) setError('Pick at least one goal.');
      if (step === 8) setError('Pick 1 to 5 top spending categories.');
      return;
    }

    if (step === 5 && !funMoneyText && incomeMinor > 0) {
      const suggested = Math.round(incomeMinor * 0.1);
      setFunMoneyText(minorToDecimalString(suggested, currency));
    }

    if (step < TOTAL_STEPS) {
      setStep(step + 1);
    }
  };

  const handleBack = () => {
    setError(null);
    if (step > 1) setStep(step - 1);
  };

  const handleFinish = async () => {
    if (!user) return;
    setSaving(true);
    setError(null);
    try {
      await updateUserProfile(user.uid, {
        currency,
        onboardingCompleted: true,
        profile: {
          ...(incomeMinor > 0 ? { monthlyIncomeMinor: incomeMinor } : {}),
          savingsGoalPercent: savingsPercent,
          monthlyBudgetMinor: budgetMinor,
          ...(funMoneyMinor > 0 ? { funMoneyMinor } : {}),
          goals,
          topCategories,
        },
      });
      router.replace('/(tabs)');
    } catch (err) {
      setError(userMessage(err, 'Failed to save onboarding.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleGoal = (goal: AppGoal) => {
    setGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const toggleCategory = (key: CategoryKey) => {
    setTopCategories((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 5) return prev;
      return [...prev, key];
    });
  };

  const handleRequestNotif = async () => {
    const granted = await requestNotificationPermissions();
    setNotifGranted(granted);
  };

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['rgba(16, 185, 129, 0.12)', 'transparent']}
        style={styles.topGlow}
      />
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.stepRow}>
            <Text style={styles.stepText}>
              STEP {step} OF {TOTAL_STEPS}
            </Text>
            <Text style={styles.stepPct}>{Math.round((step / TOTAL_STEPS) * 100)}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${(step / TOTAL_STEPS) * 100}%` }]} />
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step === 1 && (
            <View style={styles.stepBox}>
              <View style={styles.heroIcon}>
                <Sparkles size={26} color={APP_COLORS.primary} strokeWidth={2} />
              </View>
              <Text style={styles.heading}>
                Welcome, {user?.displayName?.split(' ')[0] || 'there'}.
              </Text>
              <Text style={styles.body}>
                Let&apos;s set up Pockit in under a minute — personal spending,
                shared bills, subscriptions, and guilt-free fun money.
              </Text>
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepBox}>
              <Text style={styles.heading}>Pick your currency</Text>
              <Text style={styles.body}>
                Default is INR (₹). One currency per account — changeable in Settings.
              </Text>
              <View style={{ gap: 8, marginTop: 4 }}>
                {CURRENCIES.map((c) => {
                  const active = currency === c.code;
                  return (
                    <Pressable
                      key={c.code}
                      onPress={() => setCurrency(c.code)}
                      style={[styles.selectRow, active ? styles.selectRowActive : null]}
                    >
                      <Text style={[styles.currencySymbol, active ? { color: '#09090B' } : null]}>
                        {c.symbol}
                      </Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.selectTitle, active ? { color: '#09090B' } : null]}>
                          {c.code} · {c.name}
                        </Text>
                      </View>
                      {active ? <Check size={18} color="#09090B" strokeWidth={2.5} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {step === 3 && (
            <View style={styles.stepBox}>
              <Text style={styles.heading}>Monthly income (optional)</Text>
              <Text style={styles.body}>
                Helps us suggest a balanced monthly budget and fun-money allowance.
              </Text>
              <PremiumInput
                label={`Monthly income (${currencyInfo.symbol})`}
                keyboardType="decimal-pad"
                value={incomeText}
                onChangeText={setIncomeText}
                placeholder="e.g. 80000"
              />
            </View>
          )}

          {step === 4 && (
            <View style={styles.stepBox}>
              <Text style={styles.heading}>Savings goal</Text>
              <Text style={styles.body}>
                Target percentage of income to set aside each month (0% to 60%).
              </Text>
              <SpotlightCard glow>
                <View style={styles.stepperRow}>
                  <PremiumButton
                    title="-5%"
                    variant="secondary"
                    compact
                    onPress={() => setSavingsPercent((p) => Math.max(0, p - 5))}
                  />
                  <Text style={styles.percentDisplay}>{savingsPercent}%</Text>
                  <PremiumButton
                    title="+5%"
                    variant="secondary"
                    compact
                    onPress={() => setSavingsPercent((p) => Math.min(60, p + 5))}
                  />
                </View>
              </SpotlightCard>
              <View style={styles.chipWrap}>
                {[0, 10, 20, 30, 40, 50, 60].map((val) => (
                  <Pill
                    key={val}
                    label={`${val}%`}
                    active={savingsPercent === val}
                    onPress={() => setSavingsPercent(val)}
                  />
                ))}
              </View>
            </View>
          )}

          {step === 5 && (
            <View style={styles.stepBox}>
              <Text style={styles.heading}>Monthly spending budget</Text>
              <Text style={styles.body}>One overall monthly target for your spending.</Text>
              <PremiumInput
                label={`Monthly budget (${currencyInfo.symbol}) *`}
                keyboardType="decimal-pad"
                value={budgetText}
                onChangeText={setBudgetText}
                placeholder="e.g. 45000"
              />
              {budgetExceedsHint ? (
                <View style={styles.hintCard}>
                  <Text style={styles.hintText}>
                    Heads up: this exceeds your income minus {savingsPercent}% savings (
                    {formatMinor(maxRecommendedBudgetMinor, currency)}).
                  </Text>
                </View>
              ) : null}
            </View>
          )}

          {step === 6 && (
            <View style={styles.stepBox}>
              <Text style={styles.heading}>Guilt-free fun money</Text>
              <Text style={styles.body}>
                Money you can spend on enjoying life with zero guilt.
                {incomeMinor > 0
                  ? ` Suggested: ${formatMinor(Math.round(incomeMinor * 0.1), currency)} (10% of income).`
                  : ''}
              </Text>
              <PremiumInput
                label={`Fun money per month (${currencyInfo.symbol})`}
                keyboardType="decimal-pad"
                value={funMoneyText}
                onChangeText={setFunMoneyText}
                placeholder="e.g. 8000"
              />
            </View>
          )}

          {step === 7 && (
            <View style={styles.stepBox}>
              <Text style={styles.heading}>What do you want from the app?</Text>
              <Text style={styles.body}>Pick at least one.</Text>
              <View style={styles.chipWrap}>
                {GOAL_OPTIONS.map((g) => {
                  const active = goals.includes(g.key);
                  const IconComp = g.icon;
                  return (
                    <Pill
                      key={g.key}
                      label={g.label}
                      active={active}
                      onPress={() => toggleGoal(g.key)}
                      icon={
                        <IconComp
                          size={15}
                          color={active ? '#09090B' : APP_COLORS.textSecondary}
                          strokeWidth={2}
                        />
                      }
                    />
                  );
                })}
              </View>
            </View>
          )}

          {step === 8 && (
            <View style={styles.stepBox}>
              <Text style={styles.heading}>Top spending categories</Text>
              <Text style={styles.body}>
                Select 1 to 5 categories you spend on most ({topCategories.length}/5).
              </Text>
              <View style={styles.chipWrap}>
                {CATEGORIES.map((cat) => {
                  const active = topCategories.includes(cat.key);
                  return (
                    <Pill
                      key={cat.key}
                      label={cat.label}
                      active={active}
                      onPress={() => toggleCategory(cat.key)}
                      icon={
                        <CategoryIcon
                          category={cat.key}
                          size={15}
                          color={active ? '#09090B' : cat.color}
                        />
                      }
                    />
                  );
                })}
              </View>
            </View>
          )}

          {step === 9 && (
            <View style={styles.stepBox}>
              <View style={styles.heroIcon}>
                <BellRing size={26} color={APP_COLORS.primary} strokeWidth={2} />
              </View>
              <Text style={styles.heading}>Renewal reminders</Text>
              <Text style={styles.body}>
                Get notified before subscriptions renew or expire. You can skip this and enable it
                later.
              </Text>
              <PremiumButton
                title={
                  notifGranted === true
                    ? 'Notifications Enabled'
                    : notifGranted === false
                    ? 'Permission Denied (Can Enable in Settings)'
                    : 'Enable Renewal Reminders'
                }
                variant={notifGranted === true ? 'emerald' : 'secondary'}
                onPress={handleRequestNotif}
              />
            </View>
          )}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </ScrollView>

        <View style={styles.footer}>
          {step > 1 ? (
            <PremiumButton title="Back" variant="ghost" onPress={handleBack} disabled={saving} />
          ) : (
            <View />
          )}
          {step < TOTAL_STEPS ? (
            <PremiumButton title="Continue" variant="primary" onPress={handleNext} />
          ) : (
            <PremiumButton
              title="Finish Setup"
              variant="emerald"
              onPress={handleFinish}
              loading={saving}
            />
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  topGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 240,
  },
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 8,
  },
  stepRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: APP_COLORS.textMuted,
  },
  stepPct: {
    fontSize: 12,
    fontWeight: '600',
    color: APP_COLORS.primaryLight,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: APP_COLORS.surfaceElevated,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: APP_COLORS.primary,
    borderRadius: 2,
  },
  content: {
    padding: 20,
    flexGrow: 1,
  },
  stepBox: {
    gap: 14,
  },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: APP_COLORS.primaryContainer,
    borderWidth: 1,
    borderColor: APP_COLORS.borderGlow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: APP_COLORS.text,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: APP_COLORS.textMuted,
  },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: APP_COLORS.surface,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  selectRowActive: {
    backgroundColor: '#FAFAFA',
    borderColor: '#FAFAFA',
  },
  currencySymbol: {
    width: 34,
    fontSize: 16,
    fontWeight: '700',
    color: APP_COLORS.primaryLight,
    textAlign: 'center',
  },
  selectTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: APP_COLORS.text,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  percentDisplay: {
    fontSize: 34,
    fontWeight: '800',
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  hintCard: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: APP_COLORS.warningContainer,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  hintText: {
    fontSize: 13,
    color: APP_COLORS.warning,
  },
  errorText: {
    color: APP_COLORS.danger,
    fontSize: 13,
    marginTop: 8,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.borderSubtle,
    backgroundColor: APP_COLORS.background,
  },
});

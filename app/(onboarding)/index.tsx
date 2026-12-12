import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Chip,
  HelperText,
  Icon,
  ProgressBar,
  RadioButton,
  Surface,
  Text,
  TextInput,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CATEGORIES, CategoryKey } from '../../src/constants/categories';
import { CURRENCIES, DEFAULT_CURRENCY, getCurrencyInfo } from '../../src/constants/currencies';
import { APP_COLORS } from '../../src/constants/theme';
import { formatMinor, minorToDecimalString, parseToMinor } from '../../src/lib/money';
import { updateUserProfile } from '../../src/services/auth';
import { requestNotificationPermissions } from '../../src/services/notifications';
import { useAuthStore } from '../../src/stores/authStore';
import { AppGoal } from '../../src/types';

const TOTAL_STEPS = 9;

const GOAL_OPTIONS: Array<{ key: AppGoal; label: string; icon: string }> = [
  { key: 'track_spending', label: 'Track spending', icon: 'chart-donut' },
  { key: 'split_friends', label: 'Split with friends', icon: 'account-group' },
  { key: 'track_subscriptions', label: 'Track subscriptions', icon: 'repeat' },
  { key: 'save_more', label: 'Save more', icon: 'piggy-bank' },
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
  const budgetExceedsHint =
    incomeMinor > 0 && budgetMinor > maxRecommendedBudgetMinor;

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

    // Pre-fill suggested fun money (10% of income) when entering step 6 if empty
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
      setError(err instanceof Error ? err.message : 'Failed to save onboarding.');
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
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text variant="labelMedium" style={styles.stepText}>
          Step {step} of {TOTAL_STEPS}
        </Text>
        <ProgressBar progress={step / TOTAL_STEPS} color={APP_COLORS.primary} style={styles.progress} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {step === 1 && (
          <View style={styles.stepBox}>
            <Icon source="hand-wave-outline" size={48} color={APP_COLORS.primary} />
            <Text variant="headlineSmall" style={styles.heading}>
              Welcome, {user?.displayName?.split(' ')[0] || 'there'}!
            </Text>
            <Text variant="bodyLarge" style={styles.body}>
              Let&apos;s set up your whole money picture in under a minute: personal spending,
              shared bills with friends, subscriptions, and a guilt-free fun money plan.
            </Text>
          </View>
        )}

        {step === 2 && (
          <View style={styles.stepBox}>
            <Text variant="headlineSmall" style={styles.heading}>
              Pick your currency
            </Text>
            <Text variant="bodyMedium" style={styles.body}>
              Default is INR (₹). You can change this later in Settings.
            </Text>
            <RadioButton.Group onValueChange={setCurrency} value={currency}>
              {CURRENCIES.map((c) => (
                <RadioButton.Item
                  key={c.code}
                  label={`${c.symbol}  ${c.code} — ${c.name}`}
                  value={c.code}
                />
              ))}
            </RadioButton.Group>
          </View>
        )}

        {step === 3 && (
          <View style={styles.stepBox}>
            <Text variant="headlineSmall" style={styles.heading}>
              Monthly income (optional)
            </Text>
            <Text variant="bodyMedium" style={styles.body}>
              Helps us suggest a realistic budget and fun-money allowance.
            </Text>
            <TextInput
              mode="outlined"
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
            <Text variant="headlineSmall" style={styles.heading}>
              Savings goal: {savingsPercent}%
            </Text>
            <Text variant="bodyMedium" style={styles.body}>
              Choose how much of your income you aim to save each month (0% to 60%).
            </Text>
            <View style={styles.stepperRow}>
              <Button
                mode="outlined"
                onPress={() => setSavingsPercent((p) => Math.max(0, p - 5))}
              >
                -5%
              </Button>
              <Text variant="headlineMedium" style={styles.percentDisplay}>
                {savingsPercent}%
              </Text>
              <Button
                mode="outlined"
                onPress={() => setSavingsPercent((p) => Math.min(60, p + 5))}
              >
                +5%
              </Button>
            </View>
            <View style={styles.chipWrap}>
              {[0, 10, 20, 30, 40, 50, 60].map((val) => (
                <Chip
                  key={val}
                  selected={savingsPercent === val}
                  onPress={() => setSavingsPercent(val)}
                >
                  {val}%
                </Chip>
              ))}
            </View>
          </View>
        )}

        {step === 5 && (
          <View style={styles.stepBox}>
            <Text variant="headlineSmall" style={styles.heading}>
              Monthly spending budget
            </Text>
            <Text variant="bodyMedium" style={styles.body}>
              One overall monthly target for your spending.
            </Text>
            <TextInput
              mode="outlined"
              label={`Monthly budget (${currencyInfo.symbol}) *`}
              keyboardType="decimal-pad"
              value={budgetText}
              onChangeText={setBudgetText}
              placeholder="e.g. 45000"
            />
            {budgetExceedsHint ? (
              <Surface style={styles.hintCard} elevation={0}>
                <Text variant="bodySmall" style={{ color: APP_COLORS.warning }}>
                  Heads up: this exceeds your income minus {savingsPercent}% savings (
                  {formatMinor(maxRecommendedBudgetMinor, currency)}).
                </Text>
              </Surface>
            ) : null}
          </View>
        )}

        {step === 6 && (
          <View style={styles.stepBox}>
            <Text variant="headlineSmall" style={styles.heading}>
              Guilt-free fun money (optional)
            </Text>
            <Text variant="bodyMedium" style={styles.body}>
              Money you can spend on enjoying life with zero guilt.
              {incomeMinor > 0
                ? ` Suggested: ${formatMinor(Math.round(incomeMinor * 0.1), currency)} (10% of income).`
                : ''}
            </Text>
            <TextInput
              mode="outlined"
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
            <Text variant="headlineSmall" style={styles.heading}>
              What do you want from the app?
            </Text>
            <Text variant="bodyMedium" style={styles.body}>
              Pick at least one.
            </Text>
            <View style={styles.chipWrap}>
              {GOAL_OPTIONS.map((g) => (
                <Chip
                  key={g.key}
                  selected={goals.includes(g.key)}
                  showSelectedOverlay
                  icon={g.icon}
                  onPress={() => toggleGoal(g.key)}
                >
                  {g.label}
                </Chip>
              ))}
            </View>
          </View>
        )}

        {step === 8 && (
          <View style={styles.stepBox}>
            <Text variant="headlineSmall" style={styles.heading}>
              Top spending categories
            </Text>
            <Text variant="bodyMedium" style={styles.body}>
              Select 1 to 5 categories you spend on most ({topCategories.length}/5).
            </Text>
            <View style={styles.chipWrap}>
              {CATEGORIES.map((cat) => (
                <Chip
                  key={cat.key}
                  selected={topCategories.includes(cat.key)}
                  showSelectedOverlay
                  icon={cat.icon}
                  onPress={() => toggleCategory(cat.key)}
                >
                  {cat.label}
                </Chip>
              ))}
            </View>
          </View>
        )}

        {step === 9 && (
          <View style={styles.stepBox}>
            <Icon source="bell-ring-outline" size={48} color={APP_COLORS.primary} />
            <Text variant="headlineSmall" style={styles.heading}>
              Renewal reminders
            </Text>
            <Text variant="bodyMedium" style={styles.body}>
              Get notified before subscriptions renew or expire. You can skip this and enable it
              later.
            </Text>
            <Button
              mode="outlined"
              icon="bell-check-outline"
              onPress={handleRequestNotif}
              style={{ marginTop: 8 }}
            >
              {notifGranted === true
                ? 'Notifications Enabled'
                : notifGranted === false
                ? 'Permission Denied (Can Enable in Settings)'
                : 'Enable Renewal Reminders'}
            </Button>
          </View>
        )}

        {error ? (
          <HelperText type="error" visible style={{ marginTop: 8 }}>
            {error}
          </HelperText>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {step > 1 ? (
          <Button mode="text" onPress={handleBack} disabled={saving}>
            Back
          </Button>
        ) : (
          <View />
        )}
        {step < TOTAL_STEPS ? (
          <Button mode="contained" onPress={handleNext}>
            Next
          </Button>
        ) : (
          <Button mode="contained" onPress={handleFinish} loading={saving} disabled={saving}>
            Finish Setup
          </Button>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  stepText: {
    color: APP_COLORS.textMuted,
    marginBottom: 6,
  },
  progress: {
    height: 6,
    borderRadius: 3,
  },
  content: {
    padding: 20,
    flexGrow: 1,
  },
  stepBox: {
    gap: 12,
  },
  heading: {
    fontWeight: '700',
    color: APP_COLORS.text,
  },
  body: {
    color: APP_COLORS.textMuted,
    lineHeight: 22,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 8,
  },
  percentDisplay: {
    fontWeight: '700',
    color: APP_COLORS.primary,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  hintCard: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: APP_COLORS.warningContainer,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.border,
    backgroundColor: APP_COLORS.surface,
  },
});

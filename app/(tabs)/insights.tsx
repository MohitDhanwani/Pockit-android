import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Card, Chip, Icon, Surface, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { APP_COLORS } from '../../src/constants/theme';
import { formatMinor } from '../../src/lib/money';
import { useProfileStore } from '../../src/stores/profileStore';

const TEASER_ITEMS = [
  {
    icon: 'magnify-scan',
    text: 'See which spends were not worth it, without guilt trips.',
  },
  {
    icon: 'party-popper',
    text: 'Your fun money is protected. Enjoying life is part of the plan.',
  },
  {
    icon: 'trending-up',
    text: 'Find out what a small SIP could have grown into, and learn investing as you go.',
  },
];

export default function InsightsComingSoonScreen() {
  const profile = useProfileStore((s) => s.profile);
  const currency = profile?.currency ?? 'INR';

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.badgeRow}>
          <Chip icon="lightbulb-on-outline" style={styles.badge}>
            Coming soon
          </Chip>
        </View>

        <Text variant="headlineMedium" style={styles.heading}>
          Your money, understood
        </Text>

        <View style={styles.list}>
          {TEASER_ITEMS.map((item, idx) => (
            <Surface key={idx} style={styles.teaserCard} elevation={1}>
              <View style={styles.iconCircle}>
                <Icon source={item.icon} size={24} color={APP_COLORS.primary} />
              </View>
              <Text variant="bodyLarge" style={styles.teaserText}>
                {item.text}
              </Text>
            </Surface>
          ))}
        </View>

        {profile && (
          <Card style={styles.planCard}>
            <Card.Title title="Your saved plan" />
            <Card.Content style={{ gap: 6 }}>
              <Text variant="bodyMedium">
                Savings goal: <Text style={styles.bold}>{profile.profile.savingsGoalPercent}%</Text>
              </Text>
              {profile.profile.funMoneyMinor ? (
                <Text variant="bodyMedium">
                  Guilt-free fun money:{' '}
                  <Text style={styles.bold}>
                    {formatMinor(profile.profile.funMoneyMinor, currency)} / month
                  </Text>
                </Text>
              ) : null}
            </Card.Content>
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  content: {
    padding: 20,
    gap: 16,
  },
  badgeRow: {
    flexDirection: 'row',
  },
  badge: {
    backgroundColor: APP_COLORS.primaryContainer,
  },
  heading: {
    fontWeight: '700',
    color: APP_COLORS.text,
  },
  list: {
    gap: 12,
  },
  teaserCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 12,
    backgroundColor: APP_COLORS.surface,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: APP_COLORS.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teaserText: {
    flex: 1,
    color: APP_COLORS.text,
    lineHeight: 22,
  },
  planCard: {
    backgroundColor: APP_COLORS.surface,
  },
  bold: {
    fontWeight: '700',
  },
});

import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  BellRing,
  Brain,
  ChartLine,
  Lock,
  PartyPopper,
  PiggyBank,
  Settings2,
  Sparkle,
} from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  FadeIn,
  IconButton,
  IconTile,
  SectionLabel,
  SpotlightCard,
  TabHeader,
} from '../../src/components/ui';
import { APP_COLORS } from '../../src/constants/theme';
import { formatMinor } from '../../src/lib/money';
import { useProfileStore } from '../../src/stores/profileStore';

const PREVIEWS = [
  {
    key: 'worth-it',
    icon: Brain,
    color: '#A78BFA',
    title: 'Worth it?',
    text: 'Spot the spends that did not feel worth it. No guilt trips, just patterns.',
    bars: [0.82, 0.56, 0.34],
  },
  {
    key: 'what-if',
    icon: ChartLine,
    color: APP_COLORS.primary,
    title: 'What-if investing',
    text: 'See what a small monthly SIP could have grown into, and learn as you go.',
    bars: [0.3, 0.48, 0.66, 0.9],
  },
  {
    key: 'nudges',
    icon: BellRing,
    color: '#FBBF24',
    title: 'Gentle nudges',
    text: 'A heads-up before a category drifts past what you planned for it.',
    bars: [0.7, 0.44],
  },
] as const;

export default function InsightsComingSoonScreen() {
  const profile = useProfileStore((s) => s.profile);
  const currency = profile?.currency ?? 'INR';
  const plan = profile?.profile;

  const savingsPct = plan ? Math.max(0, Math.min(100, plan.savingsGoalPercent || 0)) : 0;
  const savingsMinor =
    plan?.monthlyIncomeMinor && savingsPct > 0
      ? Math.round((plan.monthlyIncomeMinor * savingsPct) / 100)
      : 0;
  const funMoney = plan?.funMoneyMinor ?? 0;

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['rgba(129, 140, 248, 0.16)', 'rgba(16, 185, 129, 0.06)', 'transparent']}
        style={styles.topGlow}
        pointerEvents="none"
      />
      <SafeAreaView style={styles.screen} edges={['top']}>
        <TabHeader
          overline="Coming soon"
          title="Insights"
          right={
            <IconButton accessibilityLabel="Open settings" onPress={() => router.push('/settings')}>
              <Settings2 size={17} color={APP_COLORS.text} strokeWidth={2.2} />
            </IconButton>
          }
        />

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <FadeIn index={0}>
            <SpotlightCard
              accentColors={[
                'rgba(129, 140, 248, 0.55)',
                'rgba(16, 185, 129, 0.35)',
                'rgba(255, 255, 255, 0.05)',
              ]}
              innerStyle={styles.heroInner}
            >
              {/* Aurora wash inside the card */}
              <LinearGradient
                colors={['rgba(129, 140, 248, 0.28)', 'rgba(16, 185, 129, 0.10)', 'transparent']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.9, y: 0.9 }}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              <View style={styles.heroBody}>
                <View style={styles.badge}>
                  <Sparkle size={12} color={APP_COLORS.accent} strokeWidth={2.4} />
                  <Text style={styles.badgeText}>IN THE WORKS</Text>
                </View>
                <Text style={styles.heroTitle}>Your money,{'\n'}understood.</Text>
                <Text style={styles.heroText}>
                  Insights will read your spending against the plan you set during onboarding.
                  Here is what it will work from.
                </Text>
              </View>

              <View style={styles.planRow}>
                <View style={styles.planCell}>
                  <View style={styles.planHead}>
                    <PiggyBank size={14} color={APP_COLORS.primaryLight} strokeWidth={2.2} />
                    <Text style={styles.planLabel}>Savings goal</Text>
                  </View>
                  <Text style={styles.planValue}>{plan ? `${savingsPct}%` : '—'}</Text>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${savingsPct}%` }]} />
                  </View>
                  <Text style={styles.planHint} numberOfLines={1}>
                    {savingsMinor > 0
                      ? `${formatMinor(savingsMinor, currency)} a month`
                      : 'of monthly income'}
                  </Text>
                </View>

                <View style={styles.planDivider} />

                <View style={styles.planCell}>
                  <View style={styles.planHead}>
                    <PartyPopper size={14} color="#F472B6" strokeWidth={2.2} />
                    <Text style={styles.planLabel}>Fun money</Text>
                  </View>
                  <Text style={styles.planValue} numberOfLines={1} adjustsFontSizeToFit>
                    {funMoney > 0 ? formatMinor(funMoney, currency) : 'Not set'}
                  </Text>
                  <Text style={styles.planHint} numberOfLines={2}>
                    {funMoney > 0 ? 'a month, guilt-free' : 'Add it in Settings'}
                  </Text>
                </View>
              </View>
            </SpotlightCard>
          </FadeIn>

          <View style={{ gap: 10 }}>
            <FadeIn index={1}>
              <SectionLabel>On the way</SectionLabel>
            </FadeIn>
            {PREVIEWS.map((p, i) => {
              const Icon = p.icon;
              return (
                <FadeIn key={p.key} index={i + 2}>
                  <SpotlightCard innerStyle={styles.preview}>
                    <View style={styles.previewHead}>
                      <IconTile color={p.color} size={38}>
                        <Icon size={18} color={p.color} strokeWidth={2.1} />
                      </IconTile>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.previewTitle}>{p.title}</Text>
                        <Text style={styles.previewText}>{p.text}</Text>
                      </View>
                      <View style={styles.lock}>
                        <Lock size={12} color={APP_COLORS.textMuted} strokeWidth={2.4} />
                      </View>
                    </View>
                    {/* Skeleton placeholder: deliberately data-free */}
                    <View style={styles.skeleton} accessibilityElementsHidden>
                      {p.bars.map((w, bi) => (
                        <View
                          key={bi}
                          style={[
                            styles.skeletonBar,
                            { width: `${Math.round(w * 100)}%`, backgroundColor: `${p.color}1F` },
                          ]}
                        />
                      ))}
                    </View>
                  </SpotlightCard>
                </FadeIn>
              );
            })}
          </View>

          <FadeIn index={PREVIEWS.length + 2}>
            <Text style={styles.footer}>
              Keep logging expenses. The more you track, the sharper these get on day one.
            </Text>
          </FadeIn>
        </ScrollView>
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
    height: 320,
  },
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 48,
    gap: 22,
  },
  heroInner: {
    padding: 0,
    overflow: 'hidden',
  },
  heroBody: {
    padding: 20,
    paddingBottom: 18,
    gap: 10,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: APP_COLORS.accentContainer,
    borderWidth: 1,
    borderColor: 'rgba(129, 140, 248, 0.3)',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: APP_COLORS.accent,
  },
  heroTitle: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -1,
    color: APP_COLORS.text,
  },
  heroText: {
    fontSize: 14,
    lineHeight: 20,
    color: APP_COLORS.textSecondary,
  },
  planRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.borderSubtle,
    backgroundColor: 'rgba(9, 9, 11, 0.35)',
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  planCell: {
    flex: 1,
    gap: 6,
  },
  planDivider: {
    width: 1,
    backgroundColor: APP_COLORS.borderSubtle,
    marginHorizontal: 16,
  },
  planHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  planLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: APP_COLORS.textMuted,
  },
  planValue: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: APP_COLORS.text,
    fontVariant: ['tabular-nums'],
  },
  planHint: {
    fontSize: 12,
    color: APP_COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: APP_COLORS.surfaceHover,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: APP_COLORS.primary,
  },
  preview: {
    gap: 14,
  },
  previewHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  previewTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: APP_COLORS.text,
  },
  previewText: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 18,
    color: APP_COLORS.textMuted,
  },
  lock: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  skeleton: {
    gap: 7,
    paddingLeft: 50,
    opacity: 0.9,
  },
  skeletonBar: {
    height: 8,
    borderRadius: 4,
  },
  footer: {
    fontSize: 12,
    lineHeight: 17,
    color: APP_COLORS.textMuted,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
});

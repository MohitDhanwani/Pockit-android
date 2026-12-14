import { router } from 'expo-router';
import { Clock, PenLine, ReceiptText, ScanLine, Sparkles } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_COLORS, RADIUS, SPACE } from '../constants/theme';
import { ScreenHeader } from './ScreenHeader';
import { FadeIn, IconTile, ListGroup, ListRow, PremiumButton } from './ui';

/** Shown on the scan screen while BILL_SCAN_ENABLED is off. */
export function ScanComingSoon() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Scan bill" subtitle="Coming soon" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <FadeIn style={styles.hero}>
          <IconTile color={APP_COLORS.primaryLight} size={64}>
            <ScanLine size={28} color={APP_COLORS.primaryLight} strokeWidth={1.8} />
          </IconTile>
          <View style={styles.badge}>
            <Clock size={12} color={APP_COLORS.primaryLight} strokeWidth={2.4} />
            <Text style={styles.badgeText}>RELEASING SHORTLY</Text>
          </View>
          <Text style={styles.title}>Bill scanning is almost here</Text>
          <Text style={styles.body}>
            Snap a receipt and Pockit will fill in the shop, items, taxes and total for you.
            We’re putting the finishing touches on it.
          </Text>
        </FadeIn>

        <FadeIn index={1}>
          <ListGroup title="What it will do">
            <ListRow
              chevron={false}
              title="Every line item"
              subtitle="Items, quantities and prices, sorted into categories"
              left={
                <IconTile color={APP_COLORS.accent} size={34}>
                  <ReceiptText size={16} color={APP_COLORS.accent} />
                </IconTile>
              }
            />
            <ListRow
              chevron={false}
              title="Taxes and charges"
              subtitle="GST, service charge, discounts and round-off"
              left={
                <IconTile color="#FBBF24" size={34}>
                  <Sparkles size={16} color="#FBBF24" />
                </IconTile>
              }
            />
          </ListGroup>
        </FadeIn>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, SPACE.lg) }]}>
        <PremiumButton
          title="Add expense manually"
          variant="emerald"
          icon={<PenLine size={18} color="#09090B" strokeWidth={2.2} />}
          onPress={() => router.replace('/expense/add')}
        />
      </View>
    </View>
  );
}

/** Small "Soon" tag for buttons that lead to a feature that isn't live yet. */
export function SoonTag() {
  return (
    <View style={styles.soon}>
      <Text style={styles.soonText}>SOON</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  content: { padding: SPACE.lg, gap: SPACE.xl },
  hero: { alignItems: 'center', gap: SPACE.md, paddingTop: SPACE.xl },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  badgeText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.9, color: APP_COLORS.primaryLight },
  title: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: APP_COLORS.text,
    textAlign: 'center',
  },
  body: { fontSize: 15, lineHeight: 22, color: APP_COLORS.textSecondary, textAlign: 'center' },
  bottomBar: { paddingHorizontal: SPACE.lg, paddingTop: SPACE.md },
  soon: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.sm,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  soonText: { fontSize: 8, fontWeight: '800', letterSpacing: 0.6, color: APP_COLORS.primaryLight },
});

import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import {
  CalendarSync,
  ChartSpline,
  House,
  ReceiptText,
  Split,
  type LucideIcon,
} from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EngagementLayer } from '../../src/components/EngagementLayer';
import { EntranceAnimationProvider } from '../../src/components/ui';
import { APP_COLORS } from '../../src/constants/theme';

function TabIcon({ Icon, color, focused }: { Icon: LucideIcon; color: string; focused: boolean }) {
  return (
    <View style={[styles.iconPill, focused ? styles.iconPillActive : null]}>
      <Icon size={19} color={color} strokeWidth={focused ? 2.3 : 1.9} />
    </View>
  );
}

const TABS: { name: string; title: string; Icon: LucideIcon }[] = [
  { name: 'index', title: 'Home', Icon: House },
  { name: 'expenses', title: 'Expenses', Icon: ReceiptText },
  { name: 'splits', title: 'Splits', Icon: Split },
  { name: 'subscriptions', title: 'Subs', Icon: CalendarSync },
  { name: 'insights', title: 'Insights', Icon: ChartSpline },
];

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10);

  return (
    // Tab roots appear without a native slide, so a soft fade-in is safe here.
    <EntranceAnimationProvider>
    <Tabs
      screenListeners={{
        tabPress: () => {
          void Haptics.selectionAsync();
        },
      }}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: APP_COLORS.background },
        tabBarActiveTintColor: APP_COLORS.text,
        tabBarInactiveTintColor: APP_COLORS.textMuted,
        tabBarStyle: {
          backgroundColor: APP_COLORS.background,
          borderTopColor: APP_COLORS.borderSubtle,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
          elevation: 0,
        },
        tabBarLabelStyle: {
          fontSize: 10.5,
          fontWeight: '600',
          letterSpacing: 0.1,
          marginTop: 2,
        },
      }}
    >
      {TABS.map(({ name, title, Icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color, focused }) => (
              <TabIcon Icon={Icon} color={String(color)} focused={focused} />
            ),
          }}
        />
      ))}
    </Tabs>
    <EngagementLayer />
    </EntranceAnimationProvider>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    width: 46,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: APP_COLORS.surfaceHover,
  },
});

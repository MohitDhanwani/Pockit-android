import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { PenLine, Plus, ScanLine, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut, FadeOutDown } from 'react-native-reanimated';
import { BILL_SCAN_ENABLED } from '../constants/features';
import { APP_COLORS } from '../constants/theme';
import { SoonTag } from './ScanComingSoon';

// Timing (not spring) so the menu settles without bouncing.
const EASE_OUT = Easing.out(Easing.cubic);

export function AddScanFab() {
  const [open, setOpen] = useState(false);

  const toggle = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setOpen((v) => !v);
  };

  const go = (path: '/scan' | '/expense/add') => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setOpen(false);
    router.push(path);
  };

  return (
    <>
      {open && (
        <Animated.View
          entering={FadeIn.duration(180).easing(EASE_OUT)}
          exiting={FadeOut.duration(140).easing(EASE_OUT)}
          style={styles.backdrop}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={toggle}
            accessibilityLabel="Close menu"
          />
        </Animated.View>
      )}
      <View style={styles.wrap} pointerEvents="box-none">
        {open && (
          <Animated.View
            entering={FadeInDown.duration(200).easing(EASE_OUT)}
            exiting={FadeOutDown.duration(140).easing(EASE_OUT)}
            style={styles.menu}
          >
            <Pressable style={styles.actionPill} onPress={() => go('/scan')}>
              <ScanLine size={17} color={APP_COLORS.primary} strokeWidth={2.2} />
              <Text style={styles.actionText}>Scan bill</Text>
              {BILL_SCAN_ENABLED ? null : <SoonTag />}
            </Pressable>
            <Pressable style={styles.actionPill} onPress={() => go('/expense/add')}>
              <PenLine size={17} color={APP_COLORS.text} strokeWidth={2.2} />
              <Text style={styles.actionText}>Add expense</Text>
            </Pressable>
          </Animated.View>
        )}

        <Pressable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={open ? 'Close add menu' : 'Add or scan expense'}
          style={({ pressed }) => [
            styles.fab,
            open ? styles.fabOpen : null,
            { transform: [{ scale: pressed ? 0.94 : 1 }] },
          ]}
        >
          {open ? (
            <X size={22} color="#FAFAFA" strokeWidth={2.4} />
          ) : (
            <Plus size={24} color="#09090B" strokeWidth={2.4} />
          )}
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(9, 9, 11, 0.6)',
  },
  wrap: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    alignItems: 'flex-end',
    gap: 10,
  },
  menu: {
    gap: 8,
    alignItems: 'flex-end',
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
  },
  actionText: {
    color: APP_COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#FAFAFA',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  fabOpen: {
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
});

import React, { createContext, useContext } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn as ReanimatedFadeIn, ReduceMotion } from 'react-native-reanimated';

/**
 * Whether `FadeIn` should animate. Off by default: screens pushed onto the stack
 * already slide in natively, and running a second (per-card) entrance on top of
 * that slide is what made group / subscription / scan screens look jittery.
 * Tab roots, which appear without a native transition, turn it on.
 */
const EntranceAnimationContext = createContext(false);

export function EntranceAnimationProvider({
  enabled = true,
  children,
}: {
  enabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <EntranceAnimationContext.Provider value={enabled}>{children}</EntranceAnimationContext.Provider>
  );
}

/**
 * Gentle opacity-only entrance with a short stagger. No translate and no spring:
 * moving + overshooting content is what read as "jitter".
 */
export function FadeIn({
  children,
  index = 0,
  style,
}: {
  children: React.ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const animate = useContext(EntranceAnimationContext);
  if (!animate) return <View style={style}>{children}</View>;

  return (
    <Animated.View
      entering={ReanimatedFadeIn.duration(220)
        .delay(Math.min(index, 6) * 35)
        .easing(Easing.out(Easing.cubic))
        .reduceMotion(ReduceMotion.System)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

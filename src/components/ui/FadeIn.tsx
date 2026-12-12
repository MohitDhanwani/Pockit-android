import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

/** Staggered fade-up entrance. Pass `index` to cascade sibling cards. */
export function FadeIn({
  children,
  index = 0,
  style,
}: {
  children: React.ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View
      entering={FadeInDown.duration(380).delay(Math.min(index, 8) * 55).springify().damping(18)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

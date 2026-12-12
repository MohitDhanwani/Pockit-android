import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { APP_COLORS } from '../../constants/theme';

interface Segment<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** iOS-style segmented control with a smoothly sliding thumb. */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    segments.findIndex((s) => s.value === value)
  );
  const segWidth = segments.length > 0 ? width / segments.length : 0;

  // The thumb jumps straight to its slot on first layout (no slide-in from the
  // left edge when a screen opens) and only animates on later user changes.
  const x = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    if (segWidth <= 0) return;
    const target = index * segWidth;
    if (!placed.current) {
      placed.current = true;
      x.value = target;
    } else {
      x.value = withTiming(target, { duration: 220, easing: Easing.out(Easing.cubic) });
    }
  }, [index, segWidth, x]);

  const thumbStyle = useAnimatedStyle(() => ({
    width: segWidth,
    transform: [{ translateX: x.value }],
  }));

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width - 6);

  return (
    <View style={styles.track} onLayout={onLayout}>
      {width > 0 ? <Animated.View style={[styles.thumb, thumbStyle]} /> : null}
      {segments.map((s) => {
        const active = s.value === value;
        return (
          <Pressable
            key={s.value}
            style={styles.segment}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (active) return;
              void Haptics.selectionAsync();
              onChange(s.value);
            }}
          >
            <Text style={[styles.label, active ? styles.labelActive : null]}>{s.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: APP_COLORS.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    padding: 3,
  },
  thumb: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 3,
    borderRadius: 9,
    backgroundColor: '#FAFAFA',
  },
  segment: {
    flex: 1,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 13, fontWeight: '600', color: APP_COLORS.textMuted },
  labelActive: { color: '#09090B' },
});

// The Moon appears the way a print comes off the press: paper rolls away line by line, an ink roller in front.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { colors } from '../theme';

const LINES = 28;

export function PrintReveal({ delay = 250, duration = 1600 }: { delay?: number; duration?: number }) {
  const [height, setHeight] = useState(0);
  const [gone, setGone] = useState(false);
  const done = useSharedValue(0);

  useEffect(() => {
    if (height === 0) return;
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (!alive) return;
      if (still) setGone(true);
      else done.value = withDelay(delay, withTiming(1, { duration, easing: Easing.steps(LINES) }));
    });
    const timer = setTimeout(() => alive && setGone(true), delay + duration + 400);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [height, delay, duration, done]);

  const paper = useAnimatedStyle(() => ({ top: done.value * height }));

  if (gone) return null;
  return (
    <View style={styles.fill} pointerEvents="none" onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)}>
      <Animated.View style={[styles.paper, paper]}>
        <View style={styles.roller} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  paper: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.paper },
  roller: { height: 3, backgroundColor: colors.ink },
});

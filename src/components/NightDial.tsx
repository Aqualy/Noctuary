// A ruler of nights under the Moon. Drag it and the real Moon of that night is shown.
// One tick per night, marks for the quarters and eclipses; the needle in the middle is "now".
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDecay, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { DAY_MS, type Mark } from '../sky/marks';
import { colors, fonts } from '../theme';

export const DIAL_MIN = -30;
export const DIAL_MAX = 60;
const DAY_W = 26; // points per night
const STEPS_PER_DAY = 12; // the Moon is recalculated every two hours of dial time
const NIGHTS = Array.from({ length: DIAL_MAX - DIAL_MIN + 1 }, (_, i) => DIAL_MIN + i);

type Props = {
  offset: SharedValue<number>; // days from now
  now: number; // ms, the moment the offset counts from
  marks: Mark[];
  onStep: (days: number) => void; // while turning
  onRest: (days: number) => void; // when it stops
  label: string; // the shown moment, for screen readers
};

export function Glyph({ kind, size = 14 }: { kind: Mark['kind']; size?: number }) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[styles.glyph, round, kind === 'new' && styles.inked]}>
      {kind === 'first' && <View style={[styles.half, { left: 0 }]} />}
      {kind === 'last' && <View style={[styles.half, { right: 0 }]} />}
      {kind === 'eclipse' && <View style={[styles.core, { width: size * 0.45, height: size * 0.45, borderRadius: size }]} />}
    </View>
  );
}

export function NightDial({ offset, now, marks, onStep, onRest, label }: Props) {
  const [width, setWidth] = useState(0);
  const start = useSharedValue(0);
  const last = useRef(0);

  // a tick for every night passed, a firmer one for every quarter or eclipse
  const step = (days: number) => {
    const before = last.current;
    last.current = days;
    if (marks.some((m) => (m.days - before) * (m.days - days) < 0)) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    else if (Math.round(before) !== Math.round(days)) Haptics.selectionAsync().catch(() => {});
    onStep(days);
  };

  useAnimatedReaction(
    () => Math.round(offset.value * STEPS_PER_DAY) / STEPS_PER_DAY,
    (days, previous) => {
      if (previous !== null && days !== previous) scheduleOnRN(step, days);
    },
  );

  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .onStart(() => {
      cancelAnimation(offset);
      start.value = offset.value;
    })
    .onUpdate((e) => {
      offset.value = Math.max(DIAL_MIN, Math.min(DIAL_MAX, start.value - e.translationX / DAY_W));
    })
    .onEnd((e) => {
      offset.value = withDecay({ velocity: -e.velocityX / DAY_W, clamp: [DIAL_MIN, DIAL_MAX], deceleration: 0.996 }, (done) => {
        if (done) scheduleOnRN(onRest, offset.value);
      });
    });

  const ruler = useAnimatedStyle(() => ({ transform: [{ translateX: width / 2 - (offset.value - DIAL_MIN) * DAY_W }] }));

  const nudge = (e: AccessibilityActionEvent) => {
    const days = Math.round(offset.value) + (e.nativeEvent.actionName === 'increment' ? 1 : -1);
    if (days < DIAL_MIN || days > DIAL_MAX) return;
    offset.value = withTiming(days, { duration: 200 }, (done) => {
      if (done) scheduleOnRN(onRest, days);
    });
  };

  return (
    <GestureDetector gesture={pan}>
      <View
        style={styles.dial}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Night dial"
        accessibilityHint="Turns to another night"
        accessibilityValue={{ text: label }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={nudge}
      >
        <Animated.View style={[styles.ruler, { width: (DIAL_MAX - DIAL_MIN) * DAY_W }, ruler]}>
          {NIGHTS.map((d) => (
            <View key={d} style={[styles.night, { left: (d - DIAL_MIN) * DAY_W - DAY_W / 2 }]}>
              <View style={[styles.tick, d % 7 === 0 && styles.week]} />
              <Text style={[styles.date, d === 0 && styles.today]}>{new Date(now + d * DAY_MS).getDate()}</Text>
            </View>
          ))}
          {marks.map((m) => (
            <View key={`${m.kind}${m.days}`} style={[styles.mark, { left: (m.days - DIAL_MIN) * DAY_W - 7 }]}>
              <Glyph kind={m.kind} />
            </View>
          ))}
        </Animated.View>
        <View style={styles.needle} pointerEvents="none" />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  dial: { height: 64, overflow: 'hidden', borderTopWidth: 2, borderBottomWidth: 2, borderColor: colors.line, marginTop: -2 },
  ruler: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  night: { position: 'absolute', top: 24, width: DAY_W, alignItems: 'center' },
  tick: { width: 2, height: 10, backgroundColor: colors.dim },
  week: { height: 16, marginTop: -6, backgroundColor: colors.ink },
  date: { color: colors.dim, fontFamily: fonts.body, fontSize: 16, lineHeight: 18 },
  today: { color: colors.ink, textDecorationLine: 'underline' },
  mark: { position: 'absolute', top: 5 },
  needle: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 2, marginLeft: -1, backgroundColor: colors.ink },
  glyph: { borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  inked: { backgroundColor: colors.ink },
  half: { position: 'absolute', top: 0, bottom: 0, width: '50%', backgroundColor: colors.ink },
  core: { backgroundColor: colors.ink },
});

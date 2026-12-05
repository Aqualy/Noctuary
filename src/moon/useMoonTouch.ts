// How the Moon reacts to fingers: dragging turns the head, a tap makes it notice you,
// holding it still draws the night's omen (the Moon frowns and the phone hums while it gathers),
// rubbing it (quick strokes back and forth) wakes it. `wobble` shakes the head, for a shaken phone.
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const NOTICE_MS = 2200;
const HOLD_MS = 1600; // how long to hold for the omen
const GATHER_AFTER_MS = 250; // a tap is over before the gathering shows

const RUB_TURNS = 4; // changes of direction that make a rub
const RUB_WITHIN_MS = 1400;

type Options = { onTap?: () => void; onOmen?: () => void; onRub?: () => void };

export function useMoonTouch(size: { width: number; height: number }, { onTap, onOmen, onRub }: Options = {}) {
  const { width, height } = size;
  const drag = useSharedValue<number[]>([0, 0]);
  const rub = useSharedValue({ sign: 0, turns: 0, since: 0 });
  const [noticing, setNoticing] = useState(false);
  const [gathering, setGathering] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hum = useRef<ReturnType<typeof setTimeout>[]>([]);

  const stopHum = useCallback(() => {
    hum.current.forEach(clearTimeout);
    hum.current = [];
    setGathering(false);
  }, []);

  useEffect(() => () => {
    clearTimeout(timer.current);
    hum.current.forEach(clearTimeout);
  }, []);

  const notice = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
    clearTimeout(timer.current);
    setNoticing(true);
    timer.current = setTimeout(() => setNoticing(false), NOTICE_MS);
    onTap?.();
  }, [onTap]);

  // ticks that come closer together until the omen arrives
  const gather = useCallback(() => {
    stopHum();
    hum.current.push(setTimeout(() => setGathering(true), GATHER_AFTER_MS));
    for (let t = GATHER_AFTER_MS, gap = 320; t < HOLD_MS; t += gap, gap = Math.max(90, gap * 0.75)) {
      hum.current.push(setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), t));
    }
  }, [stopHum]);

  const reveal = useCallback(() => {
    stopHum();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    onOmen?.();
  }, [stopHum, onOmen]);

  const rubbed = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onRub?.();
  }, [onRub]);

  // the head shakes no, then settles
  const wobble = useCallback(() => {
    drag.set(
      withSequence(
        withTiming([0.35, 0.05], { duration: 90 }),
        withTiming([-0.35, -0.05], { duration: 140 }),
        withTiming([0.25, 0.03], { duration: 130 }),
        withTiming([-0.15, 0], { duration: 120 }),
        withSpring([0, 0]),
      ),
    );
  }, [drag]);

  const onMoon = (x: number, y: number) => {
    'worklet';
    return Math.hypot(x - width / 2, y - height / 2) < 0.43 * Math.min(width, height);
  };

  // Small turns only: near-profile views squash the nose.
  const pan = Gesture.Pan()
    .onUpdate((e) => {
      // count quick changes of direction: a rub
      const sign = e.velocityX > 250 ? 1 : e.velocityX < -250 ? -1 : 0;
      const r = rub.get();
      if (sign !== 0 && sign !== r.sign) {
        const now = Date.now();
        const fresh = now - r.since > RUB_WITHIN_MS;
        const turns = fresh ? 1 : r.turns + 1;
        if (turns >= RUB_TURNS) {
          rub.set({ sign: 0, turns: 0, since: 0 });
          scheduleOnRN(rubbed);
        } else rub.set({ sign, turns, since: fresh ? now : r.since });
      }
      drag.set([
        Math.max(-0.6, Math.min(0.6, e.translationX / 250)),
        Math.max(-0.4, Math.min(0.4, e.translationY / 250)),
      ]);
    })
    .onFinalize(() => {
      drag.set(withSpring([0, 0]));
      rub.set({ sign: 0, turns: 0, since: 0 });
    });

  const tap = Gesture.Tap().onEnd((e, success) => {
    if (success && onMoon(e.x, e.y)) scheduleOnRN(notice);
  });

  const hold = Gesture.LongPress()
    .minDuration(HOLD_MS)
    .maxDistance(14)
    .onBegin((e) => {
      if (onMoon(e.x, e.y)) scheduleOnRN(gather);
    })
    .onStart((e) => {
      if (onMoon(e.x, e.y)) scheduleOnRN(reveal);
    })
    .onFinalize(() => {
      scheduleOnRN(stopHum);
    });

  return { gesture: Gesture.Simultaneous(pan, tap, hold), drag, noticing, gathering, notice, wobble };
}

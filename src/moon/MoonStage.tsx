// One Moon for all tabs. It floats above the pages and glides to the spot (a MoonSlot) of the open tab:
// big on the Moon page, small in the Almanac, the heart of the birth chart. It never reloads.
// Positions are measured and followed on the UI thread, so scrolling carries the Moon without lag.
import { useIsFocused } from 'expo-router';
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  measure, useAnimatedReaction, useAnimatedRef, useAnimatedStyle, useFrameCallback, useSharedValue, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { PrintReveal } from '../components/PrintReveal';
import type { Mood, Syllable } from './moonAnim';
import { MoonPrintCanvas } from './MoonPrintCanvas';

export type Scroll = 'none' | 'almanac' | 'chart';
type Box = { x: number; y: number; s: number }; // centre and side, in stage points
type Look = {
  turn: SharedValue<number[]>;
  gaze: SharedValue<number[]>;
  speech: SharedValue<{ start: number; list: Syllable[] }>;
  clock: SharedValue<number>;
  sun: [number, number, number];
  mood: Mood | 'asleep';
  lowQuality: boolean;
};

type Stage = {
  stageRef: ReturnType<typeof useAnimatedRef<View>>;
  scrolls: Record<Exclude<Scroll, 'none'>, SharedValue<number>>;
  base: SharedValue<Box>; // the open slot, in content coordinates of its page
  scroll: SharedValue<Scroll>;
  off: SharedValue<Box>; // what is left of the glide, decays to zero
  setLook: (look: Look) => void;
};

const StageContext = createContext<Stage | null>(null);
const GLIDE_MS = 170; // time constant: most of the way in about half a second

function useStage(): Stage {
  const stage = use(StageContext);
  if (!stage) throw new Error('needs MoonStageProvider');
  return stage;
}

// The page scroll a slot rides on.
export function useScrollOf(key: Exclude<Scroll, 'none'>): SharedValue<number> {
  return useStage().scrolls[key];
}

// The Moon page hands over how the Moon looks; the other pages show it as it is.
export function useMoonLook(look: Look) {
  const { setLook } = useStage();
  const { turn, gaze, speech, clock, sun, mood, lowQuality } = look;
  useEffect(() => {
    setLook({ turn, gaze, speech, clock, sun, mood, lowQuality });
  }, [setLook, turn, gaze, speech, clock, sun, mood, lowQuality]);
}

// Where the Moon sits on a page. Square, centred in the given box.
export function MoonSlot({ scroll = 'none', style, children }: { scroll?: Scroll; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { stageRef, scrolls, base, scroll: active, off } = useStage();
  const ref = useAnimatedRef<View>();
  const focused = useIsFocused();
  const tries = useRef(0);

  const sync = useCallback(() => {
    const place = () => {
      'worklet';
      const m = measure(ref);
      const st = measure(stageRef);
      if (!m || !st || m.width < 1 || m.height < 1) return false;
      const sy = scroll === 'none' ? 0 : scrolls[scroll].value;
      const next = { x: m.pageX - st.pageX + m.width / 2, y: m.pageY - st.pageY + m.height / 2 + sy, s: Math.min(m.width, m.height) };
      // keep the drawn Moon where it is; the difference glides away
      const was = active.value === 'none' ? 0 : scrolls[active.value].value;
      const shown = { x: base.value.x + off.value.x, y: base.value.y - was + off.value.y, s: base.value.s + off.value.s };
      const first = base.value.s === 0;
      base.value = next;
      active.value = scroll;
      off.value = first ? { x: 0, y: 0, s: 0 } : { x: shown.x - next.x, y: shown.y - (next.y - sy), s: shown.s - next.s };
      return true;
    };
    // a page that just opened may not be laid out yet
    const again = () => {
      if (tries.current++ < 8) setTimeout(sync, 50);
    };
    scheduleOnUI(() => {
      'worklet';
      if (!place()) scheduleOnRN(again);
    });
  }, [ref, stageRef, scroll, scrolls, base, active, off]);

  useEffect(() => {
    tries.current = 0;
    if (focused) sync();
  }, [focused, sync]);

  return (
    <Animated.View ref={ref} style={style} collapsable={false} onLayout={() => focused && sync()}>
      {children}
    </Animated.View>
  );
}

export function MoonStageProvider({ children, bottom }: { children: ReactNode; bottom: number }) {
  const stageRef = useAnimatedRef<View>();
  const almanac = useSharedValue(0);
  const chart = useSharedValue(0);
  const base = useSharedValue<Box>({ x: 0, y: 0, s: 0 });
  const scroll = useSharedValue<Scroll>('none');
  const off = useSharedValue<Box>({ x: 0, y: 0, s: 0 });
  const [look, setLook] = useState<Look | null>(null);
  const [stage] = useState(() => ({ stageRef, scrolls: { almanac, chart }, base, scroll, off, setLook }));
  const [size, setSize] = useState(0); // the canvas is drawn at this size and scaled while it glides

  useFrameCallback((f) => {
    const dt = f.timeSincePreviousFrame ?? 16;
    const k = Math.exp(-dt / GLIDE_MS);
    const o = off.value;
    if (Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.s) < 0.3) {
      if (o.x !== 0 || o.y !== 0 || o.s !== 0) off.value = { x: 0, y: 0, s: 0 };
      return;
    }
    off.value = { x: o.x * k, y: o.y * k, s: o.s * k };
  });

  // draw at the larger of start and end while gliding (shrinking stays sharp), at the end size once settled
  useAnimatedReaction(
    () => {
      const target = Math.round(base.value.s);
      const moving = Math.abs(off.value.s) > 1;
      return moving ? Math.max(target, Math.round(target + off.value.s)) : target;
    },
    (next, prev) => {
      if (next !== prev && next > 0) scheduleOnRN(setSize, next);
    },
  );

  const placed = useAnimatedStyle(() => {
    const sy = scroll.value === 'none' ? 0 : scroll.value === 'almanac' ? almanac.value : chart.value;
    const s = base.value.s + off.value.s;
    const x = base.value.x + off.value.x;
    const y = base.value.y - sy + off.value.y;
    const drawn = size || 1;
    return {
      opacity: base.value.s > 0 ? 1 : 0,
      transform: [{ translateX: x - drawn / 2 }, { translateY: y - drawn / 2 }, { scale: s / drawn }],
    };
  });

  return (
    <StageContext value={stage}>
      {children}
      <View ref={stageRef} style={[styles.stage, { bottom }]} pointerEvents="none" collapsable={false}>
        <Animated.View style={[styles.moon, { width: size, height: size }, placed]}>
          {look && size > 0 && <MoonPrintCanvas {...look} width={size} height={size} />}
          <PrintReveal />
        </Animated.View>
      </View>
    </StageContext>
  );
}

const styles = StyleSheet.create({
  stage: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  moon: { position: 'absolute', left: 0, top: 0 },
});

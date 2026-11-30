// One Moon for all tabs. It floats above the pages and glides to the spot (a MoonSlot) of the open tab:
// whole and large on the Moon page, a close-up of the eyes across the Almanac, the heart of the birth chart.
// It never reloads. Positions are measured and followed on the UI thread, so scrolling carries it without lag.
import { useIsFocused } from 'expo-router';
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  measure, useAnimatedReaction, useAnimatedRef, useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { PrintReveal } from '../components/PrintReveal';
import type { Mood, Syllable } from './moonAnim';
import { MoonPrintCanvas } from './MoonPrintCanvas';

export type Scroll = 'none' | 'almanac' | 'chart';
// whole: the Moon fits the slot. eyes: a close-up, the eyes across the slot, the head held level.
export type Fit = 'whole' | 'eyes';

// Printed dots across the Moon, so a small Moon is as finely printed as a large one,
// and dots across an eyes close-up: coarse on purpose, an enlarged detail of the print.
const WHOLE_DOTS = 290;
const EYES_DOTS = 105;
const EYES_SPAN = 0.58; // the close-up shows this part of the Moon's width
const EYES_UP = 0.295 * 0.94; // eye line above the centre, in Moon radii (shader: eye centre y, uRadius)
const GLIDE_MS = 170; // time constant: most of the way in about half a second

// Slot rectangle (x, y, w, h), Moon centre and side (mx, my, ms), dot size, level (0..1). Page coordinates:
// y includes the page's scroll, which is taken off while drawing.
type Spot = { x: number; y: number; w: number; h: number; mx: number; my: number; ms: number; dot: number; lv: number };
const NONE: Spot = { x: 0, y: 0, w: 0, h: 0, mx: 0, my: 0, ms: 0, dot: 1, lv: 0 };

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
  base: SharedValue<Spot>; // the open slot
  scroll: SharedValue<Scroll>;
  off: SharedValue<Spot>; // what is left of the glide, decays to zero
  from: SharedValue<{ ms: number; dot: number }>; // how the Moon was drawn when the glide began
  setLook: (look: Look) => void;
};

const StageContext = createContext<Stage | null>(null);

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

// Where the Moon sits on a page.
export function MoonSlot({ scroll = 'none', fit = 'whole', style, children }: { scroll?: Scroll; fit?: Fit; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { stageRef, scrolls, base, scroll: active, off, from } = useStage();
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
      const x = m.pageX - st.pageX;
      const y = m.pageY - st.pageY + sy;
      const { width: w, height: h } = m;
      const eyes = fit === 'eyes';
      const ms = eyes ? w / EYES_SPAN : Math.min(w, h);
      const next: Spot = {
        x, y, w, h, ms,
        mx: x + w / 2,
        my: y + h / 2 + (eyes ? EYES_UP * (ms / 2) : 0),
        dot: eyes ? w / EYES_DOTS : ms / WHOLE_DOTS,
        lv: eyes ? 1 : 0,
      };
      // keep the drawn Moon where it is; the difference glides away
      const b = base.value;
      const o = off.value;
      const was = active.value === 'none' ? 0 : scrolls[active.value].value;
      const first = b.ms === 0;
      from.value = { ms: b.ms + o.ms, dot: b.dot + o.dot };
      base.value = next;
      active.value = scroll;
      off.value = first
        ? NONE
        : {
            x: b.x + o.x - next.x, y: b.y - was + o.y - (next.y - sy), w: b.w + o.w - w, h: b.h + o.h - h,
            mx: b.mx + o.mx - next.mx, my: b.my - was + o.my - (next.my - sy), ms: b.ms + o.ms - ms,
            dot: b.dot + o.dot - next.dot, lv: b.lv + o.lv - next.lv,
          };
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
  }, [ref, stageRef, scroll, fit, scrolls, base, active, off, from]);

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

type Print = { size: number; dot: number };

export function MoonStageProvider({ children, bottom }: { children: ReactNode; bottom: number }) {
  const stageRef = useAnimatedRef<View>();
  const almanac = useSharedValue(0);
  const chart = useSharedValue(0);
  const base = useSharedValue<Spot>(NONE);
  const scroll = useSharedValue<Scroll>('none');
  const off = useSharedValue<Spot>(NONE);
  const from = useSharedValue({ ms: 0, dot: 1 });
  const [look, setLook] = useState<Look | null>(null);
  const [stage] = useState(() => ({ stageRef, scrolls: { almanac, chart }, base, scroll, off, from, setLook }));
  const [print, setPrint] = useState<Print>({ size: 0, dot: 1 }); // the canvas is drawn like this and scaled while it glides

  useFrameCallback((f) => {
    const o = off.value;
    const left = Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.w) + Math.abs(o.h) + Math.abs(o.mx) + Math.abs(o.my) + Math.abs(o.ms) + Math.abs(o.lv) * 100;
    if (left < 0.3) {
      if (left > 0) off.value = NONE;
      return;
    }
    const k = Math.exp(-(f.timeSincePreviousFrame ?? 16) / GLIDE_MS);
    off.value = { x: o.x * k, y: o.y * k, w: o.w * k, h: o.h * k, mx: o.mx * k, my: o.my * k, ms: o.ms * k, dot: o.dot * k, lv: o.lv * k };
  });

  // While gliding, draw as the larger of start and end (shrinking stays sharp); once settled, as the end.
  useAnimatedReaction(
    () => {
      const b = base.value;
      const moving = Math.abs(off.value.ms) > 1 || Math.abs(off.value.dot) > 0.02;
      const end = { size: Math.round(b.ms), dot: Math.round(b.dot * 100) / 100 };
      if (!moving || from.value.ms <= b.ms) return end;
      return { size: Math.round(from.value.ms), dot: Math.round(from.value.dot * 100) / 100 };
    },
    (next, prev) => {
      if (next.size > 0 && (!prev || next.size !== prev.size || next.dot !== prev.dot)) scheduleOnRN(setPrint, next);
    },
  );

  // a close-up holds the head level, so the eyes lie straight across the page
  const lookTurn = look?.turn;
  const turn = useDerivedValue(() => {
    const t = lookTurn?.value ?? [0, 0, 0];
    const level = base.value.lv + off.value.lv;
    return [t[0], t[1], t[2] * (1 - level)];
  });

  const scrolled = () => {
    'worklet';
    return scroll.value === 'none' ? 0 : scroll.value === 'almanac' ? almanac.value : chart.value;
  };

  const clip = useAnimatedStyle(() => {
    const b = base.value;
    const o = off.value;
    return {
      opacity: b.ms > 0 ? 1 : 0,
      width: Math.max(0, b.w + o.w),
      height: Math.max(0, b.h + o.h),
      transform: [{ translateX: b.x + o.x }, { translateY: b.y + o.y - scrolled() }],
    };
  });

  const size = print.size || 1;
  const placed = useAnimatedStyle(() => {
    const b = base.value;
    const o = off.value;
    const ms = b.ms + o.ms;
    return {
      transform: [
        { translateX: b.mx + o.mx - (b.x + o.x) - size / 2 },
        { translateY: b.my + o.my - (b.y + o.y) - size / 2 },
        { scale: ms / size },
      ],
    };
  });

  return (
    <StageContext value={stage}>
      {children}
      <View ref={stageRef} style={[styles.stage, { bottom }]} pointerEvents="none" collapsable={false}>
        <Animated.View style={[styles.clip, clip]}>
          <Animated.View style={[styles.moon, { width: size, height: size }, placed]}>
            {look && print.size > 0 && <MoonPrintCanvas {...look} turn={turn} dot={print.dot} width={size} height={size} />}
            <PrintReveal />
          </Animated.View>
        </Animated.View>
      </View>
    </StageContext>
  );
}

const styles = StyleSheet.create({
  stage: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  clip: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  moon: { position: 'absolute', left: 0, top: 0 },
});

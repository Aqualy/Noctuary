// One Moon for all tabs. It floats above the pages and glides to the spot (a MoonSlot) of the open tab:
// whole and large on the Moon page, a close-up of the eyes across the Almanac, the heart of the birth chart.
// It never reloads. Positions are measured and followed on the UI thread, so scrolling carries it without lag.
import { useIsFocused } from 'expo-router';
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  measure, useAnimatedRef, useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue, type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { PrintReveal } from '../components/PrintReveal';
import type { Mood, Syllable } from './moonAnim';
import { MoonPrintCanvas, type Grid } from './MoonPrintCanvas';

export type Scroll = 'none' | 'almanac' | 'chart';
// whole: the Moon fits the slot. eyes: a close-up, the eyes across the slot, the head held level.
export type Fit = 'whole' | 'eyes';

// Dots: 1.34 points on a large Moon, finer on a small one (at least one device pixel), and coarse across
// the eyes close-up, an enlarged detail of the print. Rounded to whole device pixels, so all dots are equal.
const DOT = 1.34;
const SMALL_DOTS = 220; // below this many dots across, a small Moon gets smaller dots
const EYES_DOTS = 105;
const PR = PixelRatio.get(); // read here: class statics crash inside worklets
const EYES_SPAN = 0.58; // the close-up shows this part of the Moon's width
const EYES_UP = 0.295 * 0.94; // eye line above the centre, in Moon radii (shader: eye centre y, uRadius)
const GLIDE_MS = 170; // time constant: most of the way in about half a second
const CLIP_MS = 90; // the window around the Moon opens and closes faster, so it never cuts across the Moon for long

// Window (x, y, w, h): the whole stage, or the close-up's frame. Moon centre and side (mx, my, ms),
// dot size, level (0..1). Page coordinates: y includes the page's scroll, which is taken off while drawing.
// fixed: 1 when the window is the stage itself (in stage coordinates, not moved by scrolling)
type Spot = { x: number; y: number; w: number; h: number; mx: number; my: number; ms: number; dot: number; lv: number; fixed: number };
const NONE: Spot = { x: 0, y: 0, w: 0, h: 0, mx: 0, my: 0, ms: 0, dot: 1, lv: 0, fixed: 1 };
const STILL: Spot = { x: 0, y: 0, w: 0, h: 0, mx: 0, my: 0, ms: 0, dot: 0, lv: 0, fixed: 0 }; // nothing left to glide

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
      const x = m.pageX - st.pageX;
      const y = m.pageY - st.pageY + sy;
      const { width: w, height: h } = m;
      const eyes = fit === 'eyes';
      const ms = eyes ? w / EYES_SPAN : Math.min(w, h);
      const next: Spot = {
        // a whole Moon is not framed: the window is the stage
        x: eyes ? x : 0, y: eyes ? y : 0, w: eyes ? w : st.width, h: eyes ? h : st.height, ms, fixed: eyes ? 0 : 1,
        mx: x + w / 2,
        my: y + h / 2 + (eyes ? EYES_UP * (ms / 2) : 0),
        dot: eyes ? w / EYES_DOTS : Math.min(DOT, ms / SMALL_DOTS),
        lv: eyes ? 1 : 0,
      };
      // keep the drawn Moon where it is; the difference glides away
      const b = base.value;
      const o = off.value;
      const was = active.value === 'none' ? 0 : scrolls[active.value].value;
      const first = b.ms === 0;
      base.value = next;
      active.value = scroll;
      off.value = first
        ? STILL
        : {
            // the window, in stage coordinates
            x: b.x + o.x - next.x, y: b.y - (b.fixed ? 0 : was) + o.y - (next.y - (next.fixed ? 0 : sy)), w: b.w + o.w - next.w, h: b.h + o.h - next.h,
            mx: b.mx + o.mx - next.mx, my: b.my - was + o.my - (next.my - sy), ms: b.ms + o.ms - ms,
            dot: b.dot + o.dot - next.dot, lv: b.lv + o.lv - next.lv, fixed: 0,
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
  }, [ref, stageRef, scroll, fit, scrolls, base, active, off]);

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
  const base = useSharedValue<Spot>(NONE);
  const scroll = useSharedValue<Scroll>('none');
  const off = useSharedValue<Spot>(STILL);
  const [look, setLook] = useState<Look | null>(null);
  const [stage] = useState(() => ({ stageRef, scrolls: { almanac, chart }, base, scroll, off, setLook }));

  useFrameCallback((f) => {
    const o = off.value;
    const left = Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.w) + Math.abs(o.h) + Math.abs(o.mx) + Math.abs(o.my) + Math.abs(o.ms) + Math.abs(o.lv) * 100 + Math.abs(o.dot) * 100;
    if (left < 0.3) {
      if (left > 0) off.value = STILL;
      return;
    }
    const dt = f.timeSincePreviousFrame ?? 16;
    const k = Math.exp(-dt / GLIDE_MS);
    const c = Math.exp(-dt / CLIP_MS);
    off.value = { x: o.x * c, y: o.y * c, w: o.w * c, h: o.h * c, mx: o.mx * k, my: o.my * k, ms: o.ms * k, dot: o.dot * k, lv: o.lv * k, fixed: 0 };
  });

  // dots for this frame: the size glides with the Moon, always whole device pixels
  const slow = look?.lowQuality ?? false;
  const grid = useDerivedValue<Grid>(() => {
    const ms = Math.max(1, base.value.ms + off.value.ms);
    const d = Math.max(1, Math.round((base.value.dot + off.value.dot) * (slow ? 1.5 : 1) * PR)) / PR;
    return { n: Math.floor(ms / d), d, size: ms };
  });

  // a close-up holds the head level, so the eyes lie straight across the page
  const lookTurn = look?.turn;
  const turn = useDerivedValue(() => {
    const t = lookTurn?.value ?? [0, 0, 0];
    const level = base.value.lv + off.value.lv;
    return [t[0], t[1], t[2] * (1 - level)];
  });

  // The styles read every shared value themselves: Reanimated only follows values read directly
  // in a style, not inside helper functions, and the scroll must move the Moon.
  const clip = useAnimatedStyle(() => {
    const b = base.value;
    const o = off.value;
    const sy = scroll.value === 'none' ? 0 : scroll.value === 'almanac' ? almanac.value : chart.value;
    const at = { x: b.x + o.x, y: b.y + o.y - (b.fixed ? 0 : sy) }; // the window's top left, stage coordinates
    return {
      opacity: b.ms > 0 ? 1 : 0,
      width: Math.max(0, b.w + o.w),
      height: Math.max(0, b.h + o.h),
      transform: [{ translateX: at.x }, { translateY: at.y }],
    };
  });

  const placed = useAnimatedStyle(() => {
    const b = base.value;
    const o = off.value;
    const ms = Math.max(1, b.ms + o.ms);
    const sy = scroll.value === 'none' ? 0 : scroll.value === 'almanac' ? almanac.value : chart.value;
    const at = { x: b.x + o.x, y: b.y + o.y - (b.fixed ? 0 : sy) };
    return {
      width: ms,
      height: ms,
      transform: [{ translateX: b.mx + o.mx - at.x - ms / 2 }, { translateY: b.my + o.my - sy - at.y - ms / 2 }],
    };
  });

  return (
    <StageContext value={stage}>
      {children}
      <View ref={stageRef} style={[styles.stage, { bottom }]} pointerEvents="none" collapsable={false}>
        <Animated.View style={[styles.clip, clip]}>
          <Animated.View style={[styles.moon, placed]}>
            {look && <MoonPrintCanvas {...look} turn={turn} grid={grid} width={1} height={1} />}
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

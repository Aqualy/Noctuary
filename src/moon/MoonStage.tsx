// One Moon for all tabs: whole and large on the Moon page, a close-up of the eyes across the Almanac,
// the heart of the birth chart. It is rendered once (useMoonFrame) and shown in two kinds of places:
// - at rest, inside the open tab's MoonSlot, as part of the page: it scrolls with the page by itself;
// - while gliding to another slot, on a stage above the pages, from where it was to where it goes.
// The glide ends exactly on the slot, then the slot shows the same picture: the hand-over is invisible.
// Pages never report their scroll; slots are measured when they open, change size, or a scroll ends.
import { Canvas, Image, type SkImage } from '@shopify/react-native-skia';
import { useIsFocused } from 'expo-router';
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { measure, useAnimatedRef, useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import type { Mood, Syllable } from './moonAnim';
import { GRID_MAX, nearest, useMoonFrame } from './MoonPrintCanvas';

// whole: the Moon fits the slot. eyes: a close-up, the eyes across the slot, the head held level.
export type Fit = 'whole' | 'eyes';

// Dots: 1.34 points on a large Moon, finer on a small one (at least one device pixel), and coarse across
// the eyes close-up, an enlarged detail of the print. Rounded to whole device pixels, so all dots are equal.
const DOT = 1.34;
const SMALL_DOTS = 220; // below this many dots across, a small Moon gets smaller dots
const EYES_DOTS = 180; // dots across the close-up's width: fewer and the eyes can no longer be read
const EYES_SPAN = 0.58; // the close-up shows this part of the Moon's width
const EYES_UP = 0.295 * 0.94; // eye line above the centre, in half Moon sides (shader: eye centre y, uRadius)
const GLIDE_MS = 170; // time constant: most of the way in about half a second
const CLIP_MS = 90; // the close-up's window opens and closes faster, so it never cuts across the Moon for long
const PR = PixelRatio.get(); // read here: class statics crash inside worklets

// Stage coordinates at the moment of measuring. Window (x, y, w, h): the close-up's frame, or the whole
// stage. Moon centre and side (mx, my, ms); the centre inside its own slot (lx, ly); dot size; level 0..1.
type Spot = { x: number; y: number; w: number; h: number; mx: number; my: number; ms: number; lx: number; ly: number; dot: number; lv: number };
const ZERO: Spot = { x: 0, y: 0, w: 0, h: 0, mx: 0, my: 0, ms: 0, lx: 0, ly: 0, dot: 0, lv: 0 };

type Speech = { start: number; list: Syllable[] };
type Look = {
  turn: SharedValue<number[]>;
  gaze: SharedValue<number[]>;
  speech: SharedValue<Speech>;
  clock: SharedValue<number>;
  sun: [number, number, number];
  mood: Mood | 'asleep';
  lowQuality: boolean;
};

type Stage = {
  stageRef: ReturnType<typeof useAnimatedRef<View>>;
  base: SharedValue<Spot>; // the open slot
  off: SharedValue<Spot>; // what is left of the glide, decays to zero
  active: SharedValue<number>; // id of the open slot
  gliding: SharedValue<boolean>;
  frame: SharedValue<SkImage | null>;
  dots: SharedValue<number>;
  dot: SharedValue<number>;
  setLook: (look: Look) => void;
  remeasure: { current: (() => void) | null }; // the open slot measures itself again
  slots: Map<number, { ref: ReturnType<typeof useAnimatedRef<View>>; fit: Fit }>; // every slot, by id
};

const StageContext = createContext<Stage | null>(null);
let slotCount = 0;

type Measured = { pageX: number; pageY: number; width: number; height: number };

// Where the Moon goes in a slot measured at m, on a stage measured at st.
function spotOf(m: Measured, st: Measured, fit: Fit): Spot {
  'worklet';
  const x = m.pageX - st.pageX;
  const y = m.pageY - st.pageY;
  const { width: w, height: h } = m;
  const eyes = fit === 'eyes';
  const ms = eyes ? w / EYES_SPAN : Math.min(w, h);
  const ly = h / 2 + (eyes ? EYES_UP * (ms / 2) : 0);
  return {
    x: eyes ? x : 0, y: eyes ? y : 0, w: eyes ? w : st.width, h: eyes ? h : st.height, // a whole Moon is not framed
    mx: x + w / 2, my: y + ly, ms, lx: w / 2, ly,
    dot: eyes ? w / EYES_DOTS : Math.min(DOT, ms / SMALL_DOTS),
    lv: eyes ? 1 : 0,
  };
}

function useStage(): Stage {
  const stage = use(StageContext);
  if (!stage) throw new Error('needs MoonStageProvider');
  return stage;
}

// The Moon page hands over how the Moon looks; the other pages show it as it is.
export function useMoonLook(look: Look) {
  const { setLook } = useStage();
  const { turn, gaze, speech, clock, sun, mood, lowQuality } = look;
  useEffect(() => {
    setLook({ turn, gaze, speech, clock, sun, mood, lowQuality });
  }, [setLook, turn, gaze, speech, clock, sun, mood, lowQuality]);
}

// For scrolling pages: call when a scroll has ended, so the next glide starts where the Moon really is.
export function useMoonRemeasure(): () => void {
  const { remeasure } = useStage();
  return useCallback(() => {
    setTimeout(() => remeasure.current?.(), 60);
  }, [remeasure]);
}

type PictureProps = { frame: SharedValue<SkImage | null>; dots: SharedValue<number>; dot: SharedValue<number>; cx: SharedValue<number>; cy: SharedValue<number> };

// Shows the rendered Moon: its dots centred on (cx, cy) of the canvas.
function MoonPicture({ frame, dots, dot, cx, cy }: PictureProps) {
  const size = useDerivedValue(() => Math.min(GRID_MAX, Math.round(dots.value)) * dot.value);
  const x = useDerivedValue(() => cx.value - size.value / 2);
  const y = useDerivedValue(() => cy.value - size.value / 2);
  return (
    <Canvas style={styles.fill}>
      <Image image={frame} x={x} y={y} width={size} height={size} fit="fill" sampling={nearest} />
    </Canvas>
  );
}

// Where the Moon sits on a page. Children are drawn above it.
export function MoonSlot({ fit = 'whole', style, children }: { fit?: Fit; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { stageRef, base, off, active, gliding, frame, dots, dot, remeasure, slots } = useStage();
  const ref = useAnimatedRef<View>();
  const [id] = useState(() => ++slotCount);
  const focused = useIsFocused();
  const tries = useRef(0);

  useEffect(() => {
    slots.set(id, { ref, fit });
    return () => {
      slots.delete(id);
    };
  }, [slots, id, ref, fit]);

  // glide: from where the Moon is drawn now to this slot. Not gliding (a scroll ended): only correct the numbers.
  const sync = useCallback((glide: boolean) => {
    // every slot that could be the open one: the glide starts where that one really is now (it may have scrolled)
    const others = [...slots.entries()].filter(([k]) => k !== id).map(([k, v]) => ({ id: k, ref: v.ref, fit: v.fit }));
    const place = () => {
      'worklet';
      const m = measure(ref);
      const st = measure(stageRef);
      if (!m || !st || m.width < 1 || m.height < 1) return false;
      const next = spotOf(m, st, fit);
      let b = base.value;
      const o = off.value;
      if (!gliding.value) {
        for (const other of others) {
          if (other.id !== active.value) continue;
          const pm = measure(other.ref);
          if (pm && pm.width >= 1 && pm.height >= 1) b = spotOf(pm, st, other.fit);
        }
      }
      const first = b.ms === 0;
      const same = active.value === id;
      base.value = next;
      active.value = id;
      if (first) {
        off.value = ZERO;
        return true;
      }
      if (!glide && same) return true; // the picture is in the page and already right
      off.value = {
        x: b.x + o.x - next.x, y: b.y + o.y - next.y, w: b.w + o.w - next.w, h: b.h + o.h - next.h,
        mx: b.mx + o.mx - next.mx, my: b.my + o.my - next.my, ms: b.ms + o.ms - next.ms, lx: 0, ly: 0,
        dot: b.dot + o.dot - next.dot, lv: b.lv + o.lv - next.lv,
      };
      gliding.value = true; // in this same frame, so the picture never shows in two places or none
      return true;
    };
    // a page that just opened may not be laid out yet
    const again = () => {
      if (tries.current++ < 8) setTimeout(() => sync(glide), 50);
    };
    scheduleOnUI(() => {
      'worklet';
      if (!place()) scheduleOnRN(again);
    });
  }, [ref, stageRef, fit, base, off, active, gliding, id, slots]);

  useEffect(() => {
    if (!focused) return;
    tries.current = 0;
    sync(true);
    const own = () => sync(false);
    remeasure.current = own;
    return () => {
      if (remeasure.current === own) remeasure.current = null;
    };
  }, [focused, sync, remeasure]);

  // at rest the slot shows the Moon itself, so it moves with the page
  const shown = useAnimatedStyle(() => ({ opacity: !gliding.value && active.value === id ? 1 : 0 }));
  const cx = useDerivedValue(() => base.value.lx);
  const cy = useDerivedValue(() => base.value.ly);

  return (
    <Animated.View ref={ref} style={[style, styles.slot]} collapsable={false} onLayout={() => focused && sync(true)}>
      <Animated.View style={[styles.fill, shown]} pointerEvents="none">
        <MoonPicture frame={frame} dots={dots} dot={dot} cx={cx} cy={cy} />
      </Animated.View>
      {children}
    </Animated.View>
  );
}

const ASIDE: [number, number, number] = [0.8, 0.3, 0.52]; // before the Moon page has handed over its look

export function MoonStageProvider({ children, bottom }: { children: ReactNode; bottom: number }) {
  const stageRef = useAnimatedRef<View>();
  const base = useSharedValue<Spot>(ZERO);
  const off = useSharedValue<Spot>(ZERO);
  const active = useSharedValue(0);
  const gliding = useSharedValue(false);
  const still = useSharedValue<number[]>([0, 0, 0]);
  const silent = useSharedValue<Speech>({ start: 0, list: [] });
  const [look, setLook] = useState<Look | null>(null);
  const remeasure = useRef<(() => void) | null>(null);
  const [slots] = useState(() => new Map<number, { ref: ReturnType<typeof useAnimatedRef<View>>; fit: Fit }>());

  useFrameCallback((f) => {
    if (!gliding.value) return;
    const o = off.value;
    const left = Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.w) + Math.abs(o.h) + Math.abs(o.mx) + Math.abs(o.my) + Math.abs(o.ms) + Math.abs(o.lv) * 100 + Math.abs(o.dot) * 100;
    if (left < 0.4) {
      off.value = ZERO;
      gliding.value = false; // the slot takes over in this frame
      return;
    }
    const dt = f.timeSincePreviousFrame ?? 16;
    const k = Math.exp(-dt / GLIDE_MS);
    const c = Math.exp(-dt / CLIP_MS);
    off.value = { x: o.x * c, y: o.y * c, w: o.w * c, h: o.h * c, mx: o.mx * k, my: o.my * k, ms: o.ms * k, lx: 0, ly: 0, dot: o.dot * k, lv: o.lv * k };
  });

  // dots for this frame: their size glides with the Moon, always whole device pixels
  const slow = look?.lowQuality ?? false;
  const dot = useDerivedValue(() => Math.max(1, Math.round((base.value.dot + off.value.dot) * (slow ? 1.5 : 1) * PR)) / PR);
  const dots = useDerivedValue(() => Math.floor(Math.max(1, base.value.ms + off.value.ms) / dot.value));

  // a close-up holds the head level, so the eyes lie straight across the page
  const lookTurn = look?.turn ?? still;
  const turn = useDerivedValue(() => {
    const t = lookTurn.value;
    const level = base.value.lv + off.value.lv;
    return [t[0], t[1], t[2] * (1 - level)];
  });

  const frame = useMoonFrame({
    turn,
    gaze: look?.gaze ?? still,
    speech: look?.speech ?? silent,
    clock: look?.clock,
    sun: look?.sun ?? ASIDE,
    mood: look?.mood ?? 'asleep',
    lowQuality: slow,
    dots,
  });

  const [stage] = useState<Stage>(() => ({ stageRef, base, off, active, gliding, frame, dots, dot, setLook, remeasure, slots }));

  // the gliding copy, shown only while gliding
  const glide = useAnimatedStyle(() => {
    const b = base.value;
    const o = off.value;
    return {
      opacity: gliding.value ? 1 : 0,
      width: Math.max(0, b.w + o.w),
      height: Math.max(0, b.h + o.h),
      transform: [{ translateX: b.x + o.x }, { translateY: b.y + o.y }],
    };
  });
  const cx = useDerivedValue(() => base.value.mx + off.value.mx - (base.value.x + off.value.x));
  const cy = useDerivedValue(() => base.value.my + off.value.my - (base.value.y + off.value.y));

  return (
    <StageContext value={stage}>
      {children}
      <View ref={stageRef} style={[styles.stage, { bottom }]} pointerEvents="none" collapsable={false}>
        <Animated.View style={[styles.window, glide]}>
          <MoonPicture frame={frame} dots={dots} dot={dot} cx={cx} cy={cy} />
        </Animated.View>
      </View>
    </StageContext>
  );
}

const styles = StyleSheet.create({
  stage: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  window: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  slot: { overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
});

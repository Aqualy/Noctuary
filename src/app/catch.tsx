// The Catch, "find him": our Moon stands in the camera's sky where the real Moon is. Hold him in
// the ring, get pulled in, hear tonight's omen. Nothing from the camera is kept.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Canvas, Circle, Line, Path, Skia, useClock, vec } from '@shopify/react-native-skia';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, interpolateColor, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../auth/SessionProvider';
import { useSkyAim } from '../catch/useSkyAim';
import { Icon, InkButton, OutlineButton, TextLink } from '../components/ui';
import { MoonPrintCanvas } from '../moon/MoonPrintCanvas';
import { useSlowPhone } from '../moon/useSlowPhone';
import { useNights } from '../nights/NightsProvider';
import { guidance } from '../sky/aim';
import { compassOf, daysFromNewMoon, errandFor, planetAt } from '../sky/errands';
import { monthOfNight } from '../sky/month';
import { useSharedMoon } from '../sky/MoonProvider';
import { sunVector } from '../sky/pose';
import { clockTime } from '../sky/when';
import { colors, fonts } from '../theme';
import { omen } from '../voice/lines';
import { useVoice } from '../voice/useVoice';
import { allowCalls } from '../notify/calls';
import { callsAsked, callsOn, useSetting } from '../settings';

const MOON_DEG = 8; // drawn this wide in the sky (the real Moon is half a degree), so compass error still covers it
const ENTER_DEG = 5; // in the ring
const LEAVE_DEG = 7;
const HOLD_MS = 1000;
const PULL_MS = 850;
const SKY = '#14170F'; // the printed sky, without a camera

type Phase = 'find' | 'pull' | 'omen' | 'done';

export default function CatchScreen() {
  const { session } = useSession();
  return session ? <Catch userId={session.user.id} /> : null;
}

function Catch({ userId }: { userId: string }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const slow = useSlowPhone();
  const { moon, place } = useSharedMoon();
  const { night, months, changeTonight } = useNights();
  const intention = months[monthOfNight(night).key]?.intention ?? null;
  // the errand as it was when the Catch opened: a refresh of the sky does not change the task halfway
  const [errand] = useState(() => errandFor({ moon, place, hasIntention: intention !== null, newMoonDays: daysFromNewMoon(moon) }));
  const planet = useMemo(() => (errand.planet ? planetAt(errand.planet, place) : null), [errand.planet, place]);

  const [permission, requestPermission] = useCameraPermissions();
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [permission, requestPermission]);
  const camera = permission?.granted === true;

  const [phase, setPhase] = useState<Phase>('find');
  const aim = useSkyAim(phase === 'find', width, height, { azimuth: moon.azimuth, altitude: moon.altitude }, planet);
  const trusting = aim.state === 'none'; // no compass: he waits in the middle

  const clock = useClock();
  const { speech, subtitle, mood, say, stop } = useVoice(clock, 1);
  useEffect(() => stop, [stop]);
  const turn = useSharedValue<number[]>([0, 0, 0]);
  const gaze = useSharedValue<number[]>([0, 0]);
  const sun = useMemo(() => sunVector(moon), [moon]);

  // sizes: drawn once large, shown small in the sky
  const big = Math.round(Math.min(width, height) * 0.74);
  const small = 2 * aim.focal * Math.tan((MOON_DEG / 2) * (Math.PI / 180));
  const ring = aim.focal * Math.tan((LEAVE_DEG - 0.5) * (Math.PI / 180));
  const cx = width / 2;
  const cy = height / 2;
  const restY = insets.top + 40 + big / 2; // where he speaks from

  // holding him in the ring
  const hold = useSharedValue(0);
  const pull = useSharedValue(0);
  const holdingSince = useRef<number | null>(null);
  const [inRing, setInRing] = useState(false);
  const [saved, setSaved] = useState<'saving' | 'saved' | 'failed'>('saving');
  const [caughtAt, setCaughtAt] = useState<Date | null>(null);

  const save = useCallback(async (at: Date) => {
    setSaved('saving');
    setSaved((await changeTonight({ caught_at: at.toISOString(), errand: errand.kind })) ? 'saved' : 'failed');
  }, [changeTonight, errand.kind]);

  const done = useRef(false);
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (later.current) clearTimeout(later.current);
  }, []);
  const caught = useCallback(async () => {
    if (done.current) return;
    done.current = true;
    const at = new Date();
    setCaughtAt(at);
    setPhase('pull');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    pull.value = withTiming(1, { duration: still ? 400 : PULL_MS, easing: Easing.in(Easing.cubic) });
    save(at);
    AsyncStorage.setItem(`omen:${userId}:${night}`, 'yes').catch(() => {});
    later.current = setTimeout(async () => {
      setPhase('omen');
      const line = omen(userId, night, false);
      await say(line.text, line.mood);
      setPhase('done');
    }, (still ? 400 : PULL_MS) + 250);
  }, [pull, still, save, userId, night, say]);

  useEffect(() => {
    if (phase !== 'find' || trusting || !aim.seen) return;
    const off = aim.seen.off;
    const inside = inRing ? off < LEAVE_DEG : off < ENTER_DEG;
    if (inside !== inRing) {
      setInRing(inside);
      holdingSince.current = inside ? Date.now() : null;
      hold.value = inside ? withTiming(1, { duration: HOLD_MS }) : withTiming(0, { duration: 200 });
      if (inside) {
        setWarm(true);
        Haptics.selectionAsync().catch(() => {});
      }
      return;
    }
    if (inside && holdingSince.current !== null) {
      const held = Date.now() - holdingSince.current;
      if (held >= HOLD_MS) caught();
      else if (Math.floor(held / 250) !== Math.floor((held - 100) / 250)) Haptics.selectionAsync().catch(() => {});
    }
  }, [aim.seen, phase, trusting, inRing, hold, caught]);

  // he waits in the middle when there is no compass
  useEffect(() => {
    if (!trusting) return;
    setWarm(true);
    aim.moonX.value = cx;
    aim.moonY.value = cy;
    aim.moonOn.value = 1;
    aim.arrow.value = { ...aim.arrow.value, on: 0 };
  }, [trusting, aim.moonX, aim.moonY, aim.moonOn, aim.arrow, cx, cy]);

  // Two Moons: a crisp small one in the sky, and the large one he becomes. The large one is made
  // while you hold him in the ring, so it is ready (and drawn) before the rush; they cross-fade.
  const [warm, setWarm] = useState(false);
  const where2 = (p: number) => {
    'worklet';
    return { x: aim.moonX.value + (cx - aim.moonX.value) * p, y: aim.moonY.value + (restY - aim.moonY.value) * p, size: small + (big - small) * p };
  };
  const skyMoonStyle = useAnimatedStyle(() => {
    const p = pull.value;
    const at = where2(p);
    return {
      opacity: Math.max(aim.moonOn.value, p > 0 ? 1 : 0) * (p < 0.75 ? 1 : 1 - (p - 0.75) / 0.25),
      transform: [{ translateX: at.x - small / 2 }, { translateY: at.y - small / 2 }, { scale: at.size / small }],
    };
  });
  const bigMoonStyle = useAnimatedStyle(() => {
    const p = pull.value;
    const at = where2(p);
    return {
      opacity: p < 0.6 ? 0 : Math.min(1, (p - 0.6) / 0.3),
      transform: [{ translateX: at.x - big / 2 }, { translateY: at.y - big / 2 }, { scale: at.size / big }],
    };
  });
  const pictureStyle = useAnimatedStyle(() => ({ transform: [{ scale: still ? 1 : 1 + 1.4 * pull.value * pull.value }] }));
  const paperStyle = useAnimatedStyle(() => ({ opacity: pull.value }));
  const reticleStyle = useAnimatedStyle(() => ({ opacity: 1 - pull.value }));
  const arrowStyle = useAnimatedStyle(() => ({
    opacity: aim.arrow.value.on * (1 - pull.value),
    transform: [{ translateX: aim.arrow.value.x - 22 }, { translateY: aim.arrow.value.y - 22 }, { rotate: `${aim.arrow.value.angle}rad` }],
  }));
  const planetStyle = useAnimatedStyle(() => ({
    opacity: aim.planetAt.value.on * (1 - pull.value),
    transform: [{ translateX: aim.planetAt.value.x - 14 }, { translateY: aim.planetAt.value.y - 14 }],
  }));

  // the ring prints itself while you hold
  const arc = useMemo(() => Skia.Path.Circle(cx, cy, ring), [cx, cy, ring]);
  const glow = small * 0.62; // a soft paper halo around the sky Moon

  // printed streaks closing in as you are pulled
  const streaks = useDerivedValue(() => {
    const path = Skia.PathBuilder.Make();
    const p = pull.value;
    if (p <= 0 || p >= 1 || still) return path.build();
    const reach = Math.hypot(width, height) / 2;
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + (i % 3) * 0.07;
      const length = reach * (0.18 + 0.12 * ((i * 7) % 5) / 5);
      const outer = reach * (1.3 - 1.05 * p) + length;
      const inner = Math.max(big * 0.3, outer - length);
      path.moveTo(cx + Math.cos(a) * inner, restY + Math.sin(a) * inner);
      path.lineTo(cx + Math.cos(a) * outer, restY + Math.sin(a) * outer);
    }
    return path.build();
  });
  const streakOpacity = useDerivedValue(() => Math.sin(pull.value * Math.PI));
  const streakColor = useDerivedValue(() => interpolateColor(pull.value, [0.35, 0.65], [colors.paper, colors.ink]));
  const horizonP1 = useDerivedValue(() => vec(aim.horizon.value.x1, aim.horizon.value.y1));
  const horizonP2 = useDerivedValue(() => vec(aim.horizon.value.x2, aim.horizon.value.y2));
  const horizonOpacity = useDerivedValue(() => aim.horizon.value.on * (1 - pull.value) * 0.6);

  // after the first catch, once: may he call you when he rises?
  const [asked, setAsked] = useSetting(callsAsked);
  const [, setCalls] = useSetting(callsOn);
  const [offer] = useState(() => !callsAsked.get());
  const answerCalls = async (yes: boolean) => {
    setAsked(true);
    if (yes) setCalls(await allowCalls());
  };

  // the ghost errand ends with a question: did the dark part glow? (earthshine)
  const [ghost, setGhost] = useState<'ask' | 'answered'>('ask');
  const answerGhost = (saw: boolean) => {
    setGhost('answered');
    say(
      saw ? 'That glow is earthshine: sunlight that fell on the Earth, bounced to me, and came back to your eyes.' : 'Look beside my bright edge, where it is darkest. It is faint, but it is there.',
      saw ? 'wonder' : 'calm',
    );
  };

  const close = () => {
    stop();
    router.back();
  };
  const notTonight = async () => {
    await changeTonight({ errand: 'skipped' });
    close();
  };

  const up = moon.altitude >= 0;
  const where = `${compassOf(moon.azimuth)}, ${Math.abs(Math.round(moon.altitude))}° ${up ? 'up' : 'below'}`;
  const words = trusting
    ? `Look ${where}.`
    : aim.state === 'waking'
      ? 'Waking the compass…'
      : aim.seen
        ? inRing ? 'Hold still…' : guidance(aim.seen)
        : 'Waking the compass…';
  const face = phase === 'find' ? (inRing ? 'wonder' : up ? 'calm' : 'asleep') : (mood ?? 'wonder');

  return (
    <View style={styles.fill}>
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, pictureStyle]}>
        {camera ? <CameraView style={StyleSheet.absoluteFill} facing="back" active={phase === 'find' || phase === 'pull'} /> : <View style={[StyleSheet.absoluteFill, styles.sky]} />}
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, styles.paper, paperStyle]} pointerEvents="none" />

      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        {!camera && <Line p1={horizonP1} p2={horizonP2} color={colors.paper} strokeWidth={1.5} opacity={horizonOpacity} />}
        <Path path={streaks} color={streakColor} style="stroke" strokeWidth={3} strokeCap="round" opacity={streakOpacity} />
      </Canvas>

      <Animated.View style={[styles.planet, planetStyle]} pointerEvents="none">
        <View style={styles.planetRing} />
        <Text style={styles.planetName}>{errand.planet ?? ''}</Text>
      </Animated.View>

      <Animated.View style={[styles.reticle, reticleStyle]} pointerEvents="none">
        <Canvas style={StyleSheet.absoluteFill}>
          <Circle cx={cx} cy={cy} r={ring} color={colors.paper} style="stroke" strokeWidth={1.5} opacity={0.75} />
          <Path path={arc} color={colors.paper} style="stroke" strokeWidth={5} strokeCap="round" start={0} end={hold} />
        </Canvas>
      </Animated.View>

      <Animated.View style={[styles.moon, { width: small, height: small }, skyMoonStyle]} pointerEvents="none">
        <View style={[styles.glow, { width: glow * 2, height: glow * 2, borderRadius: glow, left: small / 2 - glow, top: small / 2 - glow }]} />
        <MoonPrintCanvas turn={turn} gaze={gaze} speech={speech} sun={sun} mood={face} width={small} height={small} clock={clock} />
      </Animated.View>
      {warm && (
        <Animated.View style={[styles.moon, { width: big, height: big }, bigMoonStyle]} pointerEvents="none">
          <MoonPrintCanvas turn={turn} gaze={gaze} speech={speech} sun={sun} mood={face} width={big} height={big} lowQuality={slow} clock={clock} />
        </Animated.View>
      )}

      <Animated.View style={[styles.arrow, arrowStyle]} pointerEvents="none">
        <Icon name="chevron" size={30} color={colors.ink} />
      </Animated.View>


      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Pressable style={styles.round} onPress={close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={6}>
          <Icon name="close" color={colors.ink} />
        </Pressable>
        {phase === 'find' && (
          <View style={styles.title}>
            <Text style={styles.titleText} numberOfLines={1}>{errand.title}</Text>
          </View>
        )}
      </View>

      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        {phase === 'find' ? (
          <Animated.View key="find" entering={FadeInDown.duration(300)} style={styles.gap}>
            <Text style={styles.eyebrow}>{(up ? 'Find him' : 'Under the world').toUpperCase()} · {where.toUpperCase()}</Text>
            <Text style={styles.words} accessibilityLiveRegion="polite">{words}</Text>
            {!camera && permission && <Text style={styles.small}>No camera: find him in the printed sky. {permission.canAskAgain ? '' : 'You can allow the camera in Settings.'}</Text>}
            {aim.roughCompass && !trusting && <Text style={styles.small}>The compass is unsure. Wave the phone in a figure eight.</Text>}
            {trusting ? (
              <>
                <Text style={styles.small}>This phone has no compass, so he waits in the middle.</Text>
                <InkButton label="I see it with my own eyes" icon="eye" onPress={caught} />
              </>
            ) : (
              <Text style={styles.small}>{up ? 'Hold him in the ring.' : 'Point the phone down: he peeks up through the ground.'}</Text>
            )}
            <TextLink label="Not tonight" onPress={notTonight} dim />
          </Animated.View>
        ) : (
          <Animated.View key="omen" entering={FadeIn.duration(300)} style={styles.gap}>
            <Text style={styles.eyebrow}>{`CAUGHT${caughtAt ? ` AT ${clockTime(caughtAt.toISOString())}` : ''}`}</Text>
            <Text style={styles.subtitle} accessibilityLiveRegion="polite">{subtitle || (phase === 'done' ? omen(userId, night, false).text : ' ')}</Text>
            {saved === 'failed' && (
              <View style={styles.row}>
                <Text style={[styles.small, styles.grow]}>It could not be written down.</Text>
                <OutlineButton label="Retry" onPress={() => caughtAt && save(caughtAt)} />
              </View>
            )}
            {phase === 'done' && errand.kind === 'ghost' && ghost === 'ask' && (
              <View style={styles.offer}>
                <Text style={styles.offerText}>Did my dark part glow, faintly?</Text>
                <View style={styles.row}>
                  <OutlineButton label="Yes, it glowed" onPress={() => answerGhost(true)} style={styles.grow} />
                  <TextLink label="I could not see it" onPress={() => answerGhost(false)} dim />
                </View>
              </View>
            )}
            {phase === 'done' && offer && !asked && Platform.OS !== 'web' && (
              <View style={styles.offer}>
                <Text style={styles.offerText}>May I call you when I rise? Only at night, at most once.</Text>
                <View style={styles.row}>
                  <OutlineButton label="Yes, call me" onPress={() => answerCalls(true)} style={styles.grow} />
                  <TextLink label="No" onPress={() => answerCalls(false)} dim />
                </View>
              </View>
            )}
            {phase === 'done' && <InkButton label="Back to the Moon" onPress={close} busy={saved === 'saving'} />}
          </Animated.View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: SKY },
  sky: { backgroundColor: SKY },
  paper: { backgroundColor: colors.paper },
  reticle: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  moon: { position: 'absolute', left: 0, top: 0 },
  glow: { position: 'absolute', backgroundColor: 'rgba(236, 228, 206, 0.16)' },
  arrow: { position: 'absolute', left: 0, top: 0, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  planet: { position: 'absolute', left: 0, top: 0, width: 28, height: 28, alignItems: 'center' },
  planetRing: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.paper },
  planetName: { position: 'absolute', top: 30, width: 120, textAlign: 'center', color: colors.paper, fontFamily: fonts.body, fontSize: 18 },
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  title: { flexShrink: 1, height: 44, borderRadius: 22, paddingHorizontal: 16, backgroundColor: colors.paper, justifyContent: 'center' },
  titleText: { color: colors.ink, fontFamily: fonts.body, fontSize: 20 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 16 },
  gap: { gap: 8 },
  eyebrow: { color: colors.dim, fontFamily: fonts.body, fontSize: 16, letterSpacing: 0.6 },
  words: { color: colors.ink, fontFamily: fonts.body, fontSize: 28, lineHeight: 31 },
  subtitle: { color: colors.ink, fontFamily: fonts.body, fontSize: 26, lineHeight: 29, minHeight: 58 },
  small: { color: colors.dim, fontFamily: fonts.body, fontSize: 17, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  offer: { gap: 6, paddingVertical: 6, borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: colors.line, marginBottom: 4 },
  offerText: { color: colors.ink, fontFamily: fonts.body, fontSize: 20, lineHeight: 24 },
});

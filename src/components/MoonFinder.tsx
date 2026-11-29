// Find the Moon in the sky: hold the phone flat, the needle points to where the Moon stands.
// The phone's compass (expo-location). Without it, the direction is still given in words.
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { MoonState } from '../sky/types';
import { clockTime } from '../sky/when';
import { colors, fonts } from '../theme';
import { Button } from './Button';
import { Caption, Words } from './Section';

const AIMED = 12; // degrees: close enough
const HOLD_MS = 700; // aimed this long counts as found

type Props = { moon: MoonState; onFound: () => void; onClose: () => void };

const mod = (x: number, n: number) => ((x % n) + n) % n;

export function MoonFinder({ moon, onFound, onClose }: Props) {
  const [heading, setHeading] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const angle = useSharedValue(0); // unwrapped, so the needle never spins the long way round
  const aimedSince = useRef<number | null>(null);

  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    let alive = true;
    (async () => {
      // true north needs permission; without it the magnetic heading is close enough here
      await Location.requestForegroundPermissionsAsync().catch(() => null);
      try {
        const s = await Location.watchHeadingAsync(
          (h) => setHeading(h.trueHeading >= 0 ? h.trueHeading : h.magHeading),
          () => alive && setProblem('The compass of this phone does not answer.'),
        );
        if (alive) sub = s;
        else s.remove();
      } catch {
        if (alive) setProblem('The compass needs permission to know where you are. You can allow it in Settings.');
      }
    })();
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);

  // -180..180: how far to turn, positive is to the right
  const turn = heading === null ? null : mod(moon.azimuth - heading + 540, 360) - 180;

  useEffect(() => {
    if (turn === null) return;
    const now = angle.value;
    angle.value = withTiming(now + (mod(turn - now + 540, 360) - 180), { duration: 180 });
    if (done || Math.abs(turn) > AIMED) {
      aimedSince.current = null;
      return;
    }
    aimedSince.current ??= Date.now();
    if (Date.now() - aimedSince.current > HOLD_MS) {
      setDone(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onFound();
    }
  }, [turn, done, angle, onFound]);

  const needle = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));

  const up = moon.altitude >= 0;
  const where = up ? `${moon.compass}, ${Math.round(moon.altitude)}° up` : `${moon.compass}, under the horizon`;
  const rises = !up && moon.rise && Date.parse(moon.rise) > Date.now() ? ` It rises at ${clockTime(moon.rise)}.` : '';
  const advice =
    turn === null
      ? problem ?? 'Waking the compass…'
      : Math.abs(turn) <= AIMED
        ? up ? `There. Now look ${Math.round(moon.altitude)}° up.` : `There, under your feet.${rises}`
        : `Turn ${turn > 0 ? 'right' : 'left'}, ${Math.round(Math.abs(turn))}°`;

  return (
    <View style={styles.finder}>
      <Caption text={`Finding the Moon: ${where}`} />
      <View style={styles.middle}>
        <View style={styles.rose} accessible={false}>
          <View style={styles.notch} />
          <Animated.View style={[styles.arm, needle]}>
            <View style={[styles.tip, !up && styles.tipUnder]} />
            <View style={styles.shaft} />
          </Animated.View>
          <View style={styles.pin} />
        </View>
        <View style={styles.words}>
          <Text style={styles.advice} accessibilityLiveRegion="polite">{advice}</Text>
          <Words dim>Hold the phone flat, its top pointing away from you, like the notch.</Words>
        </View>
      </View>
      <Button label="Close the compass" onPress={onClose} />
    </View>
  );
}

const ROSE = 132;

const styles = StyleSheet.create({
  finder: {},
  middle: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  rose: { width: ROSE, height: ROSE, marginHorizontal: 12, borderRadius: ROSE / 2, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  notch: { position: 'absolute', top: -9, width: 4, height: 14, backgroundColor: colors.ink }, // ahead of you
  arm: { position: 'absolute', width: 24, height: ROSE - 24, alignItems: 'center' },
  tip: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.paper, borderWidth: 3, borderColor: colors.ink },
  tipUnder: { backgroundColor: colors.ink },
  shaft: { width: 3, height: (ROSE - 24) / 2 - 22, backgroundColor: colors.ink },
  pin: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink },
  words: { flex: 1, paddingRight: 8 },
  advice: { color: colors.ink, fontFamily: fonts.body, fontSize: 26, lineHeight: 30, paddingHorizontal: 14 },
});

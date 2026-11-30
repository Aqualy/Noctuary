import AsyncStorage from '@react-native-async-storage/async-storage';
import { useClock } from '@shopify/react-native-skia';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeInDown, FadeOut, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSession } from '../../auth/SessionProvider';
import { useChat } from '../../chat/useChat';
import { Button } from '../../components/Button';
import { ChatSheet } from '../../components/ChatSheet';
import { MoonFinder } from '../../components/MoonFinder';
import { MoonStatus } from '../../components/MoonStatus';
import { DIAL_MAX, DIAL_MIN, NightDial } from '../../components/NightDial';
import { PrintReveal } from '../../components/PrintReveal';
import { MoonSlot, useMoonLook } from '../../moon/MoonStage';
import { useMoonTouch } from '../../moon/useMoonTouch';
import { useSlowPhone } from '../../moon/useSlowPhone';
import { nightOf } from '../../nights/useNights';
import { useProfile } from '../../profile/ProfileProvider';
import { useChart } from '../../profile/useChart';
import { calculateMoon } from '../../sky/local';
import { DAY_MS, eclipseNear, marksBetween } from '../../sky/marks';
import { useSharedMoon } from '../../sky/MoonProvider';
import { sunVector, trueTurn } from '../../sky/pose';
import { useEclipses } from '../../sky/useEclipses';
import { colors, fonts } from '../../theme';
import { found, greeting, omen, otherNight, remark } from '../../voice/lines';
import { useVoice } from '../../voice/useVoice';

const GREET_AFTER_MS = 2200; // after the print has come off the press
const clampDays = (d: number) => Math.max(DIAL_MIN, Math.min(DIAL_MAX, d));

export default function MoonScreen() {
  const { session } = useSession();
  return session ? <Night userId={session.user.id} /> : null;
}

function Night({ userId }: { userId: string }) {
  const { moon, source, loading, failed, refresh, place } = useSharedMoon();
  const { signs } = useChart();
  const { answers } = useProfile();
  const { eclipses } = useEclipses();
  const params = useLocalSearchParams<{ at?: string }>();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [chatting, setChatting] = useState(false);
  const [finding, setFinding] = useState(false);

  const focused = useIsFocused(); // no drawing behind another tab
  const slow = useSlowPhone();
  const clock = useClock();
  // perigee about 356,500 km, apogee about 406,700 km
  const near = Math.max(0, Math.min(1, (406700 - moon.distanceKm) / 50200));
  const { speech, subtitle, mood, say, stop, muted, toggleMute } = useVoice(clock, 0.6 + 0.4 * near);
  const chat = useChat({ userId, moon, place, signs, onSpeech: say });
  const quiet = !chatting && subtitle === ''; // the Moon may start talking by itself

  // the night dial: days away from `base`; 0 is the live Moon
  const offset = useSharedValue(0);
  const [base, setBase] = useState(() => Date.now());
  const [days, setDays] = useState(0);
  const elsewhen = days !== 0;
  const shown = useMemo(() => (elsewhen ? calculateMoon(place, new Date(base + days * DAY_MS), true) : moon), [elsewhen, place, base, days, moon]);
  const marks = useMemo(() => marksBetween(DIAL_MIN, DIAL_MAX, eclipses, base), [eclipses, base]);

  const tapped = useRef(0);
  const onTap = useCallback(() => {
    if (!quiet) return;
    const line = remark(shown, tapped.current++);
    say(line.text, line.mood);
  }, [quiet, shown, say]);

  const onOmen = useCallback(async () => {
    if (chatting) return;
    const night = nightOf();
    const key = `omen:${userId}:${night}`;
    const again = (await AsyncStorage.getItem(key).catch(() => null)) === 'yes';
    AsyncStorage.setItem(key, 'yes').catch(() => {});
    const line = omen(userId, night, again);
    say(line.text, line.mood);
  }, [chatting, userId, say]);

  const truth = useSharedValue<number[]>(trueTurn(shown));
  const { gesture, drag, noticing, gathering, notice } = useMoonTouch(size, { onTap, onOmen });
  const gaze = useSharedValue<number[]>([0, 0]); // straight ahead
  const turn = useDerivedValue(() => {
    const t = truth.get();
    const d = drag.get();
    return [t[0] + d[0], t[1] + d[1], t[2]];
  });

  // leaving the tab ends the sentence
  useEffect(() => {
    if (!focused) stop();
  }, [focused, stop]);

  useEffect(() => {
    truth.set(trueTurn(shown));
  }, [shown, truth]);

  // The Moon speaks first, once per opening of the app.
  const greeted = useRef(false);
  useEffect(() => {
    if (greeted.current || !focused || chatting) return;
    const timer = setTimeout(async () => {
      greeted.current = true;
      const key = `seen:${userId}`;
      const last = await AsyncStorage.getItem(key).catch(() => null);
      AsyncStorage.setItem(key, String(Date.now())).catch(() => {});
      const line = greeting({ moon, name: answers?.name ?? null, lastVisit: last ? Number(last) : null });
      say(line.text, line.mood);
    }, GREET_AFTER_MS);
    return () => clearTimeout(timer);
  }, [focused, chatting, userId, moon, answers, say]);

  // the dial stopped on another night: the Moon tells of it
  const rest = useCallback((at: number) => {
    const step = Math.round(at * 12) / 12;
    setDays(step);
    if (step === 0 || chatting) return;
    const other = calculateMoon(place, new Date(base + step * DAY_MS), true);
    const line = otherNight(other, step, eclipseNear(marks, step), place.name);
    say(line.text, line.mood);
  }, [chatting, place, base, marks, say]);

  const back = () => {
    stop();
    offset.value = withTiming(0, { duration: 700 }, (done) => {
      if (done) scheduleOnRN(setDays, 0);
    });
  };

  // "tap to see" in the Almanac: turn the dial to that moment
  useEffect(() => {
    if (!params.at) return;
    const now = Date.now();
    const target = clampDays((Date.parse(params.at) - now) / DAY_MS);
    router.setParams({ at: undefined });
    setChatting(false);
    setFinding(false);
    setBase(now);
    offset.value = withTiming(target, { duration: 1200 }, (done) => {
      if (done) scheduleOnRN(rest, target);
    });
  }, [params.at, offset, rest]);

  const sun = useMemo(() => sunVector(shown), [shown]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ width, height });
  };

  const onFound = useCallback(() => {
    const line = found(moon);
    say(line.text, line.mood);
  }, [moon, say]);

  const face = mood ?? (chat.thinking || gathering ? 'stern' : noticing ? 'wonder' : 'calm');
  useMoonLook({ turn, gaze, speech, clock, sun, mood: face, lowQuality: slow }); // drawn by the stage, above all tabs

  return (
    <View style={styles.fill}>
      <GestureDetector gesture={gesture}>
        <View
          style={styles.moon}
          onLayout={onLayout}
          accessible
          accessibilityRole="imagebutton"
          accessibilityHint="The Moon notices you and speaks. Hold it for tonight's omen."
          onAccessibilityTap={notice}
          accessibilityActions={[{ name: 'longpress', label: "Tonight's omen" }]}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && onOmen()}
          accessibilityLabel={`The Moon, ${shown.phaseName}, ${Math.round(shown.illumination)} percent lit`}
        >
          <MoonSlot style={styles.slot}>
            <PrintReveal />
          </MoonSlot>
        </View>
      </GestureDetector>
      {subtitle !== '' && (
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(400)}>
          <Text style={styles.subtitle} accessibilityLiveRegion="polite">{subtitle}</Text>
        </Animated.View>
      )}
      {chatting ? (
        <Animated.View style={styles.chat} entering={FadeInDown.duration(320)}>
          <ChatSheet
            chat={chat}
            muted={muted}
            onMute={toggleMute}
            onClose={() => {
              setChatting(false);
              stop();
            }}
          />
        </Animated.View>
      ) : finding ? (
        <Animated.View entering={FadeInDown.duration(320)}>
          <MoonFinder moon={moon} onFound={onFound} onClose={() => setFinding(false)} />
        </Animated.View>
      ) : (
        <Animated.View entering={FadeIn.duration(300)}>
          <NightDial offset={offset} now={base} marks={marks} onStep={setDays} onRest={rest} label={elsewhen ? `${Math.round(days)} nights from now` : 'Tonight'} />
          <MoonStatus moon={shown} source={source} place={place} loading={loading} failed={failed} onRetry={refresh} elsewhen={elsewhen} />
          {elsewhen ? (
            <Animated.View key="back" entering={FadeIn.duration(220)}>
              <Button label="Back to tonight" onPress={back} mark="←" />
            </Animated.View>
          ) : (
            <Animated.View key="actions" style={styles.actions} entering={FadeIn.duration(220)}>
              <View style={styles.ask}>
                <Button label="Ask the Moon" onPress={() => setChatting(true)} mark="→" />
              </View>
              <View style={styles.find}>
                <Button label="Find it" onPress={() => setFinding(true)} />
              </View>
            </Animated.View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.paper },
  moon: { flex: 1, minHeight: 120 },
  slot: { flex: 1 },
  subtitle: { color: colors.ink, fontFamily: fonts.body, fontSize: 27, lineHeight: 30, textAlign: 'center', paddingHorizontal: 18, paddingBottom: 10 },
  chat: { flex: 1.1 },
  actions: { flexDirection: 'row' },
  ask: { flex: 1.6 },
  find: { flex: 1, borderLeftWidth: 2, borderColor: colors.line },
});

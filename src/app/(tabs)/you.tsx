// You: who the Moon knows (name, nights met, your birth chart), what it may do (call you, speak aloud),
// what it remembers, where you look from, and your account.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSession } from '../../auth/SessionProvider';
import { signOut } from '../../auth/email';
import { ChartWheel, plain, PLANET_GLYPHS } from '../../components/ChartWheel';
import { PlacePicker } from '../../components/PlacePicker';
import { Icon, OutlineButton, Slip, TextLink, ui, type IconName } from '../../components/ui';
import { MoonSlot, useMoonRemeasure } from '../../moon/MoonStage';
import { MoonStamp } from '../../moon/MoonStamp';
import { lookOf } from '../../nights/look';
import { bondOf } from '../../nights/bond';
import { useNights } from '../../nights/NightsProvider';
import { allowCalls, stopCalls } from '../../notify/calls';
import { useProfile } from '../../profile/ProfileProvider';
import { useChart } from '../../profile/useChart';
import { useReading } from '../../profile/useReading';
import { callsOn, useSetting, voiceMuted } from '../../settings';
import { signOf, type Chart } from '../../sky/chart';
import { useSharedMoon } from '../../sky/MoonProvider';
import { day } from '../../sky/when';
import { BAR_SPACE, colors, fonts } from '../../theme';

export default function YouScreen() {
  const { session } = useSession();
  return session ? <You userId={session.user.id} /> : null;
}

function You({ userId }: { userId: string }) {
  const { answers, askAgain } = useProfile();
  const { chart, hash } = useChart();
  const { place, setPlace } = useSharedMoon();
  const { night, nights } = useNights();
  const remeasure = useMoonRemeasure();
  const [calls, setCalls] = useSetting(callsOn);
  const [muted, setMuted] = useSetting(voiceMuted);
  const [choosing, setChoosing] = useState(false);
  const [callProblem, setCallProblem] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [reading, setReading] = useState(false);

  const bond = useMemo(() => bondOf(nights ?? [], night, userId), [nights, night, userId]);
  const caught = (nights ?? []).filter((n) => n.caught_at).length;
  const tonight = useMemo(() => lookOf(night, place), [night, place]);

  const toggleCalls = async (on: boolean) => {
    setCallProblem(null);
    if (!on) {
      setCalls(false);
      stopCalls();
      return;
    }
    const allowed = await allowCalls();
    setCalls(allowed);
    if (!allowed) setCallProblem(Platform.OS === 'web' ? 'Calls work in the phone app only.' : 'Notifications are off for this app. You can allow them in Settings.');
  };

  const out = async () => {
    setSigningOut(true);
    const problem = await signOut().catch(() => 'Something went wrong. Try again.');
    setSigningOut(false);
    if (problem) Alert.alert('Not signed out', problem);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} onScrollEndDrag={remeasure} onMomentumScrollEnd={remeasure} keyboardShouldPersistTaps="handled">
      <View style={styles.who}>
        <MoonStamp sun={tonight.sun} turn={tonight.turn} size={64} />
        <View style={styles.grow}>
          <Text style={styles.name} accessibilityRole="header" numberOfLines={1}>{answers?.name ?? 'You'}</Text>
          <Text style={ui.detail}>{nights === null ? ' ' : `${bond.met} ${bond.met === 1 ? 'night' : 'nights'} met · ${caught} caught`}</Text>
        </View>
      </View>

      <Slip>
        {chart ? (
          <ChartCard chart={chart} reading={reading} onRead={() => setReading((r) => !r)} />
        ) : (
          <View style={styles.noChart}>
            <MoonSlot style={styles.waiting} />
            <View style={styles.grow}>
              <Text style={ui.text}>The Moon does not know your birth date yet, so there is no chart to draw.</Text>
              <View style={styles.left}>
                <TextLink label="Tell the Moon" onPress={askAgain} />
              </View>
            </View>
          </View>
        )}
      </Slip>
      {chart && reading && <Reading chart={chart} hash={hash} userId={userId} />}

      <Text style={styles.group}>THE MOON</Text>
      <Slip>
        <Row icon="bell" label="Call me when I rise" first right={<Switch value={calls} onValueChange={toggleCalls} trackColor={{ true: colors.ink, false: colors.line }} thumbColor={colors.paper} accessibilityLabel="Call me when I rise" />} />
        {callProblem && <Text style={[styles.alarm, styles.inside]}>{callProblem}</Text>}
        <Row icon="sound" label="Voice" right={<Switch value={!muted} onValueChange={(v) => setMuted(!v)} trackColor={{ true: colors.ink, false: colors.line }} thumbColor={colors.paper} accessibilityLabel="Voice" />} />
        <Row icon="memory" label="What I remember" onPress={() => router.push('/memory')} />
        <Row icon="pin" label="Where you look from" value={place.name} onPress={() => setChoosing((c) => !c)} />
        {choosing && (
          <View style={styles.inside}>
            <PlacePicker
              value={null}
              onChange={(p) => {
                if (!p) return;
                setPlace({ name: p.label.split(',')[0], lat: Math.round(p.lat * 100) / 100, lon: Math.round(p.lon * 100) / 100 });
                setChoosing(false);
              }}
            />
          </View>
        )}
      </Slip>

      <Text style={styles.group}>ACCOUNT</Text>
      <Slip>
        <Row label={chart ? 'Birth details' : 'Tell the Moon your birth date'} value={answers?.birth_date ? day(answers.birth_date) : undefined} onPress={askAgain} first />
        <Row icon="out" label="Sign out" danger onPress={out} right={signingOut ? <ActivityIndicator color={colors.warning} /> : <View />} />
      </Slip>
      <Text style={[ui.detail, styles.note]}>Your nights, lines and answers are kept in your account. Other people cannot see them.</Text>
    </ScrollView>
  );
}

function Row({ icon, label, value, right, onPress, first = false, danger = false }: { icon?: IconName; label: string; value?: string; right?: React.ReactNode; onPress?: () => void; first?: boolean; danger?: boolean }) {
  const body = (
    <>
      {icon && <Icon name={icon} color={danger ? colors.warning : colors.ink} />}
      <Text style={[styles.rowLabel, danger && styles.danger]} numberOfLines={1}>{label}</Text>
      {value && <Text style={styles.value} numberOfLines={1}>{value}</Text>}
      {right ?? (onPress ? <Icon name="chevron" size={18} color={colors.dim} /> : null)}
    </>
  );
  if (!onPress) return <View style={[styles.row, !first && styles.rowLine]}>{body}</View>;
  return (
    <Pressable style={({ pressed }) => [styles.row, !first && styles.rowLine, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label}>
      {body}
    </Pressable>
  );
}

function ChartCard({ chart, reading, onRead }: { chart: Chart; reading: boolean; onRead: () => void }) {
  const sign = (name: string) => chart.planets.find((p) => p.name === name)?.sign ?? '';
  return (
    <View style={styles.chart}>
      <ChartWheel chart={chart} size={150} />
      <View style={styles.grow}>
        {chart.ascendant !== null && <Text style={ui.text}>{`Rising ${signOf(chart.ascendant)}`}</Text>}
        <Text style={ui.text}>{`Sun ${sign('Sun')}`}</Text>
        <Text style={ui.text}>{`Moon ${sign('Moon')}`}</Text>
        <View style={styles.left}>
          <TextLink label={reading ? 'Close my chart' : 'Read my chart ›'} onPress={onRead} />
        </View>
      </View>
    </View>
  );
}

// The whole chart and the Moon's reading of it.
function Reading({ chart, hash, userId }: { chart: Chart; hash: string; userId: string }) {
  const { reading, outdated, status, busy, message, load, make } = useReading(userId, chart, hash);
  const unsure = chart.planets.filter((p) => !p.certain).map((p) => p.name);
  const placed = (p: Chart['planets'][number]) => `${p.certain ? p.sign : `${p.sign}?`}${p.house === null ? '' : `, house ${p.house}`}`;
  return (
    <Slip>
      <View style={[styles.inside, styles.top, styles.gap]}>
        <Text style={styles.small}>THE MOON READS YOUR CHART</Text>
        {status === 'loading' && <Text style={ui.detail}>Looking for your reading…</Text>}
        {status === 'error' && (
          <>
            <Text style={ui.text}>Your reading could not be loaded.</Text>
            <View style={styles.left}>
              <TextLink label="Try again" onPress={load} />
            </View>
          </>
        )}
        {reading && <Text style={ui.text}>{reading.text}</Text>}
        {outdated && <Text style={ui.detail}>This was read from your earlier birth details.</Text>}
        {message && <Text style={styles.alarm}>{message}</Text>}
        {status === 'ready' && (!reading || outdated) && (
          <>
            <OutlineButton label={busy ? 'The Moon is reading' : 'Read my chart'} onPress={make} busy={busy} />
            <Text style={ui.detail}>Made by an AI service (Groq) from your signs and houses, never from your birth date or place. It costs one question.</Text>
          </>
        )}
        <Text style={ui.detail}>Astrology is symbolic. It does not predict anything.</Text>
        <Text style={[styles.small, styles.space]}>ALL PLACEMENTS</Text>
        {chart.ascendant !== null && <Text style={ui.text}>{`Rising: ${signOf(chart.ascendant)}`}</Text>}
        {chart.planets.map((p) => (
          <View key={p.name} style={styles.placement}>
            <Text style={styles.glyph}>{plain(PLANET_GLYPHS[p.name] ?? '')}</Text>
            <Text style={[ui.text, styles.grow]}>{p.name}</Text>
            <Text style={ui.text}>{placed(p)}</Text>
          </View>
        ))}
        {chart.ascendant === null && <Text style={ui.detail}>{`No rising sign or houses: they need a birth time and place.${unsure.length ? ` Uncertain without them: ${unsure.join(', ')}.` : ''}`}</Text>}
      </View>
    </Slip>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: BAR_SPACE + 16, gap: 12 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 4 },
  grow: { flex: 1 },
  name: { color: colors.ink, fontFamily: fonts.title, fontSize: 40, lineHeight: 44 },
  chart: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  noChart: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  waiting: { width: 96, height: 96 },
  left: { alignItems: 'flex-start' },
  group: { color: colors.dim, fontFamily: fonts.body, fontSize: 16, letterSpacing: 0.6, paddingHorizontal: 6, paddingTop: 8 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 },
  rowLine: { borderTopWidth: 1.5, borderColor: colors.line },
  pressed: { backgroundColor: colors.band },
  rowLabel: { flex: 1, color: colors.ink, fontFamily: fonts.body, fontSize: 21 },
  value: { color: colors.dim, fontFamily: fonts.body, fontSize: 19, maxWidth: '40%' },
  danger: { color: colors.warning },
  inside: { paddingHorizontal: 16, paddingBottom: 12 },
  top: { paddingTop: 12 },
  gap: { gap: 6 },
  small: { color: colors.dim, fontFamily: fonts.body, fontSize: 16, letterSpacing: 0.4 },
  space: { paddingTop: 8 },
  placement: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  glyph: { color: colors.ink, fontSize: 18, width: 24 },
  alarm: { color: colors.warning, fontFamily: fonts.body, fontSize: 18 },
  note: { paddingHorizontal: 6 },
});

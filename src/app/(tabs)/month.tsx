// Month: this lunar month as a ring of nights around the Moon, and the book of earlier months.
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSession } from '../../auth/SessionProvider';
import { LineSheet } from '../../components/LineSheet';
import { MonthPage } from '../../components/MonthPage';
import { MonthRing, STAR } from '../../components/MonthRing';
import { Glyph } from '../../components/NightDial';
import { Eyebrow, Pill, Segmented, Slip, TextLink, ui } from '../../components/ui';
import type { Prompt } from '../../journal/prompts';
import { MoonSlot, useMoonRemeasure } from '../../moon/MoonStage';
import { MoonStamp } from '../../moon/MoonStamp';
import { eveningOf, lookOf, type Look } from '../../nights/look';
import { useNights, type Night } from '../../nights/NightsProvider';
import { folkloreFor } from '../../sky/folklore';
import { monthName, monthOfNight, quartersOf, type LunarMonth } from '../../sky/month';
import { useSharedMoon } from '../../sky/MoonProvider';
import { rareNight } from '../../sky/rare';
import { useEclipses } from '../../sky/useEclipses';
import { clockTime, dayTime, shortDay } from '../../sky/when';
import { colors, fonts } from '../../theme';
import { useProfile } from '../../profile/ProfileProvider';
import { bondOf } from '../../nights/bond';

const KIND: Record<string, 'new' | 'first' | 'full' | 'last'> = { 'New Moon': 'new', 'First Quarter': 'first', 'Full Moon': 'full', 'Last Quarter': 'last' };
const QUARTER_NAME = { new: 'New moon', first: 'First quarter', full: 'Full moon', last: 'Last quarter' } as const;
const INTENTION: Prompt = { kind: 'intention', question: 'What is this month for?', short: 'One thing to plant', eyebrow: 'Your intention' };

export default function MonthScreen() {
  const { session } = useSession();
  return session ? <Month userId={session.user.id} /> : null;
}

function Month({ userId }: { userId: string }) {
  const { place } = useSharedMoon();
  const { night: tonight, nights, months, failed, load } = useNights();
  const [view, setView] = useState<'month' | 'book'>('month');
  const month = useMemo(() => monthOfNight(tonight), [tonight]);
  const kept = useMemo(() => Object.fromEntries((nights ?? []).map((n) => [n.local_date, n])), [nights]);
  const sofar = month.nights.filter((n) => n <= tonight);
  const came = sofar.filter((n) => kept[n]).length;

  return (
    <View style={styles.screen}>
      <View style={styles.head}>
        <Text style={styles.eyebrow}>{`From the new moon of ${shortDay(month.key).slice(4)}`.toUpperCase()}</Text>
        <View style={styles.titleRow}>
          <Text style={styles.title} accessibilityRole="header">{monthName(month)}</Text>
          {nights !== null && <Pill label={`${came} of ${sofar.length} nights kept`}>{`${came} of ${sofar.length} nights`}</Pill>}
        </View>
        <Segmented options={[{ value: 'month', label: 'This month' }, { value: 'book', label: 'Book' }]} value={view} onChange={setView} />
      </View>
      {failed && nights === null ? (
        <View style={styles.problem}>
          <Text style={ui.text}>Your nights could not be loaded.</Text>
          <TextLink label="Try again" onPress={load} />
        </View>
      ) : nights === null ? (
        <ActivityIndicator style={styles.wait} color={colors.ink} />
      ) : view === 'month' ? (
        <ThisMonth key="month" userId={userId} month={month} tonight={tonight} kept={kept} place={place} intention={months[month.key]?.intention ?? null} />
      ) : (
        <Book key="book" month={month} nights={nights} />
      )}
    </View>
  );
}

type ThisProps = { userId: string; month: LunarMonth; tonight: string; kept: Record<string, Night>; place: { name: string; lat: number; lon: number }; intention: string | null };

function ThisMonth({ userId, month, tonight, kept, place, intention }: ThisProps) {
  const { width } = useWindowDimensions();
  const { moon, source, failed, loading, refresh } = useSharedMoon();
  const { eclipses, failed: noEclipses, load: loadEclipses } = useEclipses();
  const { nights, words, setIntention, remove, busy, message } = useNights();
  const { answers } = useProfile();
  const remeasure = useMoonRemeasure();
  const [selected, setSelected] = useState(tonight);
  const [planting, setPlanting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const bond = useMemo(() => bondOf(nights ?? [], tonight, userId), [nights, tonight, userId]);

  const quarters = useMemo(() => quartersOf(month), [month]);
  const looks = useMemo(() => {
    const all: Record<string, Look> = {};
    for (const n of month.nights) if (kept[n] || n === selected) all[n] = lookOf(n, place);
    return all;
  }, [month, kept, selected, place]);
  const rare = useMemo(() => {
    const all: Record<string, string[]> = {};
    for (const n of month.nights) {
      const found = rareNight(n, { latitude: place.lat, birthDate: answers?.birth_date, firstNight: bond.firstNight, eclipses });
      if (found.length) all[n] = found.map((r) => r.label);
    }
    return all;
  }, [month, place.lat, answers?.birth_date, bond.firstNight, eclipses]);

  const ring = Math.min(width - 24, 380);
  const index = month.nights.indexOf(selected);
  const step = (by: number) => {
    const next = month.nights[Math.max(0, Math.min(month.nights.length - 1, index + by))];
    setSelected(next);
    setRemoving(false);
  };
  const select = useCallback((n: string) => {
    setSelected(n);
    setRemoving(false);
  }, []);

  const comingRare = month.nights.filter((n) => n >= tonight && rare[n]);
  const plant = async (line: string) => {
    const ok = await setIntention(month.key, line);
    if (ok) setPlanting(false);
    return ok;
  };

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content} onScrollEndDrag={remeasure} onMomentumScrollEnd={remeasure}>
      <Animated.View entering={FadeIn.duration(300)} style={styles.ringWrap}>
        <MonthRing size={ring} nights={month.nights} tonight={tonight} kept={kept} looks={looks} quarters={quarters} rare={rare} selected={selected} onSelect={select}>
          <MoonSlot style={{ width: ring * 0.46, height: ring * 0.46 }} />
          <TextLink label="Tonight ↗" onPress={() => router.navigate('/')} dim />
        </MonthRing>
      </Animated.View>

      <NightCard
        night={selected}
        tonight={tonight}
        kept={kept[selected]}
        look={looks[selected]}
        quarter={quarters[selected]?.kind}
        rare={rare[selected]}
        said={words[selected]}
        first={index === 0}
        last={index === month.nights.length - 1}
        onStep={step}
        removing={removing}
        busy={busy}
        onRemove={() => (removing ? kept[selected] && remove(kept[selected].id).then(() => setRemoving(false)) : setRemoving(true))}
        onKeep={() => setRemoving(false)}
      />
      {message && <Text style={styles.alarm} accessibilityRole="alert">{message}</Text>}

      {comingRare.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {comingRare.map((n) => (
            <Pill key={n} onPress={() => select(n)} label={`${shortDay(n)}: ${rare[n].join(', ')}`}>{`${STAR} ${shortDay(n).slice(0, -4)} · ${rare[n][0]}`}</Pill>
          ))}
        </ScrollView>
      )}

      <Slip>
        <Eyebrow right={<TextLink label={intention ? 'Change' : 'Plant it'} onPress={() => setPlanting(true)} />}>This month’s intention</Eyebrow>
        <Text style={[ui.text, styles.inside]}>{intention ? `“${intention}”` : 'Not planted yet. What is this month for?'}</Text>
      </Slip>

      <Slip>
        <Eyebrow>{`Tonight in ${place.name}`}</Eyebrow>
        <View style={[styles.twin, styles.inside]}>
          <Text style={ui.text}>{moon.rise ? `Rises ${clockTime(moon.rise)}` : 'Does not rise today'}</Text>
          <Text style={ui.text}>{moon.set ? `Sets ${clockTime(moon.set)}` : 'Does not set today'}</Text>
        </View>
        {source !== 'live' && <Text style={[ui.detail, styles.inside]}>{source === 'saved' ? `Last seen at ${clockTime(moon.at)}.` : 'Calculated on this phone.'}</Text>}
        {failed && (
          <View style={styles.inside}>
            <TextLink label={loading ? 'Trying…' : 'Try the live data again'} onPress={refresh} />
          </View>
        )}
        <Text style={[ui.detail, styles.inside, styles.lore]}>{folkloreFor(moon.phaseName)}</Text>
      </Slip>

      <Slip>
        <Eyebrow>Coming phases</Eyebrow>
        {moon.next.map((p) => (
          <Pressable
            key={p.at}
            style={({ pressed }) => [styles.phase, pressed && styles.pressed]}
            onPress={() => router.navigate({ pathname: '/', params: { at: p.at } })}
            accessibilityRole="button"
            accessibilityLabel={`${p.name}, ${dayTime(p.at)}`}
            accessibilityHint="Shows that night on the Moon page"
          >
            {KIND[p.name] && <Glyph kind={KIND[p.name]} size={16} />}
            <Text style={[ui.text, styles.grow]}>{p.name}</Text>
            <Text style={ui.detail}>{dayTime(p.at)}</Text>
          </Pressable>
        ))}
      </Slip>

      <Slip>
        <Eyebrow>Eclipses somewhere on Earth</Eyebrow>
        <View style={[styles.inside, styles.gap]}>
          {noEclipses ? (
            <>
              <Text style={ui.text}>The eclipses could not be loaded.</Text>
              <TextLink label="Try again" onPress={loadEclipses} />
            </>
          ) : eclipses === null ? (
            <Text style={ui.detail}>Looking ahead…</Text>
          ) : eclipses.length === 0 ? (
            <Text style={ui.text}>None known soon.</Text>
          ) : (
            eclipses.slice(0, 2).map((e) => (
              <View key={e.at}>
                <Text style={ui.text}>{e.label}</Text>
                <Text style={ui.detail}>{dayTime(e.at)}</Text>
              </View>
            ))
          )}
          <Text style={ui.detail}>Not every eclipse can be seen from {place.name}.</Text>
        </View>
      </Slip>

      <LineSheet visible={planting} prompt={INTENTION} initial={intention} intention={null} night={month.nights.indexOf(tonight) + 1} onClose={() => setPlanting(false)} onKeep={plant} />
    </ScrollView>
  );
}

type CardProps = {
  night: string;
  tonight: string;
  kept?: Night;
  look?: Look;
  quarter?: 'new' | 'first' | 'full' | 'last';
  rare?: string[];
  said?: string;
  first: boolean;
  last: boolean;
  onStep: (by: number) => void;
  removing: boolean;
  busy: boolean;
  onRemove: () => void;
  onKeep: () => void;
};

// The chosen night of the ring.
function NightCard({ night, tonight, kept, look, quarter, rare, said, first, last, onStep, removing, busy, onRemove, onKeep }: CardProps) {
  const past = night < tonight;
  const isTonight = night === tonight;
  const coming = night > tonight;
  const away = Math.round((eveningOf(night).getTime() - eveningOf(tonight).getTime()) / 86_400_000);
  const facts = [
    isTonight ? 'Tonight' : shortDay(night),
    quarter ? QUARTER_NAME[quarter] : look ? `${Math.round(look.moon.illumination)}% lit` : '',
    kept?.caught_at ? 'caught' : '',
    coming ? `in ${away} ${away === 1 ? 'night' : 'nights'}` : '',
  ].filter(Boolean).join(' · ');

  return (
    <Slip style={styles.card}>
      <View style={styles.cardRow}>
        <Pressable onPress={() => onStep(-1)} disabled={first} style={[styles.arrow, first && styles.faint]} accessibilityRole="button" accessibilityLabel="Night before" hitSlop={4}>
          <Text style={styles.arrowText}>‹</Text>
        </Pressable>
        <View style={styles.cardBody}>
          {look && (kept || coming) ? <MoonStamp sun={look.sun} turn={look.turn} size={64} /> : null}
          <View style={styles.grow}>
            <Text style={styles.eyebrow}>{facts.toUpperCase()}</Text>
            {kept ? (
              <>
                <Text style={styles.line}>{kept.line ? `“${kept.line}”` : isTonight ? 'No line yet tonight.' : 'No line this night.'}</Text>
                {said && <Text style={ui.detail}>{`The Moon: “${said}”`}</Text>}
              </>
            ) : past ? (
              <Text style={styles.line}>You did not come this night.</Text>
            ) : (
              <>
                <Text style={styles.line}>{rare?.length ? rare.map((r) => r[0].toUpperCase() + r.slice(1)).join('. ') + '.' : isTonight ? 'Tonight, not yet kept.' : `${look ? Math.round(look.moon.illumination) : '?'}% lit that night.`}</Text>
                {coming && <TextLink label="See it on the Moon page" onPress={() => router.navigate({ pathname: '/', params: { at: eveningOf(night).toISOString() } })} />}
              </>
            )}
            {kept && !isTonight && (
              removing ? (
                <View style={styles.twinLinks}>
                  <Text style={ui.detail}>Remove this night for good?</Text>
                  <TextLink label="Remove" onPress={onRemove} />
                  <TextLink label="Keep" onPress={onKeep} dim />
                </View>
              ) : (
                <View style={styles.left}>
                  <TextLink label="Remove this night" onPress={onRemove} dim />
                </View>
              )
            )}
            {busy && removing && <ActivityIndicator color={colors.ink} />}
          </View>
        </View>
        <Pressable onPress={() => onStep(1)} disabled={last} style={[styles.arrow, last && styles.faint]} accessibilityRole="button" accessibilityLabel="Night after" hitSlop={4}>
          <Text style={styles.arrowText}>›</Text>
        </Pressable>
      </View>
    </Slip>
  );
}

// The book: every earlier month, newest first; this month on top.
function Book({ month, nights }: { month: LunarMonth; nights: Night[] }) {
  const remeasure = useMoonRemeasure();
  const groups = useMemo(() => {
    const byMonth = new Map<string, Night[]>();
    for (const n of nights) {
      const key = n.month_start ?? monthOfNight(n.local_date).key;
      if (!byMonth.has(key)) byMonth.set(key, []);
      byMonth.get(key)!.push(n);
    }
    if (!byMonth.has(month.key)) byMonth.set(month.key, []);
    return [...byMonth.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([key, list]) => ({ key, list: list.sort((a, b) => (a.local_date < b.local_date ? -1 : 1)) }));
  }, [nights, month.key]);

  return (
    <FlatList
      style={styles.fill}
      contentContainerStyle={styles.content}
      data={groups}
      keyExtractor={(g) => g.key}
      onScrollEndDrag={remeasure}
      onMomentumScrollEnd={remeasure}
      ListHeaderComponent={<MoonSlot fit="eyes" style={styles.eyes} />}
      ItemSeparatorComponent={() => <View style={styles.between} />}
      renderItem={({ item }) => <MonthPage monthKey={item.key} nights={item.list} current={item.key === month.key} />}
      ListFooterComponent={nights.length === 0 ? <Text style={[ui.detail, styles.centreText]}>Each night you open the Moon is printed here, with your line and what it told you.</Text> : undefined}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  fill: { flex: 1 },
  head: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10, gap: 8 },
  eyebrow: { color: colors.dim, fontFamily: fonts.body, fontSize: 16, letterSpacing: 0.6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { color: colors.ink, fontFamily: fonts.title, fontSize: 44, lineHeight: 48, flexShrink: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 120, gap: 14 },
  ringWrap: { alignItems: 'center' },
  card: { paddingVertical: 12 },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  cardBody: { flex: 1, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  arrow: { width: 36, minHeight: 64, alignItems: 'center', justifyContent: 'center' },
  arrowText: { color: colors.ink, fontFamily: fonts.body, fontSize: 34, lineHeight: 38 },
  faint: { opacity: 0.25 },
  grow: { flex: 1, gap: 4 },
  line: { color: colors.ink, fontFamily: fonts.body, fontSize: 21, lineHeight: 25 },
  twinLinks: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 },
  left: { alignItems: 'flex-start' },
  chips: { gap: 8, paddingRight: 20 },
  inside: { paddingHorizontal: 16, paddingBottom: 12 },
  twin: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  lore: { paddingTop: 2 },
  gap: { gap: 6 },
  phase: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderTopWidth: 1.5, borderColor: colors.line },
  pressed: { backgroundColor: colors.band },
  alarm: { color: colors.warning, fontFamily: fonts.body, fontSize: 18 },
  problem: { padding: 20, gap: 8, alignItems: 'flex-start' },
  wait: { padding: 24 },
  eyes: { width: '100%', aspectRatio: 1050 / 294, borderRadius: 18 },
  between: { height: 14 },
  centreText: { textAlign: 'center', paddingTop: 12 },
});

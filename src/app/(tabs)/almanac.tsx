import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedScrollHandler } from 'react-native-reanimated';
import { useSession } from '../../auth/SessionProvider';
import { Button } from '../../components/Button';
import { Glyph } from '../../components/NightDial';
import { Fact, Section, Words } from '../../components/Section';
import { MoonSlot, useScrollOf } from '../../moon/MoonStage';
import { MoonStamp } from '../../moon/MoonStamp';
import { useNights, type Night } from '../../nights/useNights';
import { folkloreFor } from '../../sky/folklore';
import { calculateMoon } from '../../sky/local';
import { sunVector, trueTurn } from '../../sky/pose';
import { useSharedMoon } from '../../sky/MoonProvider';
import { useEclipses } from '../../sky/useEclipses';
import { clockTime, day, dayTime } from '../../sky/when';
import { colors, fonts } from '../../theme';

const KIND: Record<string, 'new' | 'first' | 'full' | 'last'> = { 'New Moon': 'new', 'First Quarter': 'first', 'Full Moon': 'full', 'Last Quarter': 'last' };
const STAMP = 104;

// the Moon as it stood at ten in the evening of that night
function lookOf(localDate: string, place: { name: string; lat: number; lon: number }) {
  const [y, m, d] = localDate.split('-').map(Number);
  const moon = calculateMoon(place, new Date(y, m - 1, d, 22), true);
  return { sun: sunVector(moon), turn: trueTurn(moon) };
}

export default function AlmanacScreen() {
  const { session } = useSession();
  return session ? <Almanac userId={session.user.id} /> : null;
}

function Almanac({ userId }: { userId: string }) {
  const { moon, source, failed, loading, place, refresh } = useSharedMoon();
  const { eclipses, failed: noEclipses, load: loadEclipses } = useEclipses();
  const { nights, words, tonight, failed: noNights, busy, message, load, save, remove } = useNights(userId);
  const scrollY = useScrollOf('almanac');
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const looks = useMemo(() => new Map((nights ?? []).map((n) => [n.id, lookOf(n.local_date, place)])), [nights, place]);

  const head = (
    <View>
      <Section title={`Today, ${place.name}`}>
        <View style={styles.columns}>
          <MoonSlot scroll="almanac" style={styles.moon} />
          <View style={[styles.half, styles.right]}>
            <Text style={styles.phase}>{moon.phaseName}</Text>
            <Fact>{moon.rise ? `Rises ${clockTime(moon.rise)}` : 'Does not rise today'}</Fact>
            <Fact>{moon.set ? `Sets ${clockTime(moon.set)}` : 'Does not set today'}</Fact>
          </View>
        </View>
        {source !== 'live' && (
          <Words dim>{source === 'saved' ? `Last seen at ${clockTime(moon.at)}.` : 'Calculated on this phone.'}</Words>
        )}
        {failed && <Button label="Retry" onPress={refresh} busy={loading} />}
      </Section>

      <Section title="Coming phases: tap to see">
        {moon.next.map((p) => (
          <Pressable
            key={p.at}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            onPress={() => router.navigate({ pathname: '/', params: { at: p.at } })}
            accessibilityRole="button"
            accessibilityLabel={`${p.name}, ${dayTime(p.at)}`}
            accessibilityHint="Shows that night on the Moon page"
          >
            {KIND[p.name] && <Glyph kind={KIND[p.name]} size={16} />}
            <Text style={[styles.text, styles.grow]}>{p.name}</Text>
            <Text style={styles.text}>{dayTime(p.at)}</Text>
          </Pressable>
        ))}
      </Section>

      <Section title={`Told of the ${moon.phaseName}`}>
        <Fact>{folkloreFor(moon.phaseName)}</Fact>
      </Section>

      <Section title="Eclipses somewhere on Earth">
        {noEclipses ? (
          <>
            <Words>The eclipses could not be loaded.</Words>
            <Button label="Try again" onPress={loadEclipses} />
          </>
        ) : eclipses === null ? (
          <Words dim>Looking ahead…</Words>
        ) : eclipses.length === 0 ? (
          <Words>None known soon.</Words>
        ) : (
          eclipses.slice(0, 2).map((e) => (
            <View key={e.at}>
              <Fact>{e.label}</Fact>
              <Words dim>{dayTime(e.at)}</Words>
            </View>
          ))
        )}
        <Words dim>Not every eclipse can be seen from {place.name}.</Words>
      </Section>

      <Section title="Your book of nights">
        {message && <Words alarm>{message}</Words>}
        {nights !== null && !tonight && <Button label="Save this night" onPress={() => save(moon)} busy={busy} mark="+" />}
        {noNights && (
          <>
            <Words>Your saved nights could not be loaded.</Words>
            <Button label="Try again" onPress={load} />
          </>
        )}
        {nights === null && !noNights && <ActivityIndicator style={styles.wait} color={colors.ink} />}
        {nights?.length === 0 && <Words>No saved nights yet. Each night you save is printed here, with what the Moon told you.</Words>}
      </Section>
    </View>
  );

  // a page of the book: the night's own Moon, its date, and the first thing the Moon said
  const print = ({ item, index }: { item: Night; index: number }) => {
    const name = item.id === tonight?.id ? 'Tonight' : day(item.local_date);
    const look = looks.get(item.id);
    const said = words[item.local_date];
    return (
      <View style={[styles.print, index % 2 === 1 && styles.printRight]} accessible accessibilityLabel={`${name}, ${item.phase}, ${Math.round(item.illumination)} percent lit${said ? `. The Moon said: ${said}` : ''}`}>
        {look && <MoonStamp sun={look.sun} turn={look.turn} size={STAMP} />}
        <Text style={styles.printName}>{name}</Text>
        <Text style={styles.detail}>{item.phase}, {Math.round(item.illumination)}%</Text>
        {said && <Text style={styles.said}>“{said}”</Text>}
        <Pressable style={styles.remove} onPress={() => remove(item.id)} disabled={busy} accessibilityRole="button" accessibilityLabel={`Remove ${name}`}>
          <Text style={styles.removeText}>Remove</Text>
        </Pressable>
      </View>
    );
  };

  return <Animated.FlatList style={styles.screen} onScroll={onScroll} scrollEventThrottle={16} data={nights ?? []} keyExtractor={(n) => n.id} renderItem={print} numColumns={2} ListHeaderComponent={head} contentContainerStyle={styles.end} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  end: { paddingBottom: 24 },
  columns: { flexDirection: 'row', alignItems: 'stretch' },
  half: { flex: 1 },
  right: { borderLeftWidth: 2, borderColor: colors.line },
  moon: { width: 132, height: 132, margin: 6 },
  phase: { color: colors.ink, fontFamily: fonts.title, fontSize: 30, lineHeight: 34, paddingHorizontal: 14, paddingTop: 8 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderBottomWidth: 2, borderColor: colors.line },
  pressed: { backgroundColor: colors.band },
  grow: { flex: 1, textDecorationLine: 'underline' },
  text: { color: colors.ink, fontFamily: fonts.body, fontSize: 22, lineHeight: 28 },
  wait: { padding: 16 },
  print: { flex: 1 / 2, alignItems: 'center', paddingTop: 12, paddingHorizontal: 8, borderBottomWidth: 2, borderColor: colors.line },
  printRight: { borderLeftWidth: 2 },
  printName: { color: colors.ink, fontFamily: fonts.title, fontSize: 26, lineHeight: 30, marginTop: 4, textAlign: 'center' },
  detail: { color: colors.dim, fontFamily: fonts.body, fontSize: 18, textAlign: 'center' },
  said: { color: colors.ink, fontFamily: fonts.body, fontSize: 18, lineHeight: 21, textAlign: 'center', marginTop: 4 },
  remove: { minHeight: 48, minWidth: 80, alignItems: 'center', justifyContent: 'center' },
  removeText: { color: colors.ink, fontFamily: fonts.body, fontSize: 20, textDecorationLine: 'underline' },
});

// One page of the book: a lunar month with its intention, its prints, your lines, and what the Moon
// read back at full moon. A finished month can be shared as a picture.
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { readTheMonth } from '../chat/ask';
import { canReadBack, scriptedReadBack } from '../journal/readback';
import { canShare, sharePage } from '../journal/share';
import { MoonStamp } from '../moon/MoonStamp';
import { lookOf } from '../nights/look';
import { useNights, type Night } from '../nights/NightsProvider';
import { monthName, monthOfNight, monthYear } from '../sky/month';
import { useSharedMoon } from '../sky/MoonProvider';
import { day, shortDay } from '../sky/when';
import { colors, fonts } from '../theme';
import { Eyebrow, OutlineButton, Slip, TextLink, ui } from './ui';

const STAMP = 34;

export function MonthPage({ monthKey, nights, current }: { monthKey: string; nights: Night[]; current: boolean }) {
  const { place } = useSharedMoon();
  const { months, load } = useNights();
  const month = useMemo(() => monthOfNight(monthKey), [monthKey]);
  const kept = months[monthKey];
  const intention = kept?.intention ?? null;
  const lines = nights.filter((n) => n.line);
  const caught = nights.filter((n) => n.caught_at).length;
  const looks = useMemo(() => nights.map((n) => ({ night: n.local_date, look: lookOf(n.local_date, place) })), [nights, place]);
  const page = useRef<ComponentRef<typeof View>>(null);
  const [reading, setReading] = useState(false);
  const [fallback, setFallback] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const readable = canReadBack(month, nights, intention);

  const readBack = async () => {
    setReading(true);
    setProblem(null);
    const answer = await readTheMonth(monthKey);
    setReading(false);
    if (answer.ok) {
      await load();
      return;
    }
    setFallback(scriptedReadBack(nights, intention));
    setProblem(answer.message);
  };

  const share = async () => {
    setProblem(null);
    const shared = await sharePage(page, `${monthName(month)} ${monthYear(month)}`).catch(() => false);
    if (!shared) setProblem('This page could not be shared.');
  };

  const said = kept?.readback ?? fallback;
  const facts = [`${nights.length} ${nights.length === 1 ? 'night' : 'nights'}`, `${caught} caught`, `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`].join(' · ');

  return (
    <View>
      <View ref={page} collapsable={false} style={styles.paper}>
        <Slip>
          <Eyebrow right={kept?.printed_at ? <Text style={styles.small}>{`Printed ${shortDay(kept.printed_at.slice(0, 10)).slice(4)}`}</Text> : current ? <Text style={styles.small}>This month</Text> : null}>
            {`From ${day(month.key)}`}
          </Eyebrow>
          <View style={styles.inside}>
            <Text style={styles.title} accessibilityRole="header">{`${monthName(month)} ${monthYear(month)}`}</Text>
            <Text style={ui.detail}>{facts}</Text>
            {intention && <Text style={[ui.text, styles.intention]}>{`Intention: “${intention}”`}</Text>}
            {looks.length > 0 && (
              <View style={styles.stamps} accessible accessibilityLabel={`${nights.length} printed nights`}>
                {looks.map(({ night, look }) => (
                  <View key={night} style={[styles.stamp, nights.find((n) => n.local_date === night)?.caught_at && styles.caught]}>
                    <MoonStamp sun={look.sun} turn={look.turn} size={STAMP} />
                  </View>
                ))}
              </View>
            )}
            {lines.map((n) => (
              <View key={n.id} style={styles.lineRow}>
                <Text style={styles.date}>{shortDay(n.local_date)}</Text>
                <Text style={styles.line}>{`“${n.line}”`}</Text>
              </View>
            ))}
            {nights.length > 0 && lines.length === 0 && <Text style={ui.detail}>No lines this month.</Text>}
            {nights.length === 0 && <Text style={ui.detail}>Nothing kept yet this month.</Text>}
            {said && (
              <View style={styles.readback}>
                <Text style={styles.small}>{kept?.readback ? 'THE MOON READ IT BACK' : 'THE MOON, FROM YOUR OWN WORDS'}</Text>
                <Text style={ui.text}>{said}</Text>
              </View>
            )}
          </View>
        </Slip>
      </View>
      <View style={styles.actions}>
        {readable && !kept?.readback && <OutlineButton label={reading ? 'The Moon reads…' : 'Read my month back'} icon="moon" onPress={readBack} busy={reading} style={styles.grow} />}
        {canShare && nights.length > 0 && <TextLink label="Share this page" onPress={share} />}
      </View>
      {readable && !kept?.readback && <Text style={[ui.detail, styles.note]}>Made by an AI service (Groq) from this month’s intention and lines. It costs one question.</Text>}
      {!readable && current && !kept?.readback && <Text style={[ui.detail, styles.note]}>At full moon the Moon can read this month back to you.</Text>}
      {problem && <Text style={styles.alarm} accessibilityRole="alert">{problem}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { backgroundColor: colors.paper },
  inside: { paddingHorizontal: 16, paddingBottom: 14, gap: 6 },
  title: { color: colors.ink, fontFamily: fonts.title, fontSize: 34, lineHeight: 38 },
  small: { color: colors.dim, fontFamily: fonts.body, fontSize: 16, letterSpacing: 0.4 },
  intention: { marginTop: 2 },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingVertical: 6 },
  stamp: { width: STAMP + 4, height: STAMP + 4, borderRadius: (STAMP + 4) / 2, alignItems: 'center', justifyContent: 'center' },
  caught: { borderWidth: 1.5, borderColor: colors.ink },
  lineRow: { borderTopWidth: 1.5, borderColor: colors.line, paddingTop: 6, gap: 2 },
  date: { color: colors.dim, fontFamily: fonts.body, fontSize: 16 },
  line: { color: colors.ink, fontFamily: fonts.body, fontSize: 20, lineHeight: 24 },
  readback: { borderTopWidth: 1.5, borderColor: colors.line, paddingTop: 8, gap: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 10, justifyContent: 'space-between' },
  grow: { flex: 1 },
  note: { paddingTop: 6 },
  alarm: { color: colors.warning, fontFamily: fonts.body, fontSize: 18, paddingTop: 6 },
});

// Your nights and months, shared by every screen. Each night you open the app is kept by itself;
// the tasks of the night (line, catch, errand) and the month's intention are changed through here.
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../../utils/supabase';
import { useSharedMoon } from '../sky/MoonProvider';
import { monthOfNight, nightOf } from '../sky/month';

export type Night = {
  id: string;
  local_date: string;
  phase: string;
  illumination: number;
  line: string | null;
  caught_at: string | null;
  errand: string | null;
  month_start: string | null;
};
export type Month = { month_start: string; intention: string | null; readback: string | null; printed_at: string | null };
export type NightChange = Partial<Pick<Night, 'line' | 'caught_at' | 'errand'>>;

const COLUMNS = 'id, local_date, phase, illumination, line, caught_at, errand, month_start';
const OLD_COLUMNS = 'id, local_date, phase, illumination'; // before lunar-month.sql has run

function firstSentence(text: string): string {
  const match = text.match(/^.*?[.!?…](?=\s|$)/);
  const line = (match?.[0] ?? text).trim();
  return line.length > 90 ? `${line.slice(0, 88).trimEnd()}…` : line;
}

function useNightStore(userId: string) {
  const { moon } = useSharedMoon();
  const [night, setNight] = useState(nightOf); // which night it is now; moves on when the app comes back
  const [nights, setNights] = useState<Night[] | null>(null);
  const [months, setMonths] = useState<Record<string, Month>>({});
  const [words, setWords] = useState<Record<string, string>>({}); // night -> the first thing the Moon said
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const request = useRef(0);
  const recorded = useRef<string | null>(null);
  const printing = useRef(new Set<string>()); // months asked to be printed in this session

  const load = useCallback(async () => {
    const id = ++request.current;
    let result = await supabase.from('nights').select(COLUMNS).eq('user_id', userId).order('local_date', { ascending: false }).limit(400);
    if (result.error?.code === '42703') {
      const old = await supabase.from('nights').select(OLD_COLUMNS).eq('user_id', userId).order('local_date', { ascending: false }).limit(400);
      result = { ...old, data: old.data?.map((n) => ({ ...n, line: null, caught_at: null, errand: null, month_start: null })) ?? null } as typeof result;
    }
    if (id !== request.current) return;
    if (result.data) setNights(result.data as Night[]);
    setFailed(result.error !== null);

    const kept = await supabase.from('months').select('month_start, intention, readback, printed_at').eq('user_id', userId);
    if (id !== request.current) return;
    if (kept.data) setMonths(Object.fromEntries(kept.data.map((m) => [m.month_start, m as Month])));

    if (!result.data?.length) return;
    // optional: a night still shows without its words
    const oldest = result.data[result.data.length - 1].local_date;
    const said = await supabase.from('messages').select('text, created_at').eq('user_id', userId).eq('role', 'moon').gte('created_at', `${oldest}T00:00:00`).order('created_at', { ascending: true }).limit(500);
    if (id !== request.current || !said.data) return;
    const first: Record<string, string> = {};
    for (const m of said.data) first[nightOf(new Date(m.created_at))] ??= firstSentence(m.text);
    setWords(first);
  }, [userId]);

  useEffect(() => {
    load();
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setNight(nightOf());
      load();
    });
    return () => {
      request.current++;
      sub.remove();
    };
  }, [load]);

  // Opening the app on a night keeps that night. user_id is filled in by the database (auth.uid()).
  const tonight = nights?.find((n) => n.local_date === night) ?? null;
  useEffect(() => {
    if (nights === null || tonight || recorded.current === night) return;
    recorded.current = night;
    const row = { local_date: night, phase: moon.phaseName, illumination: moon.illumination, month_start: monthOfNight(night).key };
    supabase
      .from('nights')
      .upsert(row, { onConflict: 'user_id,local_date', ignoreDuplicates: true })
      .then(async ({ error }) => {
        if (error?.code === 'PGRST204' || error?.code === '42703') {
          // the new columns are not there yet: keep the night the old way
          await supabase.from('nights').upsert({ local_date: night, phase: moon.phaseName, illumination: moon.illumination }, { onConflict: 'user_id,local_date', ignoreDuplicates: true });
        } else if (error) {
          recorded.current = null; // try again on the next load
          return;
        }
        load();
      });
  }, [nights, tonight, night, moon, load]);

  // Nothing looks changed before the database says so.
  const change = useCallback(
    async (problem: string, action: () => PromiseLike<{ error: unknown }>) => {
      setBusy(true);
      setMessage(null);
      const { error } = await action();
      setBusy(false);
      if (error) {
        setMessage(problem);
        return false;
      }
      await load();
      return true;
    },
    [load],
  );

  // Tonight's row is made first if the automatic save has not happened yet; an update that changes no row counts as failed.
  const changeTonight = useCallback(
    (patch: NightChange) =>
      change('Tonight could not be kept. Try again.', async () => {
        const base = { local_date: night, phase: moon.phaseName, illumination: moon.illumination, month_start: monthOfNight(night).key };
        await supabase.from('nights').upsert(base, { onConflict: 'user_id,local_date', ignoreDuplicates: true });
        const { data, error } = await supabase.from('nights').update(patch).eq('user_id', userId).eq('local_date', night).select('id');
        return { error: error ?? (data?.length ? null : new Error('no night')) };
      }),
    [change, userId, night, moon],
  );

  const setIntention = useCallback(
    (monthStart: string, intention: string) =>
      change('Your intention could not be kept. Try again.', () => supabase.from('months').upsert({ month_start: monthStart, intention }, { onConflict: 'user_id,month_start' })),
    [change],
  );

  // A finished month is printed once: its page in the book gets its date.
  useEffect(() => {
    if (!nights) return;
    const current = monthOfNight(night).key;
    // nights kept before months existed have no month_start: their month is found from the date
    const ended = new Set(nights.map((n) => n.month_start ?? monthOfNight(n.local_date).key).filter((k) => k < current));
    const unprinted = [...ended].filter((k) => !months[k]?.printed_at && !printing.current.has(k));
    if (!unprinted.length) return;
    unprinted.forEach((k) => printing.current.add(k));
    const at = new Date().toISOString();
    supabase
      .from('months')
      .upsert(unprinted.map((k) => ({ month_start: k, printed_at: at })), { onConflict: 'user_id,month_start' })
      .then(({ error }) => {
        if (!error) setMonths((all) => ({ ...all, ...Object.fromEntries(unprinted.map((k) => [k, { ...(all[k] ?? { month_start: k, intention: null, readback: null }), printed_at: at }])) }));
      });
  }, [nights, months, night]);

  const remove = useCallback((id: string) => change('This night could not be removed.', () => supabase.from('nights').delete().eq('id', id)), [change]);

  return { night, nights, months, words, tonight, failed, busy, message, load, changeTonight, setIntention, remove };
}

type Store = ReturnType<typeof useNightStore>;
const NightsContext = createContext<Store | null>(null);

export function useNights(): Store {
  const value = use(NightsContext);
  if (!value) throw new Error('useNights needs NightsProvider');
  return value;
}

export function NightsProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const store = useNightStore(userId);
  return <NightsContext value={store}>{children}</NightsContext>;
}

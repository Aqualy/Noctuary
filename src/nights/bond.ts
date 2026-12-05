// How well you and the Moon know each other, counted from the nights you came. Nothing else is stored.
import { DAY, midnightOf } from '../sky/month';

export type Bond = {
  met: number; // nights you came, tonight included
  streak: number; // nights in a row, ending tonight
  away: number | null; // nights missed since the last visit before tonight; null on the first night
  firstNight: string | null;
  nickname: string | null; // given once you keep coming
};

const NICKNAMES = ['Lamplighter', 'Little owl', 'Night walker', 'Star counter', 'Dreamer', 'Moth', 'Lantern', 'Wanderer'];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const between = (a: string, b: string) => Math.round((midnightOf(b).getTime() - midnightOf(a).getTime()) / DAY);

export function bondOf(nights: { local_date: string }[], tonight: string, userId: string): Bond {
  const dates = [...new Set([...nights.map((n) => n.local_date).filter((d) => d <= tonight), tonight])].sort();
  const before = dates.filter((d) => d < tonight);
  const last = before.at(-1) ?? null;
  let streak = 1;
  for (let i = dates.length - 1; i > 0 && between(dates[i - 1], dates[i]) === 1; i--) streak++;
  const met = dates.length;
  const known = streak >= 3 || met >= 10;
  return {
    met,
    streak,
    away: last === null ? null : between(last, tonight) - 1,
    firstNight: dates[0] ?? null,
    nickname: known ? NICKNAMES[hash(userId) % NICKNAMES.length] : null,
  };
}

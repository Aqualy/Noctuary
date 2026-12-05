// Rare nights: computed from the real sky and your own dates, never made up.
import { AngleBetween, Body, GeoVector, Seasons, SearchMoonPhase } from 'astronomy-engine';
import type { Eclipse } from './useEclipses';
import { DAY, midnightOf } from './month';

export type RareKind = 'birthday' | 'met' | 'closeFull' | 'blueMoon' | 'eclipse' | 'planet' | 'longestNight' | 'shortestNight' | 'equinox';
export type Rare = { kind: RareKind; label: string }; // label: short words for the month page

const KM_PER_AU = 149_597_870.7;
const LUNAR_MONTH_DAYS = 29.530589;
const PLANETS: [Body, string][] = [
  [Body.Venus, 'Venus'],
  [Body.Jupiter, 'Jupiter'],
  [Body.Saturn, 'Saturn'],
  [Body.Mars, 'Mars'],
];

export type RareContext = {
  latitude: number; // for which solstice is the longest night
  birthDate?: string | null; // YYYY-MM-DD
  firstNight?: string | null; // the first night you met the Moon
  eclipses?: Eclipse[] | null;
};

// A night runs from noon to noon around its midnight.
const windowOf = (night: string) => {
  const mid = midnightOf(night).getTime();
  return { from: mid - DAY / 2, to: mid + DAY / 2, mid };
};

function fullMoonIn(from: number, to: number): Date | null {
  const found = SearchMoonPhase(180, new Date(from), (to - from) / DAY);
  return found && found.date.getTime() < to ? found.date : null;
}

const moonKm = (at: Date) => GeoVector(Body.Moon, at, true).Length() * KM_PER_AU;

// The closest full moon of its calendar year, and how close.
function closestOfYear(full: Date): boolean {
  const year = full.getFullYear();
  let at = new Date(year, 0, 1);
  let best = Infinity;
  for (let i = 0; i < 14; i++) {
    const f = SearchMoonPhase(180, at, 40);
    if (!f || f.date.getFullYear() !== year) break;
    best = Math.min(best, moonKm(f.date));
    at = new Date(f.date.getTime() + 2 * DAY);
  }
  return moonKm(full) <= best + 1;
}

export function rareNight(night: string, ctx: RareContext): Rare[] {
  const { from, to, mid } = windowOf(night);
  const found: Rare[] = [];
  const [, month, day] = night.split('-').map(Number);

  if (ctx.birthDate) {
    const [, bm, bd] = ctx.birthDate.split('-').map(Number);
    if (bm === month && bd === day) found.push({ kind: 'birthday', label: 'your birthday' });
  }

  if (ctx.firstNight && ctx.firstNight !== night) {
    const days = (mid - midnightOf(ctx.firstNight).getTime()) / DAY;
    const moons = Math.floor(days / LUNAR_MONTH_DAYS);
    // the first night after each whole lunar month since you met
    if (moons >= 1 && days - moons * LUNAR_MONTH_DAYS < 1) found.push({ kind: 'met', label: moons === 1 ? 'one moon since we met' : `${moons} moons since we met` });
  }

  const full = fullMoonIn(from, to);
  if (full) {
    if (closestOfYear(full)) found.push({ kind: 'closeFull', label: 'the closest full moon of the year' });
    // a second full moon in one calendar month
    const monthStart = new Date(full.getFullYear(), full.getMonth(), 1);
    const span = (full.getTime() - monthStart.getTime()) / DAY - 1;
    const earlier = span > 0 ? SearchMoonPhase(180, monthStart, span) : null;
    if (earlier && earlier.date.getMonth() === full.getMonth()) found.push({ kind: 'blueMoon', label: 'a blue moon' });
  }

  for (const e of ctx.eclipses ?? []) {
    const at = Date.parse(e.at);
    if (at >= from && at < to) found.push({ kind: 'eclipse', label: e.label.toLowerCase() });
  }

  const evening = new Date(mid - 2 * 3_600_000); // 22:00
  const moon = GeoVector(Body.Moon, evening, true);
  for (const [body, name] of PLANETS) {
    if (AngleBetween(moon, GeoVector(body, evening, true)) < 5) found.push({ kind: 'planet', label: `${name} beside the Moon` });
  }

  const seasons = Seasons(new Date(mid).getFullYear());
  const north = ctx.latitude >= 0;
  const inNight = (t: Date) => t.getTime() >= from && t.getTime() < to;
  if (inNight(seasons.dec_solstice.date)) found.push(north ? { kind: 'longestNight', label: 'the longest night' } : { kind: 'shortestNight', label: 'the shortest night' });
  if (inNight(seasons.jun_solstice.date)) found.push(north ? { kind: 'shortestNight', label: 'the shortest night' } : { kind: 'longestNight', label: 'the longest night' });
  if (inNight(seasons.mar_equinox.date) || inNight(seasons.sep_equinox.date)) found.push({ kind: 'equinox', label: 'night and day of equal length' });

  return found;
}

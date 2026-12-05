// When the Moon may call you: at most once a night, only when it is dark, for something real in the sky.
// Pure, so it can be tested; notify/useCalls.ts schedules what this plans.
import { Body, Equator, Horizon, Observer, SearchMoonPhase, SearchRiseSet } from 'astronomy-engine';
import { compassOf, sunAltitude } from './errands';
import type { Place } from './types';
import { clockTime } from './when';

export type Call = { at: Date; title: string; body: string };

const HOUR = 3_600_000;
const EVENING = { from: 19, to: 23.5 }; // calls only in these hours (local)

function moonAt(place: Place, at: Date) {
  const observer = new Observer(place.lat, place.lon, 0);
  const eq = Equator(Body.Moon, at, observer, true, true);
  return Horizon(at, observer, eq.ra, eq.dec, 'normal');
}

// One call for the evening of `day` (local date), or none.
export function callFor(place: Place, day: Date): Call | null {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), EVENING.from);
  const end = new Date(start.getTime() + (EVENING.to - EVENING.from) * HOUR);

  // full moon this night: he wants to read your month back
  const full = SearchMoonPhase(180, new Date(start.getTime() - 12 * HOUR), 1.5);
  if (full && full.date.getTime() >= start.getTime() - 12 * HOUR && full.date.getTime() < start.getTime() + 12 * HOUR) {
    const at = new Date(Math.max(start.getTime(), firstDark(place, start, end)?.getTime() ?? start.getTime()));
    return { at, title: 'Full moon', body: 'I am full tonight. Come, I will read your month back to you.' };
  }

  // he rises after dark this evening
  const observer = new Observer(place.lat, place.lon, 0);
  const rise = SearchRiseSet(Body.Moon, observer, +1, start, (end.getTime() - start.getTime()) / (24 * HOUR));
  if (rise && rise.date < end && sunAltitude(place, rise.date) < -6) {
    const where = compassOf(moonAt(place, rise.date).azimuth);
    return { at: new Date(rise.date.getTime() + 10 * 60_000), title: 'He is rising', body: `In the ${where}, since ${clockTime(rise.date.toISOString())}. Come and find him.` };
  }

  // he is already up when it gets dark
  const dark = firstDark(place, start, end);
  if (dark) {
    const h = moonAt(place, dark);
    if (h.altitude > 10) return { at: dark, title: 'He is up', body: `In the ${compassOf(h.azimuth)}, ${Math.round(h.altitude)}° up. Tonight's errand is waiting.` };
  }
  return null;
}

// the first quarter hour between start and end when the Sun is 6 degrees under the horizon
function firstDark(place: Place, start: Date, end: Date): Date | null {
  for (let t = start.getTime(); t <= end.getTime(); t += 15 * 60_000) {
    if (sunAltitude(place, new Date(t)) < -6) return new Date(t);
  }
  return null;
}

// The calls of the coming nights, from `now`, only those still ahead.
export function planCalls(place: Place, now = new Date(), nights = 7): Call[] {
  const calls: Call[] = [];
  for (let i = 0; i < nights; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const call = callFor(place, day);
    if (call && call.at.getTime() > now.getTime() + 60_000) calls.push(call);
  }
  return calls;
}

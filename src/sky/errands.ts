// Tonight's errand: one small task under the real sky, chosen from what is really possible now.
// Every number in the words comes from astronomy-engine or MoonState.
import { AngleBetween, Body, Equator, GeoVector, Horizon, Observer, SearchRiseSet } from 'astronomy-engine';
import type { MoonState, Place } from './types';
import { clockTime } from './when';

export type ErrandKind = 'find' | 'rise' | 'companion' | 'ghost' | 'day' | 'under' | 'intention';
export type Errand = {
  kind: ErrandKind;
  title: string;
  detail: string;
  catch: boolean; // done in the Catch screen; otherwise by writing the intention
  planet?: string; // for 'companion': which planet to show beside the Moon
};

const PLANETS: [Body, string][] = [
  [Body.Venus, 'Venus'],
  [Body.Jupiter, 'Jupiter'],
  [Body.Saturn, 'Saturn'],
  [Body.Mars, 'Mars'],
];

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const compassOf = (azimuth: number) => COMPASS[Math.round((((azimuth % 360) + 360) % 360) / 45) % 8];

export function sunAltitude(place: Place, at: Date): number {
  const observer = new Observer(place.lat, place.lon, 0);
  const eq = Equator(Body.Sun, at, observer, true, true);
  return Horizon(at, observer, eq.ra, eq.dec, 'normal').altitude;
}

// A planet within 5 degrees of the Moon now, if any.
export function companionOf(at: Date): { name: string; degrees: number } | null {
  const moon = GeoVector(Body.Moon, at, true);
  let best: { name: string; degrees: number } | null = null;
  for (const [body, name] of PLANETS) {
    const degrees = AngleBetween(moon, GeoVector(body, at, true));
    if (degrees < 5 && (!best || degrees < best.degrees)) best = { name, degrees };
  }
  return best;
}

type Context = { moon: MoonState; place: Place; now?: Date; hasIntention: boolean; newMoonDays: number };

export function errandFor({ moon, place, now = new Date(), hasIntention, newMoonDays }: Context): Errand {
  const up = moon.altitude >= 0;
  const direction = compassOf(moon.azimuth);
  const where = `${direction}, ${Math.round(moon.altitude)}° up`;
  const sun = sunAltitude(place, now);
  const dark = sun < -6;

  // within a day of new moon he is lost in the Sun's glare: the month begins with an intention
  if (newMoonDays < 1 && !hasIntention) {
    return { kind: 'intention', title: 'Plant an intention', detail: 'New moon: what is this month for?', catch: false };
  }

  if (up) {
    const companion = companionOf(now);
    if (companion) return { kind: 'companion', title: `Find me and ${companion.name}`, detail: `${companion.name} is ${companion.degrees.toFixed(1)}° from me · ${where}`, catch: true, planet: companion.name };
    if (moon.illumination < 15 && dark) return { kind: 'ghost', title: 'See my ghost', detail: `A thin crescent: look for the glow of my dark part · ${where}`, catch: true };
    if (!dark && sun > 0) return { kind: 'day', title: 'Find me by day', detail: `Yes, in daylight · ${where}`, catch: true };
    const set = moon.set && Date.parse(moon.set) > now.getTime() ? ` · until ${clockTime(moon.set)}` : '';
    return { kind: 'find', title: `Find me in the ${direction}`, detail: `${Math.round(moon.altitude)}° up${set}`, catch: true };
  }

  // below the horizon: rising soon after dark, or else found under the world
  const observer = new Observer(place.lat, place.lon, 0);
  const rise = SearchRiseSet(Body.Moon, observer, +1, now, 3 / 24);
  if (rise && sunAltitude(place, rise.date) < -6) {
    const eq = Equator(Body.Moon, rise.date, observer, true, true);
    const azimuth = Horizon(rise.date, observer, eq.ra, eq.dec, 'normal').azimuth;
    return { kind: 'rise', title: 'Watch me rise', detail: `In the ${compassOf(azimuth)} at ${clockTime(rise.date.toISOString())}`, catch: true };
  }
  return { kind: 'under', title: 'Find me under the world', detail: `Point the phone down, ${direction}, ${Math.round(-moon.altitude)}° below`, catch: true };
}

// How many days from the nearest new moon (for the intention errand).
export function daysFromNewMoon(moon: MoonState): number {
  const age = moon.ageDays;
  return Math.min(age, 29.53 - age);
}


// Where a companion planet stands now, for the Catch screen.
export function planetAt(name: string, place: Place, at = new Date()): { azimuth: number; altitude: number } | null {
  const body = PLANETS.find(([, n]) => n === name)?.[0];
  if (!body) return null;
  const observer = new Observer(place.lat, place.lon, 0);
  const eq = Equator(body, at, observer, true, true);
  const h = Horizon(at, observer, eq.ra, eq.dec, 'normal');
  return { azimuth: h.azimuth, altitude: h.altitude };
}

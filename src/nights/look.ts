// How the Moon looked on a night (at ten in the evening): for its printed stamp.
import { calculateMoon } from '../sky/local';
import { sunVector, trueTurn } from '../sky/pose';
import type { MoonState, Place } from '../sky/types';

export type Look = { sun: [number, number, number]; turn: [number, number, number]; moon: MoonState };

export function eveningOf(night: string): Date {
  const [y, m, d] = night.split('-').map(Number);
  return new Date(y, m - 1, d, 22);
}

export function lookOf(night: string, place: Place): Look {
  const moon = calculateMoon(place, eveningOf(night), true);
  return { sun: sunVector(moon), turn: trueTurn(moon) as [number, number, number], moon };
}

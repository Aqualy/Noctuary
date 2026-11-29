// What the night dial marks: the four quarters and eclipses, in days from now.
import { NextMoonQuarter, SearchMoonQuarter } from 'astronomy-engine';
import type { Eclipse } from './useEclipses';

export type Mark = { days: number; kind: 'new' | 'first' | 'full' | 'last' | 'eclipse'; label: string };

export const DAY_MS = 24 * 60 * 60 * 1000;
const KINDS = ['new', 'first', 'full', 'last'] as const;
const NAMES = ['New Moon', 'First Quarter', 'Full Moon', 'Last Quarter'];

export function marksBetween(fromDays: number, toDays: number, eclipses: Eclipse[] | null, now = Date.now()): Mark[] {
  const marks: Mark[] = [];
  for (let q = SearchMoonQuarter(new Date(now + fromDays * DAY_MS)); ; q = NextMoonQuarter(q)) {
    const days = (q.time.date.getTime() - now) / DAY_MS;
    if (days > toDays) break;
    marks.push({ days, kind: KINDS[q.quarter], label: NAMES[q.quarter] });
  }
  for (const e of eclipses ?? []) {
    const days = (Date.parse(e.at) - now) / DAY_MS;
    if (days >= fromDays && days <= toDays) marks.push({ days, kind: 'eclipse', label: e.label });
  }
  return marks;
}

// the eclipse within half a day of this moment, if any
export function eclipseNear(marks: Mark[], days: number): string | null {
  return marks.find((m) => m.kind === 'eclipse' && Math.abs(m.days - days) < 0.5)?.label ?? null;
}

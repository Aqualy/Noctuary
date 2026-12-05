// A lunar month: the nights from one new moon to the next. A night runs from noon to noon (local time),
// and belongs to the month in which its midnight falls.
import { SearchMoonPhase } from 'astronomy-engine';

export const DAY = 86_400_000;

export type LunarMonth = {
  start: Date; // the new moon that opens the month
  end: Date; // the next new moon
  key: string; // the first night, YYYY-MM-DD: what nights.month_start and months.month_start hold
  nights: string[]; // every night of the month, in order
};

const pad = (n: number) => String(n).padStart(2, '0');
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// The night a moment belongs to: after midnight it is still the night before.
export function nightOf(now = new Date()): string {
  const d = new Date(now);
  d.setHours(d.getHours() - 12);
  return dateKey(d);
}

// Local midnight in the middle of a night.
export function midnightOf(night: string): Date {
  const [y, m, d] = night.split('-').map(Number);
  return new Date(y, m - 1, d + 1, 0, 0, 0, 0);
}

function nextNewMoon(after: Date): Date {
  const found = SearchMoonPhase(0, after, 40);
  if (!found) throw new Error('No new moon found'); // cannot happen: one comes every 29.5 days
  return found.date;
}

// The month that holds this night.
export function monthOfNight(night: string): LunarMonth {
  const middle = midnightOf(night);
  let start = nextNewMoon(new Date(middle.getTime() - 31 * DAY));
  let end = nextNewMoon(new Date(start.getTime() + DAY));
  while (end <= middle) {
    start = end;
    end = nextNewMoon(new Date(start.getTime() + DAY));
  }
  // first night: the first one whose midnight comes after the new moon
  const first = new Date(start);
  first.setHours(0, 0, 0, 0); // midnight before the new moon
  const nights: string[] = [];
  for (let m = new Date(first.getTime() + DAY); m < end; m = new Date(m.getFullYear(), m.getMonth(), m.getDate() + 1)) {
    nights.push(dateKey(new Date(m.getFullYear(), m.getMonth(), m.getDate() - 1)));
  }
  return { start, end, key: nights[0], nights };
}

export function lunarMonth(now = new Date()): LunarMonth {
  return monthOfNight(nightOf(now));
}

// 0 for the first night of its month.
export function nightNumber(night: string, month: LunarMonth): number {
  return month.nights.indexOf(night);
}

export type Quarter = 'new' | 'first' | 'full' | 'last';
const QUARTERS: Quarter[] = ['new', 'first', 'full', 'last'];

// The quarters that fall in a month, by night (the opening new moon belongs to its first night).
export function quartersOf(month: LunarMonth): Record<string, { kind: Quarter; at: Date }> {
  const found: Record<string, { kind: Quarter; at: Date }> = { [month.key]: { kind: 'new', at: month.start } };
  for (const [i, kind] of QUARTERS.entries()) {
    if (i === 0) continue;
    const q = SearchMoonPhase(i * 90, month.start, 31);
    if (q && q.date < month.end) found[nightOf(q.date)] = { kind, at: q.date };
  }
  return found;
}

// The month's name: the calendar month of its middle, as people would say it ("the December moon").
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function monthName(month: LunarMonth): string {
  const middle = new Date((month.start.getTime() + month.end.getTime()) / 2);
  return NAMES[middle.getMonth()];
}
export function monthYear(month: LunarMonth): number {
  return new Date((month.start.getTime() + month.end.getTime()) / 2).getFullYear();
}

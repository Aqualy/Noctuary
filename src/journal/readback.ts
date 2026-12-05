// The month read back. The Moon (speak, "readback") reads it at or after the month's full moon; if
// it cannot answer, this scripted page says the same kind of thing from facts only: your intention,
// how many nights you came, how many lines you left, and your own last line.
import { SearchMoonPhase } from 'astronomy-engine';
import type { LunarMonth } from '../sky/month';

export type MonthNight = { local_date: string; line: string | null; caught_at: string | null };

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n: number, one: string, many: string) => `${n <= 12 ? COUNT[n] : n} ${n === 1 ? one : many}`;

export function fullMoonOf(month: LunarMonth): Date | null {
  const found = SearchMoonPhase(180, month.start, 31);
  return found && found.date < month.end ? found.date : null;
}

// May the month be read back now? At its full moon or later, when there is something to read.
export function canReadBack(month: LunarMonth, nights: MonthNight[], intention: string | null, now = new Date()): boolean {
  const full = fullMoonOf(month);
  const something = intention !== null || nights.some((n) => n.line);
  return something && full !== null && now.getTime() >= full.getTime() - 12 * 3_600_000;
}

export function scriptedReadBack(nights: MonthNight[], intention: string | null): string {
  const lines = nights.filter((n) => n.line);
  const caught = nights.filter((n) => n.caught_at).length;
  const parts: string[] = [];
  parts.push(intention ? `You planted “${intention}”.` : 'You planted nothing out loud this month, and still you came.');
  parts.push(`You came ${count(nights.length, 'night', 'nights')} and left ${count(lines.length, 'line', 'lines')}.`);
  if (caught) parts.push(`You found me in the sky ${count(caught, 'time', 'times')}.`);
  const last = lines.at(-1)?.line;
  if (last) parts.push(`The last thing you wrote: “${last}”.`);
  parts.push('Keep it until the dark comes. Then we begin again.');
  const text = parts.join(' ');
  return text[0].toUpperCase() + text.slice(1);
}

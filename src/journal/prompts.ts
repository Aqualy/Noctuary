// What the Moon asks you to write tonight, by quarter, and how it answers. Scripted: the answer only
// echoes your own words and never adds facts or predictions.
import type { Mood } from '../moon/moonAnim';
import type { MoonState } from '../sky/types';

export type PromptKind = 'intention' | 'plant' | 'step' | 'light' | 'release';
export type Prompt = { kind: PromptKind; question: string; short: string; eyebrow: string };

export function promptFor(moon: MoonState, hasIntention: boolean): Prompt {
  const age = moon.ageDays;
  // the month begins with an intention; until there is one, that is what the Moon asks for (first week)
  if (!hasIntention && (age < 7 || age > 27.5)) return { kind: 'intention', question: 'New month. What do you plant in it?', short: 'What is this month for?', eyebrow: 'New moon · your intention' };
  if (age < 3.7 || age > 27.5) return { kind: 'plant', question: 'In the dark, something grows. What did you plant today?', short: 'What did you plant?', eyebrow: 'New moon' };
  if (age < 12) return { kind: 'step', question: 'One step you took toward it?', short: 'One step taken?', eyebrow: 'Waxing' };
  if (age < 18) return { kind: 'light', question: 'I am bright now. What came to light?', short: 'What came to light?', eyebrow: 'Full' };
  return { kind: 'release', question: 'I am letting go of light. What can you let go of?', short: 'What can go?', eyebrow: 'Waning' };
}

// the first few words of a line, for the Moon to repeat
export function echo(line: string): string {
  const words = line.trim().replace(/[.!?…]+$/, '').split(/\s+/);
  return words.length <= 6 ? words.join(' ') : `${words.slice(0, 5).join(' ')}…`;
}

const REPLIES: Record<PromptKind, ((e: string) => string)[]> = {
  intention: [(e) => `“${e}.” Planted. I will watch it grow all month.`, () => 'Planted. At full moon I will ask how it grows.'],
  plant: [(e) => `“${e}.” Small seeds are the right size.`, () => 'Planted in the dark. That is where everything starts.'],
  step: [(e) => `“${e}.” One step. I grew a little tonight too.`, () => 'A step is a step. I count them.'],
  light: [(e) => `“${e}.” I see it too. I see everything tonight.`, () => 'Lit up. Now you cannot unsee it.'],
  release: [(e) => `“${e}.” Let it go with me. I am letting go of light.`, () => 'Put it down. I will carry it off with the tide.'],
};

export function replyTo(kind: PromptKind, line: string, night: number): { text: string; mood: Mood } {
  const options = REPLIES[kind];
  const text = options[night % options.length](echo(line));
  return { text, mood: kind === 'release' ? 'calm' : kind === 'light' ? 'joy' : 'wonder' };
}

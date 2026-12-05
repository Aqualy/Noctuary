// At a quarter moon the Moon may ask a riddle (old folk riddles). The answer is matched loosely; the
// gift for solving it holds only real numbers from MoonState.
import type { MoonState } from '../sky/types';
import type { Line } from './lines';

export type Riddle = { question: string; answers: string[]; hint: string; answer: string };

export const RIDDLES: Riddle[] = [
  { question: 'What travels around the world while staying in one corner?', answers: ['stamp'], hint: 'Look at a letter.', answer: 'A stamp.' },
  { question: 'The more of me there is, the less you see. What am I?', answers: ['dark', 'darkness', 'night'], hint: 'I live in it.', answer: 'Darkness.' },
  { question: 'I follow you all day and leave you at night. What am I?', answers: ['shadow'], hint: 'The Sun makes me.', answer: 'Your shadow.' },
  { question: 'What gets wetter the more it dries?', answers: ['towel', 'cloth'], hint: 'After a bath.', answer: 'A towel.' },
  { question: 'I am always coming, but I never arrive. What am I?', answers: ['tomorrow'], hint: 'Ask me again tomorrow.', answer: 'Tomorrow.' },
  { question: 'What must be broken before you can use it?', answers: ['egg'], hint: 'A hen knows.', answer: 'An egg.' },
  { question: 'I have cities but no houses, forests but no trees, water but no fish. What am I?', answers: ['map', 'atlas'], hint: 'You fold me.', answer: 'A map.' },
  { question: 'What has a face and two hands, but no arms or legs?', answers: ['clock', 'watch'], hint: 'It ticks.', answer: 'A clock.' },
];

const hash = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Math.abs(h);
};

// Near the first or last quarter (within about a day): a riddle night.
export function riddleTonight(moon: MoonState, userId: string, night: string): Riddle | null {
  const age = moon.ageDays;
  const quarter = Math.abs(age - 7.38) < 1.2 || Math.abs(age - 22.15) < 1.2;
  return quarter ? RIDDLES[hash(`${userId}:${night}`) % RIDDLES.length] : null;
}

export function solves(riddle: Riddle, guess: string): boolean {
  const words = guess.toLowerCase().normalize('NFKD').replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  return riddle.answers.some((a) => words.includes(a) || words.includes(`${a}s`));
}

// The gift for a solved riddle: something true about tonight.
export function gift(moon: MoonState): Line {
  const seconds = (moon.distanceKm / 299_792).toFixed(2);
  return { text: `Clever. Here is a gift: my light left me ${seconds} seconds before it reached your eyes tonight.`, mood: 'joy' };
}

export function wrong(riddle: Riddle, tries: number): Line {
  return tries >= 3 ? { text: `No. It was this: ${riddle.answer} Ask me again at the next quarter.`, mood: 'calm' } : { text: `No. ${riddle.hint}`, mood: 'stern' };
}

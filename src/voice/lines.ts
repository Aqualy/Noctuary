// What the Moon says without the AI: greetings, remarks when touched, omens, other nights.
// Scripted, so it costs no questions and never invents facts; every number comes from MoonState.
import type { Mood } from '../moon/moonAnim';
import { folkloreFor } from '../sky/folklore';
import type { MoonState } from '../sky/types';
import { clockTime } from '../sky/when';

export type Line = { text: string; mood: Mood };

type Temper = 'secretive' | 'curious' | 'grand' | 'nostalgic';

export function temperOf(m: MoonState): Temper {
  if (m.illumination < 6) return 'secretive';
  if (m.illumination > 94) return 'grand';
  return m.waxing ? 'curious' : 'nostalgic';
}

const MOOD: Record<Temper, Mood> = { secretive: 'calm', curious: 'wonder', grand: 'joy', nostalgic: 'sorrow' };

const TEMPER_LINES: Record<Temper, string[]> = {
  secretive: ['I keep my face in the dark tonight. Some things are better not shown.', 'Hush. I am mostly shadow now, and shadows keep secrets.'],
  curious: ['I am growing. Every night I see a little more of you.', 'More of me is lit each night. Tell me what is new down there.'],
  grand: ['Look at me. All of me, lit at once. I do not do this often.', 'Tonight I am round and bright. The tides bow to me.'],
  nostalgic: ['I am thinning. I remember every night I was full.', 'Less of me each night. I think of old nights, and old faces.'],
};

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const count = (n: number) => COUNT[n] ?? String(n); // digits above twelve read better in subtitles

function horizonLine(m: MoonState): string {
  if (m.altitude < 0) return 'I speak from under the world tonight.';
  return `Look ${m.compass}, ${Math.round(m.altitude)} degrees up. That is where I am.`;
}

function hourLine(hour: number): string {
  if (hour < 5) return 'The deep of the night. The world sleeps, and we do not.';
  if (hour < 12) return 'It is day. You cannot see me well, but I see you.';
  if (hour < 18) return 'The afternoon. I am waiting for the dark.';
  if (hour < 22) return 'Evening. The good hours begin.';
  return 'Night has come.';
}

type Greeting = { moon: MoonState; name: string | null; lastVisit: number | null; now?: Date };

export function greeting({ moon, name, lastVisit, now = new Date() }: Greeting): Line {
  const temper = temperOf(moon);
  const parts: string[] = [];
  if (lastVisit === null) parts.push(name ? `${name}. So you have come to look at me.` : 'So you have come to look at me.');
  else {
    const nights = Math.floor((now.getTime() - lastVisit) / 86400000);
    if (nights > 12) parts.push(`${name ? `${name}. ` : ''}Many nights you kept from me.`);
    else if (nights >= 2) parts.push(`${name ? `${name}. ` : ''}${count(nights)} nights you kept from me.`);
    else parts.push(name ? `${name}, you return.` : 'You return.');
  }
  parts.push(hourLine(now.getHours()));
  parts.push(moon.altitude < 0 ? horizonLine(moon) : TEMPER_LINES[temper][now.getDate() % 2]);
  return { text: parts.join(' '), mood: lastVisit !== null && moon.altitude >= 0 ? MOOD[temper] : 'wonder' };
}

// A tap on the Moon: it tells one thing, the next tap the next thing.
export function remark(moon: MoonState, n: number): Line {
  const temper = temperOf(moon);
  const list: Line[] = [
    { text: TEMPER_LINES[temper][0], mood: MOOD[temper] },
    { text: folkloreFor(moon.phaseName), mood: 'calm' },
    { text: horizonLine(moon), mood: 'wonder' },
    { text: `${Math.round(moon.distanceKm / 1000)} thousand kilometres between us tonight. ${moon.distanceKm < 370000 ? 'I am near.' : moon.distanceKm > 395000 ? 'I am far.' : 'Neither near nor far.'}`, mood: 'calm' },
  ];
  return list[n % list.length];
}

// After turning the dial: the Moon describes that other night.
export function otherNight(m: MoonState, days: number, eclipse: string | null, placeName: string): Line {
  const n = Math.round(Math.abs(days));
  const when = n === 0 ? (days < 0 ? 'Earlier tonight' : 'Later tonight') : n === 1 ? (days < 0 ? 'Last night' : 'Tomorrow night') : days < 0 ? `${count(n)} nights ago` : `In ${count(n).toLowerCase()} nights`;
  const temper = temperOf(m);
  const verb = days < 0 ? 'I was' : 'I will be';
  const state: Record<Temper, string> = { secretive: 'nearly dark, keeping my secrets', curious: 'growing, and curious', grand: 'full, and grand', nostalgic: 'waning, and remembering' };
  const text = `${when} ${verb} ${state[temper]}. ${Math.round(m.illumination)} percent lit.`;
  if (eclipse) return { text: `${text} And there is an eclipse: ${eclipse}. Not every eclipse can be seen from ${placeName}.`, mood: 'wonder' };
  return { text, mood: MOOD[temper] };
}

// The compass found the Moon.
export function found(m: MoonState): Line {
  if (m.altitude >= 0) return { text: `There you are. Now raise your eyes, ${Math.round(m.altitude)} degrees. I am waiting.`, mood: 'joy' };
  const rise = m.rise && Date.parse(m.rise) > Date.now() ? ` I rise at ${clockTime(m.rise)}.` : '';
  return { text: `You face me, but I am under the world.${rise} Come back then.`, mood: 'wonder' };
}

// One omen a night per person. Images to think about, never predictions.
const OMENS = [
  'A door you closed is not locked.',
  'Something small you did today was seen.',
  'The answer is in a word you nearly said.',
  'Water finds the low places. Let it.',
  'A name will come back to you. Say it kindly.',
  'What you carry is lighter than you think. Put it down and see.',
  'The quiet one beside you is thinking of you.',
  'Begin badly. Beginning is the hard part.',
  'Someone remembers a kindness you have forgotten.',
  'Look twice at what you are sure of.',
  'A long road is made of short nights.',
  'You are allowed to change your mind.',
  'Rest is not the opposite of work. It is half of it.',
  'The thing you avoid is smaller up close.',
  'Leave one thing unfinished tonight, on purpose.',
  'An old song knows something about you.',
  'Even I am never fully dark. Neither are you.',
  'Ask the question you are afraid of. Ask it gently.',
  'What grows in you grows slowly. I know about slow.',
  'The tide goes out so it can come back.',
  'Somewhere a window is lit for you.',
  'Tonight, listen more than you speak.',
  'A promise to yourself counts as a promise.',
  'Your shadow follows you because it likes you.',
  'Not every silence is empty.',
  'Write it down before the morning takes it.',
  'Something lost is waiting where you last were happy.',
  'Be the one who calls first.',
  'The stone does not hurry, and still it changes.',
  'You have been brave in ways nobody saw.',
];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function omen(userId: string, night: string, again: boolean): Line {
  const text = OMENS[hash(`${userId}:${night}`) % OMENS.length];
  return again ? { text: `One omen a night, and you have had it. Again, then: ${text}`, mood: 'stern' } : { text: `Hear tonight's omen. ${text}`, mood: 'wonder' };
}

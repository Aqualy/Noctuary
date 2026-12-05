// What the Moon says without the AI: greetings, remarks when touched, omens, other nights.
// Scripted, so it costs no questions and never invents facts; every number comes from MoonState.
import type { Mood } from '../moon/moonAnim';
import type { Bond } from '../nights/bond';
import { folkloreFor } from '../sky/folklore';
import type { Rare } from '../sky/rare';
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
  secretive: [
    'I keep my face in the dark tonight. Some things are better not shown.',
    'Hush. I am mostly shadow now, and shadows keep secrets.',
    'Do not look for me too hard tonight. I am busy beginning.',
    'A new month starts in the dark. Everything does.',
    'I am close to the Sun now. It blinds everyone to me.',
    'Plant something tonight. I will see it grow.',
  ],
  curious: [
    'I am growing. Every night I see a little more of you.',
    'More of me is lit each night. Tell me what is new down there.',
    'What are you making? I am making myself, one night at a time.',
    'I like the evenings now. I am up when you are.',
    'Every night a little brighter. You could try it too.',
    'I have questions about you. Many. Ask me one first.',
  ],
  grand: [
    'Look at me. All of me, lit at once. I do not do this often.',
    'Tonight I am round and bright. The tides bow to me.',
    'The whole of my face, for you. Do not waste it indoors.',
    'Dogs howl, tides rise, poets sigh. I enjoy all of it.',
    'I rise as the Sun sets tonight. We pass like old rivals.',
    'Bright enough to read by. Bright enough to see what you hid.',
  ],
  nostalgic: [
    'I am thinning. I remember every night I was full.',
    'Less of me each night. I think of old nights, and old faces.',
    'I rise later now. Those who see me are the night owls.',
    'Let things go a little, as I do. It is not losing.',
    'I am quieter in the morning sky. Look for me at breakfast.',
    'Half of what I was, and still here. Remember that.',
  ],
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

// What the Moon says about a rare night. Every fact in it was computed (sky/rare.ts).
export function rareLine(r: Rare): string {
  switch (r.kind) {
    case 'birthday': return 'It is your birthday. I was there the night you were born, you know. I am always there.';
    case 'met': return `${r.label[0].toUpperCase()}${r.label.slice(1)}. I count in moons, and so now do you.`;
    case 'closeFull': return 'Tonight I am the closest full moon of the whole year. Come and look.';
    case 'blueMoon': return 'A second full moon in one month. They call it a blue moon. I am not blue.';
    case 'eclipse': return `There is an eclipse tonight: ${r.label}. Not every eclipse can be seen from where you are.`;
    case 'planet': return `${r.label.replace(' beside the Moon', '')} stands beside me tonight. A wandering star, visiting.`;
    case 'longestNight': return 'The longest night of the year. My night. Stay up with me a while.';
    case 'shortestNight': return 'The shortest night of the year. I will be quick.';
    case 'equinox': return 'Tonight night and day are equal. A fair night.';
  }
}

type Greeting = { moon: MoonState; name: string | null; bond: Bond; rare?: Rare[]; now?: Date };

// The Moon speaks first. Missed nights make it sulk; nights in a row make it warm.
export function greeting({ moon, name, bond, rare = [], now = new Date() }: Greeting): Line & { sulky: boolean } {
  const temper = temperOf(moon);
  const call = name ? `${name}. ` : '';
  const parts: string[] = [];
  let sulky = false;
  if (bond.away === null) parts.push(name ? `${name}. So you have come to look at me.` : 'So you have come to look at me.');
  else if (bond.away > 12) parts.push(`${call}Many nights you kept from me. I counted every one. But you came back.`);
  else if (bond.away >= 2) {
    sulky = true;
    parts.push(`${call}${count(bond.away)} nights you kept from me. I am not speaking to you.`);
  } else if (bond.streak >= 3) parts.push(`${count(bond.streak)} nights in a row, ${bond.nickname ?? name ?? 'friend'}.`);
  else parts.push(name ? `${name}, you return.` : 'You return.');
  if (sulky) return { text: parts.join(' '), mood: 'stern', sulky };
  parts.push(hourLine(now.getHours()));
  if (rare.length > 0) parts.push(rareLine(rare[0]));
  else parts.push(moon.altitude < 0 ? horizonLine(moon) : TEMPER_LINES[temper][now.getDate() % TEMPER_LINES[temper].length]);
  const mood: Mood = rare.length > 0 ? 'wonder' : bond.away !== null && moon.altitude >= 0 ? MOOD[temper] : 'wonder';
  return { text: parts.join(' '), mood, sulky };
}

type Extras = { bond?: Bond; rare?: Rare[] };

// A tap on the Moon: it tells one thing, the next tap the next thing. The temper lines rotate, so it repeats less.
export function remark(moon: MoonState, n: number, { bond, rare = [] }: Extras = {}): Line {
  const temper = temperOf(moon);
  const pool = TEMPER_LINES[temper];
  const round = Math.floor(n / 5);
  const list: Line[] = [
    { text: pool[round % pool.length], mood: MOOD[temper] },
    { text: folkloreFor(moon.phaseName), mood: 'calm' },
    { text: horizonLine(moon), mood: 'wonder' },
    { text: `${Math.round(moon.distanceKm / 1000)} thousand kilometres between us tonight. ${moon.distanceKm < 370000 ? 'I am near.' : moon.distanceKm > 395000 ? 'I am far.' : 'Neither near nor far.'}`, mood: 'calm' },
    rare.length > 0
      ? { text: rareLine(rare[round % rare.length]), mood: 'wonder' }
      : bond && bond.met > 1
        ? { text: bond.met > 12 ? `We have met on ${bond.met} nights. I remember them all.` : `${count(bond.met)} nights we have met now.`, mood: 'joy' }
        : { text: pool[(round + 3) % pool.length], mood: MOOD[temper] },
  ];
  return list[n % list.length];
}

// Sulking after missed nights: a few taps, then it gives in.
const SULK = ['Hmph.', 'I said I am not speaking to you.', 'Fine. I missed you. There, I said it.'];
export function sulk(n: number): Line & { over: boolean } {
  const last = n >= SULK.length - 1;
  return { text: SULK[Math.min(n, SULK.length - 1)], mood: last ? 'joy' : 'stern', over: last };
}

// Below your horizon the Moon dozes. It talks in its sleep, and rubbing wakes it.
const SLEEP_TALK = ['Mm. Under the world. Let me sleep.', 'Five more minutes.', 'Zz. The tides can wait.', 'Mm. Rub my cheek if you must wake me.'];
export function sleepTalk(n: number): Line {
  return { text: SLEEP_TALK[n % SLEEP_TALK.length], mood: 'calm' };
}

export function sleepyGreeting(name: string | null): Line {
  return { text: `${name ? `Mm. ${name}.` : 'Mm.'} I am under the world. Rub my cheek if you must wake me.`, mood: 'calm' };
}

export function woken(moon: MoonState): Line {
  const rise = moon.rise && Date.parse(moon.rise) > Date.now() ? ` I rise at ${clockTime(moon.rise)}.` : '';
  return { text: `What? Who rubs the Moon? I was sleeping under the world.${rise} Well, I am awake now.`, mood: 'stern' };
}

// Rubbing a Moon that is already awake.
const TICKLED = ['That tickles.', 'I am awake, I am awake.', 'Careful. Stone is old.'];
export function tickled(n: number): Line {
  return { text: TICKLED[n % TICKLED.length], mood: 'joy' };
}

// Shaking the phone.
const DIZZY = ['Stop! The sky is spinning.', 'Are you trying to shake the tides loose?', 'I am a Moon, not a snow globe.', 'Again? I will remember this.'];
export function dizzy(n: number): Line {
  return { text: DIZZY[n % DIZZY.length], mood: n % DIZZY.length === 3 ? 'stern' : 'wonder' };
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

// Makes assets/sounds/page.wav: a short paper rustle, from filtered noise. Run: node scripts/make-page-sound.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const RATE = 22050;
const LENGTH = 0.42; // seconds
const n = Math.round(RATE * LENGTH);
const out = new Float32Array(n);

let seed = 7;
const noise = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x3fffffff - 1;
};

// three crinkles of different loudness, each a burst of crackling noise through a band-pass
const bursts = [
  { at: 0.0, len: 0.16, gain: 0.55 },
  { at: 0.11, len: 0.2, gain: 0.8 },
  { at: 0.27, len: 0.13, gain: 0.35 },
];
let low = 0;
let band = 0;
for (let i = 0; i < n; i++) {
  const t = i / RATE;
  let env = 0;
  for (const b of bursts) {
    const u = (t - b.at) / b.len;
    if (u > 0 && u < 1) env += b.gain * Math.sin(Math.PI * u) ** 2 * (0.6 + 0.4 * Math.abs(noise())); // crackle
  }
  const x = noise() * env;
  low += 0.45 * (x - low); // remove the hiss above about 3 kHz
  band += 0.08 * (low - band); // and the rumble below about 300 Hz
  out[i] = (low - band) * 0.9;
}

const bytes = Buffer.alloc(44 + n * 2);
bytes.write('RIFF', 0);
bytes.writeUInt32LE(36 + n * 2, 4);
bytes.write('WAVEfmt ', 8);
bytes.writeUInt32LE(16, 16);
bytes.writeUInt16LE(1, 20);
bytes.writeUInt16LE(1, 22);
bytes.writeUInt32LE(RATE, 24);
bytes.writeUInt32LE(RATE * 2, 28);
bytes.writeUInt16LE(2, 32);
bytes.writeUInt16LE(16, 34);
bytes.write('data', 36);
bytes.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) bytes.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(out[i] * 32767))), 44 + i * 2);

mkdirSync('assets/sounds', { recursive: true });
writeFileSync('assets/sounds/page.wav', bytes);
console.log('assets/sounds/page.wav', n, 'samples');

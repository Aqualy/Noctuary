// Where the sky is, seen through the back camera: built from the phone's own gravity and magnetic
// field, both in device coordinates (x right, y up the screen, z out of the screen; the same on
// iOS and Android). No angles until the end, so it works at any tilt and roll, also pointing down.
export type Vec = [number, number, number];
export type SkyFrame = { east: Vec; north: Vec; up: Vec }; // in device coordinates

const RAD = Math.PI / 180;
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const normalize = (a: Vec): Vec => scale(a, 1 / (length(a) || 1));

// Smooths a sensor vector: `amount` of the new reading is taken each time.
export const blend = (old: Vec | null, next: Vec, amount: number): Vec => (old ? add(scale(old, 1 - amount), scale(next, amount)) : next);

// down: where gravity pulls (expo-sensors' accelerationIncludingGravity points down on both platforms).
// magnetic: the field, pointing to magnetic north and into the ground. declination: true minus magnetic, degrees.
export function skyFrame(down: Vec, magnetic: Vec, declination = 0): SkyFrame | null {
  const up = normalize(scale(down, -1));
  const eastRaw = cross(magnetic, up);
  if (length(eastRaw) < 1e-6 || length(down) < 1e-6) return null;
  const east = normalize(eastRaw);
  const north = cross(up, east);
  const c = Math.cos(declination * RAD);
  const s = Math.sin(declination * RAD);
  // true north lies `declination` degrees west of magnetic north
  return { east: add(scale(east, c), scale(north, s)), north: add(scale(north, c), scale(east, -s)), up };
}

// A direction in the sky (degrees: azimuth from north through east, altitude above the horizon), in device coordinates.
export function towards(frame: SkyFrame, azimuth: number, altitude: number): Vec {
  const ca = Math.cos(altitude * RAD);
  return add(add(scale(frame.east, Math.sin(azimuth * RAD) * ca), scale(frame.north, Math.cos(azimuth * RAD) * ca)), scale(frame.up, Math.sin(altitude * RAD)));
}

// Where the back camera points.
export function pointing(frame: SkyFrame): { azimuth: number; altitude: number } {
  const camera: Vec = [0, 0, -1];
  const azimuth = Math.atan2(dot(camera, frame.east), dot(camera, frame.north)) / RAD;
  return { azimuth: (azimuth + 360) % 360, altitude: Math.asin(Math.max(-1, Math.min(1, dot(camera, frame.up)))) / RAD };
}

export type Seen = {
  x: number; // screen points from the left (only meaningful when ahead)
  y: number;
  ahead: boolean; // in front of the camera
  right: number; // degrees to turn right (negative: left)
  higher: number; // degrees to raise the phone (negative: lower)
  off: number; // degrees from the middle of the picture
};

// Projects a device-coordinate direction onto the screen; focal in points.
export function project(t: Vec, focal: number, width: number, height: number): Seen {
  const depth = -t[2];
  const off = Math.acos(Math.max(-1, Math.min(1, depth / (length(t) || 1)))) / RAD;
  return {
    x: width / 2 + (focal * t[0]) / Math.max(depth, 1e-3),
    y: height / 2 - (focal * t[1]) / Math.max(depth, 1e-3),
    ahead: depth > 0.05,
    right: Math.atan2(t[0], depth) / RAD,
    higher: Math.atan2(t[1], Math.hypot(t[0], depth) * Math.sign(depth || 1)) / RAD,
    off,
  };
}

// Focal length in points of the back camera's preview filling the screen ("cover"). The field of
// view is not reported by Expo; these are typical main cameras (4:3 sensor, about 26 mm equivalent).
const LONG_FOV = 67; // degrees, along the sensor's long side (the screen's height in portrait)
const SHORT_FOV = 52;
export function focalOf(width: number, height: number): number {
  const byHeight = height / 2 / Math.tan((LONG_FOV / 2) * RAD);
  const byWidth = width / 2 / Math.tan((SHORT_FOV / 2) * RAD);
  return Math.max(byHeight, byWidth); // cover: the larger scale wins, the rest is cut off
}

// How to turn, in words.
export function guidance(seen: Seen): string {
  if (seen.off < 5) return 'Hold still…';
  if (!seen.ahead && seen.off > 120) return 'He is behind you. Turn around.';
  const side = Math.abs(seen.right) > 6 ? (seen.right > 0 ? 'to the right' : 'to the left') : '';
  const height = Math.abs(seen.higher) > 6 ? (seen.higher > 0 ? 'Higher' : 'Lower') : '';
  if (height && side) return `${height}, and ${side}.`;
  if (height) return `${height}.`;
  return `A little ${side}.`;
}

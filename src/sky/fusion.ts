// Sensor fusion for the Catch: the gyroscope carries the sky smoothly from moment to moment, while
// gravity and the magnetic field slowly pull it back to the truth (a complementary filter). Without
// the gyroscope every tremor of the hand and every wobble of the compass moved the Moon.
// All vectors are in device coordinates (x right, y up the screen, z out of the screen).
import { normalize, skyFrame, type SkyFrame, type Vec } from './aim';

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: Vec) => Math.hypot(a[0], a[1], a[2]);

// Rotates v about the unit axis by angle (radians), right-handed.
function rotate(v: Vec, axis: Vec, angle: number): Vec {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = cross(axis, v);
  const d = dot(axis, v) * (1 - c);
  return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d];
}

const UP_GAIN = 2.5; // per second: how fast gravity corrects the tilt
const HEADING_GAIN = 0.9; // per second: how fast the compass corrects the heading
const SNAP_DEG = 25; // further off than this for SNAP_AFTER seconds (a long disturbance gone): jump to the measurement
const SNAP_AFTER = 0.6;
const FIELD_TOLERANCE = 0.22; // the field's strength may differ this much from its usual strength
const DIP_TOLERANCE = 9; // degrees the field's dip may differ from its usual dip

export type Fusion = {
  frame: SkyFrame | null;
  fieldStrength: number | null; // running usual strength of the magnetic field
  fieldDip: number | null; // running usual dip (degrees below the horizon)
  disturbed: boolean; // the last field reading was ignored
  farUp: number; // seconds the tilt has been far off
  farHeading: number;
};

export const startFusion = (): Fusion => ({ frame: null, fieldStrength: null, fieldDip: null, disturbed: false, farUp: 0, farHeading: 0 });

function orthonormal(east: Vec, up: Vec): SkyFrame {
  const u = normalize(up);
  const e = normalize([east[0] - dot(east, u) * u[0], east[1] - dot(east, u) * u[1], east[2] - dot(east, u) * u[2]]);
  return { east: e, north: cross(u, e), up: u };
}

// One step. gyro: rad/s about the device axes (null if none); down: gravity; field: magnetic field (null if none).
export function fuse(state: Fusion, dt: number, gyro: Vec | null, down: Vec | null, field: Vec | null, declination = 0): Fusion {
  let frame = state.frame;
  let { fieldStrength, fieldDip } = state;
  let disturbed = false;
  let { farUp, farHeading } = state;
  const snap = (SNAP_DEG * Math.PI) / 180;

  // 1. carry the sky along with the phone's turning: a fixed direction turns the other way in device coordinates
  if (frame && gyro) {
    const rate = length(gyro);
    if (rate > 1e-9) {
      const axis: Vec = [gyro[0] / rate, gyro[1] / rate, gyro[2] / rate];
      const angle = -rate * dt;
      frame = orthonormal(rotate(frame.east, axis, angle), rotate(frame.up, axis, angle));
    }
  }

  // is this field reading trustworthy? a phone case magnet, a car or a railing changes its strength and dip
  let useField = field !== null && down !== null && length(field) > 1;
  if (useField && field && down) {
    const strength = length(field);
    const dip = (Math.asin(Math.max(-1, Math.min(1, dot(normalize(field), normalize(down))))) * 180) / Math.PI;
    if (fieldStrength !== null && fieldDip !== null && (Math.abs(strength / fieldStrength - 1) > FIELD_TOLERANCE || Math.abs(dip - fieldDip) > DIP_TOLERANCE)) {
      useField = false;
      disturbed = true;
    }
    // the usual values follow slowly, also through a disturbance, so a new place is learned within seconds
    fieldStrength = fieldStrength === null ? strength : fieldStrength + (strength - fieldStrength) * Math.min(1, dt * (disturbed ? 0.15 : 0.6));
    fieldDip = fieldDip === null ? dip : fieldDip + (dip - fieldDip) * Math.min(1, dt * (disturbed ? 0.15 : 0.6));
  }

  const measured = down && field && useField ? skyFrame(down, field, declination) : null;

  if (!frame) {
    // nothing to carry yet: start from the first full measurement
    return { frame: measured, fieldStrength, fieldDip, disturbed, farUp: 0, farHeading: 0 };
  }

  // 2. tilt: turn up towards gravity
  if (down && length(down) > 1e-6) {
    const upMeasured = normalize([-down[0], -down[1], -down[2]]);
    const axis = cross(frame.up, upMeasured);
    const sin = length(axis);
    const angle = Math.atan2(sin, dot(frame.up, upMeasured));
    if (sin > 1e-9) {
      farUp = angle > snap ? farUp + dt : 0;
      const turn = farUp > SNAP_AFTER ? angle : angle * Math.min(1, UP_GAIN * dt);
      const unit: Vec = [axis[0] / sin, axis[1] / sin, axis[2] / sin];
      frame = orthonormal(rotate(frame.east, unit, turn), rotate(frame.up, unit, turn));
    }
  }

  // 3. heading: turn about up towards the compass
  if (measured) {
    const e = measured.east;
    const flat = normalize([e[0] - dot(e, frame.up) * frame.up[0], e[1] - dot(e, frame.up) * frame.up[1], e[2] - dot(e, frame.up) * frame.up[2]]);
    const angle = Math.atan2(dot(cross(frame.east, flat), frame.up), dot(frame.east, flat));
    farHeading = Math.abs(angle) > snap ? farHeading + dt : 0;
    const turn = farHeading > SNAP_AFTER ? angle : angle * Math.min(1, HEADING_GAIN * dt);
    frame = orthonormal(rotate(frame.east, frame.up, turn), frame.up);
  }

  return { frame, fieldStrength, fieldDip, disturbed, farUp, farHeading };
}

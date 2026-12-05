// Follows where the phone points and places sky directions on the screen. DeviceMotion gives the
// turning (gyroscope) and gravity; the Magnetometer gives the field; expo-location's compass heading
// gives true north. sky/fusion.ts combines them, so the Moon holds still in the sky.
import * as Location from 'expo-location';
import { DeviceMotion, Magnetometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { focalOf, pointing, project, towards, type Seen, type Vec } from '../sky/aim';
import { fuse, startFusion } from '../sky/fusion';

export type Target = { azimuth: number; altitude: number };
export type AimState = 'waking' | 'ok' | 'none'; // none: no compass or no motion on this phone

const INTERVAL = 16; // ms
const DEG = Math.PI / 180;
const NO_SENSORS_MS = 3500;

export function useSkyAim(active: boolean, width: number, height: number, moon: Target, planet: Target | null) {
  const [state, setState] = useState<AimState>('waking');
  const [seen, setSeen] = useState<Seen | null>(null); // a few times a second, for words and holding
  const [roughCompass, setRoughCompass] = useState(false);
  const fusion = useRef(startFusion());
  const field = useRef<Vec | null>(null);
  const lastTime = useRef<number | null>(null);
  const declination = useRef(0);
  const lastWords = useRef(0);
  const targets = useRef({ moon, planet, width, height });
  targets.current = { moon, planet, width, height };

  // on the UI thread: where to draw
  const moonX = useSharedValue(width / 2);
  const moonY = useSharedValue(height / 2);
  const moonOn = useSharedValue(0); // 1 when he is in front of the camera
  const arrow = useSharedValue({ x: 0, y: 0, angle: 0, on: 0 });
  const planetAt = useSharedValue({ x: 0, y: 0, on: 0 });
  const horizon = useSharedValue({ x1: 0, y1: 0, x2: 0, y2: 0, on: 0 });

  useEffect(() => {
    if (!active) return;
    let alive = true;
    let heading: Location.LocationSubscription | null = null;

    fusion.current = startFusion();
    field.current = null;
    lastTime.current = null;

    const update = () => {
      const frame = fusion.current.frame;
      if (!frame) return;
      const { moon: m, planet: p, width: w, height: h } = targets.current;
      const focal = focalOf(w, h);
      const s = project(towards(frame, m.azimuth, m.altitude), focal, w, h);
      const inside = s.ahead && s.x > -40 && s.x < w + 40 && s.y > -40 && s.y < h + 40;
      moonX.value = s.x;
      moonY.value = s.y;
      moonOn.value = s.ahead ? 1 : 0;
      // off the screen: an arrow at the edge, pointing the way
      const dx = s.ahead ? s.x - w / 2 : Math.sin((s.right * Math.PI) / 180);
      const dy = s.ahead ? s.y - h / 2 : -Math.sin((s.higher * Math.PI) / 180);
      const k = Math.min((w / 2 - 36) / Math.max(Math.abs(dx), 1e-6), (h / 2 - 120) / Math.max(Math.abs(dy), 1e-6));
      arrow.value = { x: w / 2 + dx * k, y: h / 2 + dy * k, angle: Math.atan2(dy, dx), on: inside ? 0 : 1 };
      if (p) {
        const ps = project(towards(frame, p.azimuth, p.altitude), focal, w, h);
        planetAt.value = { x: ps.x, y: ps.y, on: ps.ahead ? 1 : 0 };
      }
      const look = pointing(frame);
      const a = project(towards(frame, look.azimuth - 40, 0), focal, w, h);
      const b = project(towards(frame, look.azimuth + 40, 0), focal, w, h);
      horizon.value = { x1: a.x, y1: a.y, x2: b.x, y2: b.y, on: a.ahead && b.ahead ? 1 : 0 };
      const now = Date.now();
      if (now - lastWords.current > 100) {
        lastWords.current = now;
        setSeen(s);
        setState('ok');
      }
    };

    // Subscribed only where the sensors exist (some phones lack a magnetometer; a browser has neither).
    let motion: { remove: () => void } | null = null;
    let magnet: { remove: () => void } | null = null;
    Promise.all([DeviceMotion.isAvailableAsync().catch(() => false), Magnetometer.isAvailableAsync().catch(() => false)]).then(([hasMotion, hasField]) => {
      if (!alive) return;
      if (!hasMotion || !hasField) {
        setState('none');
        return;
      }
      try {
        DeviceMotion.setUpdateInterval(INTERVAL);
        Magnetometer.setUpdateInterval(INTERVAL);
        motion = DeviceMotion.addListener((e) => {
          const all = e.accelerationIncludingGravity;
          if (!all) return;
          // gravity alone (both platforms: including-gravity minus the hand's own acceleration), pointing down
          const own = e.acceleration;
          const down: Vec = own ? [all.x - own.x, all.y - own.y, all.z - own.z] : [all.x, all.y, all.z];
          // turning in rad/s about the device axes; expo-sensors names them differently per platform
          const r = e.rotationRate;
          const gyro: Vec | null = !r ? null : Platform.OS === 'ios' ? [r.gamma * DEG, r.beta * DEG, r.alpha * DEG] : [r.alpha * DEG, r.beta * DEG, r.gamma * DEG];
          const time = r?.timestamp ?? e.rotation?.timestamp ?? Date.now() / 1000;
          const dt = lastTime.current === null ? 0 : Math.max(0, Math.min(0.1, time - lastTime.current));
          lastTime.current = time;
          fusion.current = fuse(fusion.current, dt, gyro, down, field.current, declination.current);
          update();
        });
        magnet = Magnetometer.addListener((e) => {
          if (!e.x && !e.y && !e.z) return; // not calibrated yet
          field.current = [e.x, e.y, e.z];
        });
      } catch {
        setState('none');
      }
    });
    // true north, and how much the compass can be trusted
    Location.watchHeadingAsync((hd) => {
      if (hd.trueHeading >= 0 && hd.magHeading >= 0) declination.current = ((hd.trueHeading - hd.magHeading + 540) % 360) - 180;
      setRoughCompass(hd.accuracy <= 1);
    })
      .then((sub) => (alive ? (heading = sub) : sub.remove()))
      .catch(() => {});

    const timer = setTimeout(() => {
      if (alive && !fusion.current.frame) setState('none');
    }, NO_SENSORS_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
      motion?.remove();
      magnet?.remove();
      heading?.remove();
    };
  }, [active, moonX, moonY, moonOn, arrow, planetAt, horizon]);

  return { state, seen, roughCompass, moonX, moonY, moonOn, arrow, planetAt, horizon, focal: focalOf(width, height) };
}

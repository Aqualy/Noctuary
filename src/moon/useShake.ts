// A shaken phone: three hard jolts within a moment. Listens only while `enabled` (the Moon page is open and quiet).
import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef } from 'react';

const JOLT_G = 2.1; // the phone at rest measures 1 g
const JOLTS = 3;
const WITHIN_MS = 900;
const REST_MS = 3500; // one shake, then a pause before the next counts

export function useShake(enabled: boolean, onShake: () => void) {
  const handler = useRef(onShake);
  handler.current = onShake;

  useEffect(() => {
    if (!enabled) return;
    let jolts: number[] = [];
    let quietUntil = 0;
    let alive = true;
    let sub: { remove: () => void } | null = null;
    Accelerometer.isAvailableAsync()
      .then((available) => {
        if (!available || !alive) return;
        Accelerometer.setUpdateInterval(60);
        sub = Accelerometer.addListener(({ x, y, z }) => {
          const now = Date.now();
          if (now < quietUntil || Math.hypot(x, y, z) < JOLT_G) return;
          jolts = [...jolts.filter((t) => now - t < WITHIN_MS), now];
          if (jolts.length >= JOLTS) {
            jolts = [];
            quietUntil = now + REST_MS;
            handler.current();
          }
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
      sub?.remove();
    };
  }, [enabled]);
}

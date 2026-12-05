// Small settings kept on this phone and shared by every screen (one value, many readers).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

type Setting = { get: () => boolean; set: (v: boolean) => void; subscribe: (f: () => void) => () => void };

function setting(key: string, fallback: boolean): Setting {
  let value = fallback;
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((f) => f());
  AsyncStorage.getItem(key)
    .then((v) => {
      if (v === null) return;
      value = v === 'yes';
      tell();
    })
    .catch(() => {});
  return {
    get: () => value,
    set: (v) => {
      value = v;
      tell();
      AsyncStorage.setItem(key, v ? 'yes' : 'no').catch(() => {});
    },
    subscribe: (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
  };
}

export const voiceMuted = setting('voice:muted', false);
export const callsOn = setting('calls:on', false); // "call me when I rise": local notifications
export const callsAsked = setting('calls:asked', false); // offered once, after the first catch

export function useSetting(s: Setting): [boolean, (v: boolean) => void] {
  const value = useSyncExternalStore(s.subscribe, s.get, s.get);
  return [value, s.set];
}

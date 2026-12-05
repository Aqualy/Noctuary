// "Call me when I rise": local notifications only, scheduled on this phone for the next seven nights.
// No server, no push token. Turned on only when you say yes, after your first catch or on the You page.
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { callsOn, useSetting } from '../settings';
import { planCalls } from '../sky/calls';
import type { Place } from '../sky/types';

const CHANNEL = 'moon';
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

// Asks the phone for permission; true when calls may be made.
export async function allowCalls(): Promise<boolean> {
  if (!supported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'The Moon calls', importance: Notifications.AndroidImportance.DEFAULT }).catch(() => {});
  }
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (!now.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function reschedule(place: Place): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const call of planCalls(place)) {
    await Notifications.scheduleNotificationAsync({
      content: { title: call.title, body: call.body, data: { url: '/' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: call.at, channelId: CHANNEL },
    });
  }
}

export async function stopCalls(): Promise<void> {
  if (supported) await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}

// Keeps the next week of calls fresh: when the setting or the place changes, and when the app comes back.
export function useCalls(place: Place) {
  const [on] = useSetting(callsOn);
  useEffect(() => {
    if (!supported) return;
    const plan = () => {
      if (!on) return void stopCalls();
      Notifications.getPermissionsAsync()
        .then((p) => (p.granted ? reschedule(place) : stopCalls()))
        .catch(() => {});
    };
    plan();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && plan());
    return () => sub.remove();
  }, [on, place]);
}

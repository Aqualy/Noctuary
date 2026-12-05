import { Jacquard24_400Regular } from '@expo-google-fonts/jacquard-24/400Regular';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SessionProvider, useSession } from '../auth/SessionProvider';
import { ProfileProvider, useProfile } from '../profile/ProfileProvider';
import { NightsProvider } from '../nights/NightsProvider';
import { MoonProvider } from '../sky/MoonProvider';
import { colors } from '../theme';

SplashScreen.preventAutoHideAsync();

// No session: only the gate exists. A session: the ritual on the first visit, otherwise the app.
function Screens() {
  const { session, loading: sessionLoading } = useSession();
  const { status } = useProfile();
  const [fontsLoaded, fontProblem] = useFonts({ Jacquard24: Jacquard24_400Regular, Jersey15: require('../../assets/fonts/Jersey15.ttf') });
  const loading = (!fontsLoaded && !fontProblem) || sessionLoading || (session !== null && status === 'loading');

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return <View style={styles.screen} />;
  const screens = (
    <Stack screenOptions={{ headerShown: false, contentStyle: styles.screen, animation: 'fade' }}>
      <Stack.Protected guard={session !== null && status === 'new'}>
        <Stack.Screen name="ritual" />
      </Stack.Protected>
      <Stack.Protected guard={session !== null && status !== 'new'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="memory" options={{ animation: 'default' }} />
        <Stack.Screen name="catch" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#14170F' } }} />
      </Stack.Protected>
      <Stack.Protected guard={session === null}>
        <Stack.Screen name="gate" />
      </Stack.Protected>
    </Stack>
  );
  // the nights belong to whoever is signed in
  return session ? <NightsProvider userId={session.user.id}>{screens}</NightsProvider> : screens;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.screen}>
      <StatusBar style="dark" />
      <SessionProvider>
        <ProfileProvider>
          <MoonProvider>
            <Screens />
          </MoonProvider>
        </ProfileProvider>
      </SessionProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.paper } });

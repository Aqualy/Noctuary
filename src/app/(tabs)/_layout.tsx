import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '../../components/ui';
import { Page } from '../../components/Page';
import { MoonStageProvider } from '../../moon/MoonStage';
import { useCalls } from '../../notify/calls';
import { useSharedMoon } from '../../sky/MoonProvider';
import { BAR_HEIGHT, BAR_SPACE, colors, fonts } from '../../theme';


type BarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
const ICONS: Record<string, IconName> = { index: 'moon', month: 'ring', you: 'you' };

// A floating bar of printed icons; the open tab is a paper pill.
function FloatingTabs({ state, descriptors, emitter, navigateToTab }: BarProps) {
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const on = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const off = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      on.remove();
      off.remove();
    };
  }, []);

  if (typing) return null;
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const open = state.index === i;
          const title = descriptors[route.key].options.title ?? route.name;
          return (
            <Pressable
              key={route.key}
              style={[styles.tab, open && styles.open]}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!open && !event.defaultPrevented) navigateToTab(route.key);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: open }}
              accessibilityLabel={title}
            >
              <Icon name={ICONS[route.name] ?? 'moon'} size={22} color={open ? colors.ink : colors.dim} />
              <Text style={[styles.label, open && styles.labelOpen]}>{title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Calls() {
  const { place } = useSharedMoon();
  useCalls(place);
  return null;
}

export default function TabsLayout() {
  return (
    <Page>
      <Calls />
      <MoonStageProvider bottom={BAR_SPACE}>
        <Tabs
          tabBar={(props) => <FloatingTabs {...props} />}
          // all pages are made at once, so a tab opens without waiting; pages cross-fade under the gliding Moon
          screenOptions={{ headerShown: false, lazy: false, animation: 'fade', sceneStyle: { backgroundColor: colors.paper } }}
        >
          <Tabs.Screen name="index" options={{ title: 'Moon' }} />
          <Tabs.Screen name="month" options={{ title: 'Month' }} />
          <Tabs.Screen name="you" options={{ title: 'You' }} />
        </Tabs>
      </MoonStageProvider>
    </Page>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 8, alignItems: 'center' },
  bar: {
    flexDirection: 'row', gap: 4, padding: 5, height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, width: '86%', maxWidth: 380,
    backgroundColor: colors.band, borderWidth: 1.5, borderColor: colors.line,
    shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
  tab: { flex: 1, borderRadius: (BAR_HEIGHT - 10) / 2, alignItems: 'center', justifyContent: 'center', gap: 1 },
  open: { backgroundColor: colors.paper },
  label: { color: colors.dim, fontFamily: fonts.body, fontSize: 16, lineHeight: 18 },
  labelOpen: { color: colors.ink },
});

// The modern printed look (moodboard/v2): slips of paper, pills, one ink button per screen, round ticks, printed icons.
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, fonts } from '../theme';

// Icons drawn like the mock-ups: 24-unit paths, stroked in ink.
const ICONS = {
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
  ring: 'M12 3.5a8.5 8.5 0 1 0 0.01 0M12 8.5a3.5 3.5 0 1 0 0.01 0',
  you: 'M12 4.5a4 4 0 1 0 0.01 0M4.5 20.5c1.2-4 4-6 7.5-6s6.3 2 7.5 6',
  ask: 'M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z',
  pen: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM14 7l3.5 3.5',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M6 6l12 12M18 6L6 18',
  pin: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 7.7a2.3 2.3 0 1 0 0.01 0',
  fire: 'M12 21c-4 0-6.5-2.6-6.5-6 0-4 3.5-5.5 4-10 3 2 4 4 4 6 1-1 1.5-2 1.5-3 2 1.5 3.5 4 3.5 7 0 3.4-2.5 6-6.5 6z',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  sound: 'M4 9.5h4l5-4v13l-5-4H4zM16.5 9a4 4 0 0 1 0 6',
  memory: 'M5 4.5h11l3 3v12H5zM8.5 10.5h7M8.5 14h7',
  out: 'M10 4.5H5v15h5M14 8l4 4-4 4M18 12H9',
  eye: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 9a3 3 0 1 0 0.01 0',
  chevron: 'M9 5.5l6.5 6.5L9 18.5',
} as const;
export type IconName = keyof typeof ICONS;

// Vector icons (react-native-svg): light views, no drawing surface of their own. The stroke stays 2 pt at any size.
export function Icon({ name, size = 22, color = colors.ink }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
      <Path d={ICONS[name]} stroke={color} strokeWidth={(2 * 24) / size} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function Slip({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.slip, style]}>{children}</View>;
}

export function Pill({ children, ink = false, icon, onPress, label }: { children: ReactNode; ink?: boolean; icon?: IconName; onPress?: () => void; label?: string }) {
  const body = (
    <>
      {icon && <Icon name={icon} size={17} color={ink ? colors.paper : colors.ink} />}
      <Text style={[styles.pillText, ink && styles.pillTextInk]} numberOfLines={1}>{children}</Text>
    </>
  );
  if (!onPress) return <View style={[styles.pill, ink && styles.pillInk]} accessible accessibilityLabel={label}>{body}</View>;
  return (
    <Pressable style={({ pressed }) => [styles.pill, ink && styles.pillInk, styles.pillTouch, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      {body}
    </Pressable>
  );
}

type ButtonProps = { label: string; onPress: () => void; icon?: IconName; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> };

// The one main action of a screen.
export function InkButton({ label, onPress, icon, busy = false, disabled = false, style }: ButtonProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.ink, pressed && styles.inkPressed, (disabled || busy) && styles.dim, style]}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: disabled || busy }}
    >
      {busy ? <ActivityIndicator color={colors.paper} /> : icon && <Icon name={icon} color={colors.paper} />}
      <Text style={styles.inkText}>{label}</Text>
    </Pressable>
  );
}

export function OutlineButton({ label, onPress, icon, busy = false, disabled = false, style }: ButtonProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.outline, pressed && styles.pressed, (disabled || busy) && styles.dim, style]}
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: disabled || busy }}
    >
      {busy ? <ActivityIndicator color={colors.ink} /> : icon && <Icon name={icon} />}
      <Text style={styles.outlineText}>{label}</Text>
    </Pressable>
  );
}

// A small action: an underlined word.
export function TextLink({ label, onPress, dim = false }: { label: string; onPress: () => void; dim?: boolean }) {
  return (
    <Pressable style={styles.link} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
      <Text style={[styles.linkText, dim && styles.linkDim]}>{label}</Text>
    </Pressable>
  );
}

export function Check({ done }: { done: boolean }) {
  return <View style={[styles.check, done && styles.checkDone]}>{done && <Icon name="tick" size={16} color={colors.paper} />}</View>;
}

// One task of the night: a round tick, a title, one line of detail.
export function TaskRow({ title, detail, done, onPress, first = false }: { title: string; detail: string; done: boolean; onPress: () => void; first?: boolean }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.task, !first && styles.taskLine, pressed && styles.taskPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      accessibilityState={{ checked: done }}
    >
      <Check done={done} />
      <View style={styles.grow}>
        <Text style={[styles.taskTitle, done && styles.taskDone]} numberOfLines={1}>{title}</Text>
        <Text style={styles.detail} numberOfLines={1}>{detail}</Text>
      </View>
      <Icon name="chevron" size={18} color={colors.dim} />
    </Pressable>
  );
}

// A round ink button that floats over the page.
export function Fab({ icon, label, onPress, style }: { icon: IconName; label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.fab, pressed && styles.inkPressed, style]}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon name={icon} size={26} color={colors.paper} />
    </Pressable>
  );
}

export function Eyebrow({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.eyebrowRow}>
      <Text style={styles.eyebrow} accessibilityRole="header">{typeof children === 'string' ? children.toUpperCase() : children}</Text>
      {right}
    </View>
  );
}

// Two or three views of one page, side by side in a pill.
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segments} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            style={[styles.segment, on && styles.segmentOn]}
            onPress={() => {
              if (on) return;
              Haptics.selectionAsync().catch(() => {});
              onChange(o.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
          >
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const ui = StyleSheet.create({
  margin: { paddingHorizontal: 20 },
  detail: { color: colors.dim, fontFamily: fonts.body, fontSize: 17, lineHeight: 20 },
  text: { color: colors.ink, fontFamily: fonts.body, fontSize: 21, lineHeight: 25 },
});

const styles = StyleSheet.create({
  slip: { backgroundColor: colors.slip, borderWidth: 1.5, borderColor: colors.line, borderRadius: 18, overflow: 'hidden' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.paper },
  pillTouch: { minHeight: 44, height: 44, borderRadius: 22 },
  pillInk: { backgroundColor: colors.ink, borderColor: colors.ink },
  pillText: { color: colors.ink, fontFamily: fonts.body, fontSize: 18 },
  pillTextInk: { color: colors.paper },
  pressed: { backgroundColor: colors.band },
  ink: { minHeight: 56, borderRadius: 16, backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18 },
  inkPressed: { opacity: 0.82 },
  inkText: { color: colors.paper, fontFamily: fonts.body, fontSize: 24 },
  outline: { minHeight: 52, borderRadius: 16, borderWidth: 2, borderColor: colors.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18 },
  outlineText: { color: colors.ink, fontFamily: fonts.body, fontSize: 22 },
  dim: { opacity: 0.45 },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6 },
  linkText: { color: colors.ink, fontFamily: fonts.body, fontSize: 20, textDecorationLine: 'underline' },
  linkDim: { color: colors.dim },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: colors.ink },
  task: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 8 },
  taskLine: { borderTopWidth: 1.5, borderColor: colors.line },
  taskPressed: { backgroundColor: colors.band },
  grow: { flex: 1 },
  taskTitle: { color: colors.ink, fontFamily: fonts.body, fontSize: 22, lineHeight: 25 },
  taskDone: { color: colors.dim, textDecorationLine: 'line-through' },
  detail: { color: colors.dim, fontFamily: fonts.body, fontSize: 17, lineHeight: 20 },
  fab: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 5 }, elevation: 6 },
  segments: { flexDirection: 'row', backgroundColor: colors.band, borderRadius: 16, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.paper, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segmentText: { color: colors.dim, fontFamily: fonts.body, fontSize: 20 },
  segmentTextOn: { color: colors.ink },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40, paddingHorizontal: 16 },
  eyebrow: { color: colors.dim, fontFamily: fonts.body, fontSize: 16, letterSpacing: 0.6 },
});

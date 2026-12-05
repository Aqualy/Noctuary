// iOS: the same underlined word in a band, drawn as a real SwiftUI button (native press, focus and accessibility).
import { Button as NativeButton, HStack, Host, ProgressView, Spacer, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  disabled as disable,
  font,
  foregroundStyle,
  frame,
  opacity,
  padding,
  shapes,
  tint,
  underline,
} from '@expo/ui/swift-ui/modifiers';
import { StyleSheet, View } from 'react-native';
import { colors, nativeFonts } from '../theme';

type Props = { label: string; onPress: () => void; mark?: string; busy?: boolean; disabled?: boolean; plain?: boolean };

// The SwiftUI view only, to be placed inside a Host (also used as a dialog's trigger).
export function NativeLabelButton({ label, onPress, mark, busy = false, disabled = false, plain = false }: Props) {
  const size = plain ? 21 : 24;
  const word = [font({ family: nativeFonts.body, size }), foregroundStyle(colors.ink)];
  return (
    <NativeButton
      onPress={onPress}
      modifiers={[
        buttonStyle('plain'),
        disable(busy || disabled),
        opacity(disabled ? 0.45 : 1),
        accessibilityLabel(label),
      ]}
    >
      <HStack
        spacing={8}
        modifiers={[
          padding({ horizontal: 14 }),
          frame({ maxWidth: 10000, minHeight: plain ? 48 : 50, alignment: 'leading' }),
          contentShape(shapes.rectangle()),
        ]}
      >
        <Text modifiers={[...word, underline({ isActive: true, pattern: 'solid', color: colors.ink })]}>{label}</Text>
        {!plain && <Spacer />}
        {busy ? <ProgressView modifiers={[tint(colors.ink)]} /> : mark ? <Text modifiers={word}>{mark}</Text> : null}
      </HStack>
    </NativeButton>
  );
}

export function Button(props: Props) {
  return (
    <View style={[styles.band, props.plain && styles.plain]}>
      <Host matchContents={{ vertical: true }} colorScheme="light" style={styles.host}>
        <NativeLabelButton {...props} />
      </Host>
    </View>
  );
}

export const bandStyles = StyleSheet.create({
  band: { borderTopWidth: 2, borderBottomWidth: 2, borderColor: colors.line, backgroundColor: colors.band, marginTop: -2 },
  plain: { borderColor: 'transparent', backgroundColor: 'transparent', marginTop: 0 },
  host: { width: '100%' },
});
const styles = bandStyles;

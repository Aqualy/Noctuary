// Tonight's line: a sheet that slides up over the Moon. One line, up to 200 characters.
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import type { Prompt } from '../journal/prompts';
import { colors, fonts } from '../theme';
import { Icon, InkButton } from './ui';

const MAX = 200;


type Props = {
  visible: boolean;
  prompt: Pick<Prompt, 'question' | 'short' | 'eyebrow'> & { kind: string };
  initial: string | null;
  intention: string | null;
  night: number; // night of the month, from 1
  action?: string; // the button's word
  onClose: () => void;
  onKeep: (line: string) => Promise<boolean>; // false: not kept, the text stays
};

export function LineSheet({ visible, prompt, initial, intention, night, onClose, onKeep, action = 'Keep it' }: Props) {
  const [text, setText] = useState(initial ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setText(initial ?? '');
      setProblem(null);
    }
  }, [visible, initial]);

  const keep = async () => {
    const line = text.trim().replace(/\s+/g, ' ');
    if (!line) {
      setProblem('Write a few words first.');
      return;
    }
    setBusy(true);
    setProblem(null);
    const ok = await onKeep(line);
    setBusy(false);
    if (!ok && prompt.kind !== 'riddle') setProblem('It could not be kept. Your words are still here: try again.');
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {visible && (
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(200)} style={StyleSheet.absoluteFill}>
            <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
          </Animated.View>
          <Animated.View entering={SlideInDown.springify().damping(20)} exiting={SlideOutDown.duration(220)} style={styles.sheet}>
            <View style={styles.grab} />
            <View style={styles.head}>
              <View style={styles.grow}>
                <Text style={styles.eyebrow}>{`${prompt.eyebrow} · night ${night}`.toUpperCase()}</Text>
                <Text style={styles.question} accessibilityRole="header">{prompt.question}</Text>
              </View>
              <Pressable onPress={onClose} hitSlop={10} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
                <Icon name="close" color={colors.dim} />
              </Pressable>
            </View>
            <TextInput
              style={styles.field}
              value={text}
              onChangeText={(t) => setText(t.replace(/\n/g, ' '))}
              maxLength={MAX}
              multiline
              autoFocus
              placeholder={prompt.short}
              placeholderTextColor={colors.dim}
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
              onSubmitEditing={keep}
              accessibilityLabel={prompt.question}
            />
            <View style={styles.under}>
              <Text style={styles.small} numberOfLines={2}>{intention && prompt.kind !== 'intention' ? `Your intention: “${intention}”` : ' '}</Text>
              <Text style={styles.small}>{text.length}/{MAX}</Text>
            </View>
            {problem && <Text style={styles.problem} accessibilityRole="alert">{problem}</Text>}
            <InkButton label={action} icon="tick" onPress={keep} busy={busy} />
          </Animated.View>
        </KeyboardAvoidingView>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  scrim: { flex: 1, backgroundColor: 'rgba(18, 20, 14, 0.38)' },
  sheet: { backgroundColor: colors.paper, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24, gap: 10 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 4 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  grow: { flex: 1 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: -6, marginRight: -10 },
  eyebrow: { color: colors.dim, fontFamily: fonts.body, fontSize: 16, letterSpacing: 0.6 },
  question: { color: colors.ink, fontFamily: fonts.body, fontSize: 23, lineHeight: 27 },
  field: { minHeight: 96, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, color: colors.ink, fontFamily: fonts.body, fontSize: 22, lineHeight: 26, backgroundColor: '#F3EDDB', textAlignVertical: 'top' },
  under: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  small: { color: colors.dim, fontFamily: fonts.body, fontSize: 17, lineHeight: 20, flexShrink: 1 },
  problem: { color: colors.warning, fontFamily: fonts.body, fontSize: 19 },
});

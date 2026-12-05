// What the Moon remembers about you, from your talks: forget one thing or all, or delete all talks.
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../../utils/supabase';
import { useSession } from '../auth/SessionProvider';
import { Page } from '../components/Page';
import { Icon, OutlineButton, Slip, TextLink, ui } from '../components/ui';
import { colors, fonts } from '../theme';

type Memory = { id: string; kind: string; text: string };

function confirm(title: string, text: string, yes: string, action: () => void) {
  if (Platform.OS === 'web') action(); // Alert does nothing on the web, which is only used for testing
  else Alert.alert(title, text, [{ text: 'Cancel', style: 'cancel' }, { text: yes, style: 'destructive', onPress: action }]);
}

export default function MemoryScreen() {
  const { session } = useSession();
  return session ? <Memories userId={session.user.id} /> : null;
}

function Memories({ userId }: { userId: string }) {
  const router = useRouter();
  const [memories, setMemories] = useState<Memory[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    setFailed(false);
    const { data, error } = await supabase.from('memories').select('id, kind, text').eq('user_id', userId).order('created_at', { ascending: false });
    if (!alive.current) return;
    if (data) setMemories(data);
    setFailed(error !== null);
  }, [userId]);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  // Nothing looks forgotten before the database says so.
  const forget = async (action: () => PromiseLike<{ error: unknown }>, done: string) => {
    setBusy(true);
    setMessage(null);
    const { error } = await action();
    if (!alive.current) return;
    setBusy(false);
    setMessage(error ? 'This could not be forgotten. Try again.' : done);
    if (!error) await load();
  };
  const one = (m: Memory) => forget(() => supabase.from('memories').delete().eq('id', m.id), 'Forgotten.');
  const all = () => confirm('Forget everything?', 'The Moon forgets all it knows about you.', 'Forget', () => forget(() => supabase.from('memories').delete().eq('user_id', userId), 'All forgotten.'));
  const talks = () => confirm('Delete all talks?', 'All questions and answers are deleted.', 'Delete', () => forget(() => supabase.from('messages').delete().eq('user_id', userId), 'All talks are deleted.'));

  const head = (
    <View style={styles.head}>
      <Pressable style={styles.back} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" hitSlop={6}>
        <Icon name="chevron" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.title} accessibilityRole="header">Remembered</Text>
      <Text style={ui.detail}>Things the Moon picked up from your talks. Forget anything you like.</Text>
      {message && <Text style={styles.alarm} accessibilityRole="alert">{message}</Text>}
      {memories === null && !failed && <ActivityIndicator style={styles.wait} color={colors.ink} />}
      {failed && (
        <View style={styles.left}>
          <Text style={ui.text}>The memories could not be loaded.</Text>
          <TextLink label="Try again" onPress={load} />
        </View>
      )}
      {memories?.length === 0 && <Text style={ui.text}>The Moon knows nothing of you yet.</Text>}
    </View>
  );

  const foot = (
    <View style={styles.foot}>
      {memories !== null && memories.length > 0 && <OutlineButton label="Forget everything" onPress={all} disabled={busy} />}
      <OutlineButton label="Delete all talks" onPress={talks} disabled={busy} />
    </View>
  );

  return (
    <Page>
      <FlatList
        contentContainerStyle={styles.content}
        data={memories ?? []}
        keyExtractor={(m) => m.id}
        ListHeaderComponent={head}
        ListFooterComponent={foot}
        ItemSeparatorComponent={() => <View style={styles.between} />}
        renderItem={({ item }) => (
          <Slip style={styles.memory}>
            <Text style={[ui.text, styles.grow]}>{item.text}</Text>
            <TextLink label="Forget" onPress={() => one(item)} />
          </Slip>
        )}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  head: { gap: 8, paddingBottom: 14 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.band, alignItems: 'center', justifyContent: 'center', transform: [{ scaleX: -1 }], marginTop: 6 },
  title: { color: colors.ink, fontFamily: fonts.title, fontSize: 40, lineHeight: 44 },
  alarm: { color: colors.warning, fontFamily: fonts.body, fontSize: 18 },
  wait: { padding: 16 },
  left: { alignItems: 'flex-start' },
  memory: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 8, paddingVertical: 6 },
  grow: { flex: 1 },
  between: { height: 8 },
  foot: { paddingTop: 20, gap: 10 },
});

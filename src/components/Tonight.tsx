// Tonight's tasks on a slip of paper: the errand under the sky, and tonight's line.
import { StyleSheet, Text } from 'react-native';
import type { Errand } from '../sky/errands';
import { clockTime } from '../sky/when';
import { colors, fonts } from '../theme';
import { Eyebrow, Slip, TaskRow } from './ui';

type Props = {
  errand: Errand;
  caughtAt: string | null;
  skipped: boolean;
  line: string | null;
  linePrompt: string;
  onErrand: () => void;
  onLine: () => void;
};

export function Tonight({ errand, caughtAt, skipped, line, linePrompt, onErrand, onLine }: Props) {
  const errandDone = caughtAt !== null;
  const done = Number(errandDone) + Number(line !== null);
  const errandDetail = errandDone ? `Caught at ${clockTime(caughtAt)}` : skipped ? 'Set aside for tonight. Tap if the sky clears.' : errand.detail;
  return (
    <Slip>
      <Eyebrow right={<Text style={styles.count}>{done} of 2</Text>}>Tonight</Eyebrow>
      <TaskRow title={errandDone ? 'Found him' : errand.title} detail={errandDetail} done={errandDone} onPress={onErrand} />
      <TaskRow title={line ? 'Tonight’s line' : 'Write tonight’s line'} detail={line ? `“${line}”` : linePrompt} done={line !== null} onPress={onLine} />
    </Slip>
  );
}

const styles = StyleSheet.create({
  count: { color: colors.dim, fontFamily: fonts.body, fontSize: 17 },
});

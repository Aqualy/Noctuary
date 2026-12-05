// iOS: SwiftUI's own wheels, in ink on the paper.
import { DatePicker, Host } from '@expo/ui/swift-ui';
import { datePickerStyle, environment, labelsHidden, tint } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet } from 'react-native';
import { EARLIEST } from '../profile/dates';
import { colors } from '../theme';

type Props = { mode: 'date' | 'time'; value: Date; onChange: (value: Date) => void };

export function MomentPicker({ mode, value, onChange }: Props) {
  return (
    <Host matchContents={{ vertical: true }} colorScheme="light" style={styles.host}>
      <DatePicker
        selection={value}
        displayedComponents={[mode === 'date' ? 'date' : 'hourAndMinute']}
        range={mode === 'date' ? { start: EARLIEST, end: new Date() } : undefined}
        onDateChange={onChange}
        modifiers={[datePickerStyle('wheel'), labelsHidden(), tint(colors.ink), environment('locale', 'en-GB')]}
      />
    </Host>
  );
}

const styles = StyleSheet.create({ host: { width: '100%' } });

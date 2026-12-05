import { Alert, Platform } from 'react-native';
import { Button } from './Button';

export type ConfirmProps = {
  label: string;
  mark?: string;
  disabled?: boolean;
  title: string;
  message: string;
  action: string;
  onConfirm: () => void;
};

// A band button that asks first. The web, used only for tests, has no alerts and goes straight on.
export function ConfirmButton({ label, mark, disabled, title, message, action, onConfirm }: ConfirmProps) {
  const ask = () => {
    if (Platform.OS === 'web') onConfirm();
    else Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: onConfirm }]);
  };
  return <Button label={label} mark={mark} disabled={disabled} onPress={ask} />;
}

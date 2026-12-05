// iOS: the question comes up as a native confirmation sheet from the bottom, within thumb reach.
import { Button as NativeButton, ConfirmationDialog, Host, Text } from '@expo/ui/swift-ui';
import { useState } from 'react';
import { View } from 'react-native';
import { bandStyles, NativeLabelButton } from './Button.ios';
import type { ConfirmProps } from './ConfirmButton';

export function ConfirmButton({ label, mark, disabled, title, message, action, onConfirm }: ConfirmProps) {
  const [open, setOpen] = useState(false);
  return (
    <View style={bandStyles.band}>
      <Host matchContents={{ vertical: true }} colorScheme="light" style={bandStyles.host}>
        <ConfirmationDialog title={title} titleVisibility="visible" isPresented={open} onIsPresentedChange={setOpen}>
          <ConfirmationDialog.Trigger>
            <NativeLabelButton label={label} mark={mark} disabled={disabled} onPress={() => setOpen(true)} />
          </ConfirmationDialog.Trigger>
          <ConfirmationDialog.Actions>
            <NativeButton
              label={action}
              role="destructive"
              onPress={() => {
                setOpen(false);
                onConfirm();
              }}
            />
            <NativeButton label="Cancel" role="cancel" onPress={() => setOpen(false)} />
          </ConfirmationDialog.Actions>
          <ConfirmationDialog.Message>
            <Text>{message}</Text>
          </ConfirmationDialog.Message>
        </ConfirmationDialog>
      </Host>
    </View>
  );
}

// A month page as a picture: the view is drawn into an image by Skia, written to the cache and handed
// to the share sheet. Nothing is uploaded by the app itself.
import { makeImageFromView, ImageFormat } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { RefObject } from 'react';

export const canShare = Platform.OS === 'ios' || Platform.OS === 'android';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function sharePage(ref: RefObject<any>, name: string): Promise<boolean> {
  if (!canShare || !(await Sharing.isAvailableAsync())) return false;
  const image = await makeImageFromView(ref);
  if (!image) return false;
  const file = new File(Paths.cache, `${name.replace(/[^\w-]+/g, '-')}.png`);
  if (file.exists) file.delete();
  file.create();
  file.write(image.encodeToBytes(ImageFormat.PNG, 100));
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle: name, UTI: 'public.png' });
  return true;
}

// A soft paper rustle when a page is turned. Silent when the Moon is muted or the phone is on silent.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { MUTED } from './useVoice';

let player: AudioPlayer | null = null;

export async function rustle() {
  try {
    if ((await AsyncStorage.getItem(MUTED)) === 'yes') return;
    player ??= createAudioPlayer(require('../../assets/sounds/page.wav'));
    player.volume = 0.35;
    await player.seekTo(0);
    player.play();
  } catch {
    // a page turns fine without sound
  }
}

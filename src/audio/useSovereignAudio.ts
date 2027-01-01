import { useCallback } from 'react';
import { getSovereignAudio } from './BeyondVigintillionAudioV2';

export function useSovereignAudio() {
  const playTileNav = useCallback((freq?: number) => {
    getSovereignAudio().playTileNav(freq);
  }, []);

  const playSovereignLock = useCallback(() => {
    getSovereignAudio().playSovereignLock();
  }, []);

  const setVolume = useCallback((volume: number) => {
    getSovereignAudio().setVolume(volume);
  }, []);

  const setEnabled = useCallback((enabled: boolean) => {
    getSovereignAudio().setEnabled(enabled);
  }, []);

  const isEnabled = useCallback(() => getSovereignAudio().isEnabled(), []);

  return { playTileNav, playSovereignLock, setVolume, setEnabled, isEnabled };
}

export interface GameSettings {
  quality: 'standard' | 'performance';
  masterVolume: number;
  musicEnabled: boolean;
  soundEnabled: boolean;
  vibration: boolean;
}

export const defaultSettings: Readonly<GameSettings> = {
  quality: 'standard', masterVolume: 1, musicEnabled: true, soundEnabled: true, vibration: true,
};

export function normalizeSettings(input: unknown): GameSettings {
  const values = input && typeof input === 'object' ? input as Partial<GameSettings> : {};
  return {
    quality: values.quality === 'performance' ? 'performance' : 'standard',
    masterVolume: typeof values.masterVolume === 'number' && Number.isFinite(values.masterVolume)
      ? Math.min(1, Math.max(0, values.masterVolume)) : defaultSettings.masterVolume,
    musicEnabled: typeof values.musicEnabled === 'boolean' ? values.musicEnabled : defaultSettings.musicEnabled,
    soundEnabled: typeof values.soundEnabled === 'boolean' ? values.soundEnabled : defaultSettings.soundEnabled,
    vibration: typeof values.vibration === 'boolean' ? values.vibration : defaultSettings.vibration,
  };
}

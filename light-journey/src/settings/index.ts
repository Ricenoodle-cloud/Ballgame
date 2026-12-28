export interface GameSettings {
  quality: 'standard' | 'performance';
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  musicEnabled: boolean;
  soundEnabled: boolean;
  vibration: boolean;
  cosmeticEffects: boolean;
}

export const defaultSettings: Readonly<GameSettings> = {
  quality: 'standard', masterVolume: 1, musicVolume: 1, sfxVolume: 1, musicEnabled: true, soundEnabled: true, vibration: true, cosmeticEffects: true,
};

export function normalizeSettings(input: unknown): GameSettings {
  const values = input && typeof input === 'object' ? input as Partial<GameSettings> : {};
  const volume = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
  return {
    quality: values.quality === 'performance' ? 'performance' : 'standard',
    masterVolume: volume(values.masterVolume, defaultSettings.masterVolume),
    musicVolume: volume(values.musicVolume, defaultSettings.musicVolume),
    sfxVolume: volume(values.sfxVolume, defaultSettings.sfxVolume),
    musicEnabled: typeof values.musicEnabled === 'boolean' ? values.musicEnabled : defaultSettings.musicEnabled,
    soundEnabled: typeof values.soundEnabled === 'boolean' ? values.soundEnabled : defaultSettings.soundEnabled,
    cosmeticEffects: typeof values.cosmeticEffects === 'boolean' ? values.cosmeticEffects : defaultSettings.cosmeticEffects,
    vibration: typeof values.vibration === 'boolean' ? values.vibration : defaultSettings.vibration,
  };
}

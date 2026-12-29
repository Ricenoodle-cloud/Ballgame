import { LEVEL_IDS, ORIGINAL_LEVEL_IDS } from '../levels/index.ts';
import { decodeProfile, encodeProfile, newProfile, restoreLegacyAccess } from './profile.ts';
import type { Profile } from './profile.ts';

export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const PROFILE_KEY = 'light-journey-profile';
export const BACKUP_KEY = 'light-journey-profile-backup';
export const LEGACY_KEY = 'light-journey-level-v2';

export function createSaveStore(storage: StoragePort) {
  let observed: string | null | undefined;

  function load(): Profile {
    try {
      observed = storage.getItem(PROFILE_KEY);
      for (const key of [PROFILE_KEY, BACKUP_KEY]) {
        const raw = key === PROFILE_KEY ? observed : storage.getItem(BACKUP_KEY);
        if (raw !== null) {
          const decoded = decodeProfile(raw);
          if (decoded && 'profile' in decoded) return decoded.profile;
          if (decoded && 'future' in decoded) return newProfile();
        }
      }
      const old = storage.getItem(LEGACY_KEY);
      if (old !== null && /^\d+$/.test(old) && ORIGINAL_LEVEL_IDS[Number(old)]) {
        return restoreLegacyAccess(Number(old));
      }
    } catch {
      // The session stays playable when the browser denies storage.
    }
    return newProfile();
  }

  function save(profile: Profile): boolean {
    try {
      const backup = storage.getItem(BACKUP_KEY);
      const prior = backup === null ? null : decodeProfile(backup);
      if (prior && 'future' in prior) return false;
      const raw = storage.getItem(PROFILE_KEY);
      const serialized = encodeProfile(profile);
      if (observed !== undefined && observed !== raw) return false;
      if (raw === serialized) {
        observed = raw;
        return true;
      }
      if (raw !== null) {
        const current = decodeProfile(raw);
        if (current && 'future' in current) return false;
        if (current && 'profile' in current) storage.setItem(BACKUP_KEY, raw);
      }
      storage.setItem(PROFILE_KEY, serialized);
      observed = serialized;
      try {
        storage.setItem(LEGACY_KEY, String(Math.min(ORIGINAL_LEVEL_IDS.length - 1, LEVEL_IDS.indexOf(profile.progress.lastLevelId))));
      } catch {
        // The versioned profile has already been saved.
      }
      return true;
    } catch {
      return false;
    }
  }

  return { load, save };
}


export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export function importProfile(json: string): { profile: Profile } | { error: string } {
  if (new TextEncoder().encode(json).length > MAX_IMPORT_BYTES) return { error: '存档超过 2 MB。' };
  const decoded = decodeProfile(json);
  if (decoded && 'profile' in decoded) return decoded;
  return { error: decoded ? '此存档来自更新版本。' : '存档格式无效或进度记录不一致。' };
}

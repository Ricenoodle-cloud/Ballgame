import { LEVEL_IDS } from '../levels/index.ts';
import type { LevelId } from '../levels/index.ts';
import { defaultSettings, normalizeSettings } from '../settings/index.ts';
import type { GameSettings } from '../settings/index.ts';

export const SAVE_VERSION = 1;
export interface LevelProgress {
  unlocked: boolean;
  completed: boolean;
  stars: number | null;
  bestTimeMs: number | null;
}
export interface Profile {
  version: typeof SAVE_VERSION;
  player: { displayName: string };
  progress: { lastLevelId: LevelId; levels: Partial<Record<LevelId, LevelProgress>> };
  settings: GameSettings;
  tutorialSeen: boolean;
  achievements: string[];
  currency: { balance: number };
  cosmetics: { owned: string[]; equipped: string | null };
}

export function newProfile(lastLevelId: LevelId = LEVEL_IDS[0]): Profile {
  return {
    version: SAVE_VERSION,
    player: { displayName: '旅人' },
    progress: {
      lastLevelId,
      levels: { [LEVEL_IDS[0]]: { unlocked: true, completed: false, stars: null, bestTimeMs: null } },
    },
    settings: { ...defaultSettings },
    tutorialSeen: false,
    achievements: [],
    currency: { balance: 0 },
    cosmetics: { owned: [], equipped: null },
  };
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

const ids = new Set<string>(LEVEL_IDS);
const isLevelId = (value: unknown): value is LevelId => typeof value === 'string' && ids.has(value);
const idList = (value: unknown) => Array.isArray(value)
  ? [...new Set(value.filter((id): id is string => typeof id === 'string' && /^[\w-]{1,80}$/.test(id)))]
  : [];
const nonnegativeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function decodeProfile(serialized: string): { profile: Profile } | { future: true } | null {
  let data: Record<string, unknown>;
  try {
    data = object(JSON.parse(serialized));
  } catch {
    return null;
  }
  if (typeof data.version === 'number' && data.version > SAVE_VERSION) return { future: true };
  if (data.version !== SAVE_VERSION) return null;

  const progress = object(data.progress);
  const profile = newProfile(isLevelId(progress.lastLevelId) ? progress.lastLevelId : undefined);
  const savedLevels = object(progress.levels);
  for (const id of LEVEL_IDS) {
    if (!Object.hasOwn(savedLevels, id)) continue;
    const entry = object(savedLevels[id]);
    const completed = entry.completed === true;
    profile.progress.levels[id] = {
      completed,
      unlocked: id === LEVEL_IDS[0] || completed || entry.unlocked === true,
      stars: nonnegativeInteger(entry.stars) && entry.stars <= 3 ? entry.stars : null,
      bestTimeMs: nonnegativeInteger(entry.bestTimeMs) ? entry.bestTimeMs : null,
    };
  }

  const displayName = object(data.player).displayName;
  if (typeof displayName === 'string' && displayName.trim()) profile.player.displayName = displayName.trim().slice(0, 40);
  profile.settings = normalizeSettings(data.settings);
  profile.tutorialSeen = data.tutorialSeen === true;
  profile.achievements = idList(data.achievements);
  const balance = object(data.currency).balance;
  profile.currency.balance = nonnegativeInteger(balance) ? balance : 0;
  const cosmetics = object(data.cosmetics);
  profile.cosmetics.owned = idList(cosmetics.owned);
  profile.cosmetics.equipped = typeof cosmetics.equipped === 'string' && profile.cosmetics.owned.includes(cosmetics.equipped)
    ? cosmetics.equipped : null;
  return { profile };
}

export function recordCompletion(profile: Profile, index: number): void {
  const id = LEVEL_IDS[index];
  if (!id) return;
  const levels = profile.progress.levels;
  const previous = levels[id];
  levels[id] = {
    unlocked: true, completed: true, stars: previous?.stars ?? null, bestTimeMs: previous?.bestTimeMs ?? null,
  };
  const next = LEVEL_IDS[index + 1];
  if (next && !levels[next]?.unlocked) {
    levels[next] = { completed: false, stars: null, bestTimeMs: null, ...levels[next], unlocked: true };
  }
}


// Returning players retain access to the chapters reached before locks were introduced.
export function chapterStatus(profile: Profile, index: number): 'completed' | 'available' | 'locked' {
  const id = LEVEL_IDS[index];
  if (!id) return 'locked';
  const progress = profile.progress.levels[id];
  if (progress?.completed) return 'completed';
  return progress?.unlocked || index <= LEVEL_IDS.indexOf(profile.progress.lastLevelId)
    ? 'available' : 'locked';
}

export function preserveChapterAccess(profile: Profile): void {
  const last = LEVEL_IDS.indexOf(profile.progress.lastLevelId);
  for (const id of LEVEL_IDS.slice(0, last + 1)) {
    const progress = profile.progress.levels[id];
    if (!progress?.unlocked) {
      profile.progress.levels[id] = { completed: false, stars: null, bestTimeMs: null, ...progress, unlocked: true };
    }
  }
}

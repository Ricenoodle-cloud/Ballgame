import { LEVEL_IDS, LEVELS, ORIGINAL_LEVEL_IDS } from '../levels/index.ts';
import type { LevelId } from '../levels/index.ts';
import type { Mechanism } from '../levels/types.ts';
import { defaultSettings, normalizeSettings } from '../settings/index.ts';
import type { GameSettings } from '../settings/index.ts';
import { achievements, mechanismKinds } from '../progression/achievements.ts';
import { appendAcceptedRun, emptyLevel, unlockFollowing } from '../progression/records.ts';
import type { Run } from '../progression/records.ts';
import { RULES } from '../progression/ratings.ts';

import { emptyWallet } from '../economy/ledger.ts';
import type { Wallet } from '../economy/ledger.ts';
import { readWallet, settleRewards } from '../economy/rewards.ts';

import { defaultCosmetics, parseCosmetics, withOwnership } from '../character-customization/loadout.ts';
import type { Cosmetics } from '../character-customization/loadout.ts';

export const SAVE_VERSION = 5;

export interface LevelProgress {
  unlocked: boolean;
  completed: boolean;
  stars: number | null;
  bestTimeMs: number | null;
  bestSteps: number | null;
}

export interface Profile {
  version: typeof SAVE_VERSION;
  player: { displayName: string };
  progress: {
    lastLevelId: LevelId;
    levels: Partial<Record<LevelId, LevelProgress>>;
    legacyAccess: LevelId[];
    legacyClears: LevelId[];
    totalPlayMs: number;
    lastPlayedAt: string | null;
    runs: Run[];
    mechanisms: Partial<Record<Mechanism['type'], string>>;
    crystals: Partial<Record<LevelId, string>>;
  };
  settings: GameSettings;
  tutorialSeen: boolean;
  achievements: Record<string, string>;
  currency: Wallet;
  cosmetics: Cosmetics;
}

export function newProfile(): Profile {
  return {
    version: SAVE_VERSION,
    player: { displayName: '旅人' },
    progress: {
      lastLevelId: LEVEL_IDS[0],
      levels: { [LEVEL_IDS[0]]: emptyLevel() },
      legacyAccess: [],
      legacyClears: [],
      totalPlayMs: 0,
      lastPlayedAt: null,
      runs: [],
      mechanisms: {},
      crystals: {},
    },
    settings: { ...defaultSettings },
    tutorialSeen: false,
    achievements: {},
    currency: emptyWallet(),
    cosmetics: defaultCosmetics(),
  };
}

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

const ids = new Set<string>(LEVEL_IDS);
const isLevelId = (value: unknown): value is LevelId => typeof value === 'string' && ids.has(value);
const nonnegativeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function isTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString() === value;
}

export function nickname(input: string): string {
  return [...input.replace(/[\u0000-\u001f\u007f]/g, '').trim()].slice(0, 24).join('') || '旅人';
}

export function restoreLegacyAccess(index: number): Profile {
  const profile = newProfile();
  index = Math.min(index, ORIGINAL_LEVEL_IDS.length - 1);
  profile.progress.legacyAccess = ORIGINAL_LEVEL_IDS.slice(0, index + 1);
  for (const id of profile.progress.legacyAccess) profile.progress.levels[id] = emptyLevel();
  profile.progress.lastLevelId = LEVEL_IDS[index] ?? LEVEL_IDS[0];
  return profile;
}

function readPreferences(profile: Profile, data: Record<string, unknown>) {
  const name = object(data.player)?.displayName;
  if (typeof name === 'string') profile.player.displayName = nickname(name);
  profile.settings = normalizeSettings(data.settings);
  profile.tutorialSeen = data.tutorialSeen === true;

}

function applyLegacy(profile: Profile) {
  for (const id of profile.progress.legacyAccess) profile.progress.levels[id] = emptyLevel();
  for (const id of profile.progress.legacyClears) {
    profile.progress.levels[id] = { ...emptyLevel(), completed: true };
    unlockFollowing(profile, id);
  }
}

function readV1(data: Record<string, unknown>): Profile | null {
  const progress = object(data.progress);
  if (!progress || !object(progress.levels)) return null;
  const last = isLevelId(progress.lastLevelId) ? LEVEL_IDS.indexOf(progress.lastLevelId) : 0;
  const profile = restoreLegacyAccess(last);
  const levels = object(progress.levels)!;
  for (const id of ORIGINAL_LEVEL_IDS) {
    const item = object(levels[id]);
    if (item?.unlocked === true && !profile.progress.legacyAccess.includes(id)) profile.progress.legacyAccess.push(id);
    if (item?.completed === true) profile.progress.legacyClears.push(id);
  }
  applyLegacy(profile);
  readPreferences(profile, data);
  return profile;
}

function levelList(value: unknown): LevelId[] | null {
  return Array.isArray(value) && value.every(id => ORIGINAL_LEVEL_IDS.some(candidate => candidate === id)) &&
    new Set(value).size === value.length ? value : null;
}

function validRun(value: unknown): value is Run {
  const entry = object(value);
  return Boolean(entry && typeof entry.id === 'string' && /^[a-f0-9]{32}$/.test(entry.id) &&
    isLevelId(entry.levelId) && isTimestamp(entry.finishedAt) &&
    nonnegativeInteger(entry.timeMs) && entry.timeMs > 0 &&
    nonnegativeInteger(entry.steps) && entry.steps >= RULES[entry.levelId].optimal);
}

function validSettings(value: unknown): boolean {
  const settings = object(value);
  if (!settings || (settings.quality !== 'standard' && settings.quality !== 'performance')) return false;
  return ['masterVolume', 'musicVolume', 'sfxVolume'].every(key =>
    typeof settings[key] === 'number' && settings[key] >= 0 && settings[key] <= 1) &&
    ['musicEnabled', 'soundEnabled', 'vibration'].every(key => typeof settings[key] === 'boolean');
}

function readProgress(data: Record<string, unknown>): Profile | null {
  const player = object(data.player);
  const progress = object(data.progress);
  if (!player || typeof player.displayName !== 'string' || player.displayName !== nickname(player.displayName) ||
    !validSettings(data.settings) || typeof data.tutorialSeen !== 'boolean' || !progress ||
    !isLevelId(progress.lastLevelId) || !nonnegativeInteger(progress.totalPlayMs) ||
    (progress.lastPlayedAt !== null && !isTimestamp(progress.lastPlayedAt)) || !Array.isArray(progress.runs)) return null;
  const legacyAccess = levelList(progress.legacyAccess);
  const legacyClears = levelList(progress.legacyClears);
  const mechanisms = object(progress.mechanisms);
  const recordedAwards = object(data.achievements);
  if (!legacyAccess || !legacyClears || !mechanisms || !recordedAwards) return null;

  const profile = newProfile();
  readPreferences(profile, data);
  profile.progress.legacyAccess = legacyAccess;
  profile.progress.legacyClears = legacyClears;
  applyLegacy(profile);

  let recordedTime = 0;
  const seen = new Set<string>();
  for (const run of progress.runs) {
    if (!validRun(run) || seen.has(run.id) || !profile.progress.levels[run.levelId]?.unlocked) return null;
    seen.add(run.id);
    recordedTime += run.timeMs;
    if (!Number.isSafeInteger(recordedTime)) return null;
    appendAcceptedRun(profile, {
      id: run.id, levelId: run.levelId, timeMs: run.timeMs, steps: run.steps, finishedAt: run.finishedAt,
    });
  }
  if (!profile.progress.levels[progress.lastLevelId]?.unlocked || progress.totalPlayMs < recordedTime) return null;
  profile.progress.lastLevelId = progress.lastLevelId;
  profile.progress.totalPlayMs = progress.totalPlayMs;
  profile.progress.lastPlayedAt = progress.lastPlayedAt;

  for (const [kind, stamp] of Object.entries(mechanisms)) {
    const known = mechanismKinds.find(candidate => candidate === kind);
    if (!known || !isTimestamp(stamp)) return null;
    profile.progress.mechanisms[known] = stamp;
  }
  const crystals = data.version === SAVE_VERSION ? object(progress.crystals) : {};
  if (!crystals) return null;
  for (const [id, stamp] of Object.entries(crystals)) {
    if (!isLevelId(id) || !LEVELS[LEVEL_IDS.indexOf(id)].crystal || !profile.progress.levels[id]?.unlocked || !isTimestamp(stamp)) return null;
    profile.progress.crystals[id] = stamp;
  }
  for (const [id, stamp] of Object.entries(recordedAwards)) {
    const award = achievements.find(candidate => candidate.id === id);
    if (!award || !isTimestamp(stamp) || !award.earned(profile)) return null;
    profile.achievements[id] = stamp;
  }
  return profile;
}

export function decodeProfile(serialized: string): { profile: Profile } | { future: true } | null {
  let data: Record<string, unknown> | null;
  try { data = object(JSON.parse(serialized)); } catch { return null; }
  if (!data) return null;
  if (typeof data.version === 'number' && data.version > SAVE_VERSION) return { future: true };
  const profile = data.version === 1 ? readV1(data) :
    data.version === 2 || data.version === 3 || data.version === 4 || data.version === SAVE_VERSION ? readProgress(data) : null;
  if (!profile) return null;
  const wallet = data.version === 3 || data.version === 4 || data.version === SAVE_VERSION
    ? readWallet(profile, data.currency, isTimestamp)
    : settleRewards(profile, new Date().toISOString());
  if (!wallet) return null;
  profile.currency = wallet;
  const cosmetics = data.version === 4 || data.version === SAVE_VERSION
    ? parseCosmetics(data.cosmetics, wallet) : withOwnership(defaultCosmetics(), wallet);
  if (!cosmetics) return null;
  profile.cosmetics = cosmetics;
  return { profile };
}

export function encodeProfile(profile: Profile): string {
  // Level summaries are projections of the completion ledger and migrated history.
  const { levels: _summary, ...progress } = profile.progress;
  return JSON.stringify({ ...profile, progress, currency: { ledger: profile.currency.ledger } });
}

export function chapterStatus(profile: Profile, index: number): 'completed' | 'available' | 'locked' {
  const progress = profile.progress.levels[LEVEL_IDS[index]];
  if (progress?.completed) return 'completed';
  return progress?.unlocked ? 'available' : 'locked';
}

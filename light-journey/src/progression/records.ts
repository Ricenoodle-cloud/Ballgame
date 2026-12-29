import { LEVEL_IDS } from '../levels/index.ts';
import type { LevelId } from '../levels/index.ts';
import { CHAPTERS } from '../levels/chapters.ts';
import type { LevelProgress, Profile } from '../storage/profile.ts';
import { grade } from './ratings.ts';

export interface Run {
  id: string;
  levelId: LevelId;
  timeMs: number;
  steps: number;
  finishedAt: string;
}

export function emptyLevel(): LevelProgress {
  return { unlocked: true, completed: false, stars: null, bestTimeMs: null, bestSteps: null };
}

export function unlockFollowing(profile: Profile, id: LevelId) {
  const next = LEVEL_IDS[LEVEL_IDS.indexOf(id) + 1];
  if (next && !profile.progress.levels[next]) profile.progress.levels[next] = emptyLevel();
}

export function appendAcceptedRun(profile: Profile, run: Run) {
  const progress = profile.progress;
  const level = progress.levels[run.levelId] ?? emptyLevel();
  const stars = grade(run.levelId, run.steps);
  level.completed = true;
  if (level.stars === null || stars > level.stars) level.stars = stars;
  if (level.bestTimeMs === null || run.timeMs < level.bestTimeMs) level.bestTimeMs = run.timeMs;
  if (level.bestSteps === null || run.steps < level.bestSteps) level.bestSteps = run.steps;
  progress.levels[run.levelId] = level;
  progress.runs.push(run);
  unlockFollowing(profile, run.levelId);
}

export function recordRun(profile: Profile, run: Run): boolean {
  if (!profile.progress.levels[run.levelId]?.unlocked || profile.progress.runs.some(record => record.id === run.id)) {
    return false;
  }
  appendAcceptedRun(profile, run);
  return true;
}

export function summarize(profile: Profile) {
  const { levels, totalPlayMs, lastPlayedAt } = profile.progress;
  const completed = LEVEL_IDS.filter(id => levels[id]?.completed).length;
  return {
    completed,
    total: LEVEL_IDS.length,
    stars: LEVEL_IDS.reduce((sum, id) => sum + (levels[id]?.stars ?? 0), 0),
    chapters: CHAPTERS.filter(section => section.levelIds.every(id => levels[id]?.completed)).length,
    chaptersTotal: CHAPTERS.length,
    percent: Math.round(completed / LEVEL_IDS.length * 100),
    crystals: Object.keys(profile.progress.crystals).length,
    earned: Object.keys(profile.achievements).length,
    totalPlayMs,
    lastPlayedAt,
  };
}

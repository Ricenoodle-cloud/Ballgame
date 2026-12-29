const assert = require('node:assert/strict');
const { test } = require('node:test');
const { GameState } = require('../src/core/game-state.ts');
const { LEVEL_IDS, ORIGINAL_LEVEL_IDS } = require('../src/levels/index.ts');
const { RULES, grade } = require('../src/progression/ratings.ts');
const { recordRun, summarize } = require('../src/progression/records.ts');
const { achievements, categories, unlockAchievements } = require('../src/progression/achievements.ts');
const { encodeProfile, newProfile } = require('../src/storage/profile.ts');
const { importProfile } = require('../src/storage/index.ts');
const solutions = require('./solutions.cjs');

const stamp = '2026-01-01T00:00:00.000Z';
const later = '2026-01-02T00:00:00.000Z';
const run = (id, levelId, steps, timeMs) => ({ id: id.toString(16).padStart(32, '0'), levelId, steps, timeMs, finishedAt: stamp });

function shortestRealRoute(index) {
  const initial = new GameState(index);
  const queue = [{ player: initial.player, states: initial.states, steps: 0 }];
  const seen = new Set();
  for (const candidate of queue) {
    const key = candidate.player + '|' + candidate.states.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    const current = new GameState(index);
    current.player = candidate.player;
    current.states = [...candidate.states];
    if (current.player === current.level.goal) return candidate.steps;
    for (const [a, b] of current.edges()) {
      const to = a === current.player ? b : b === current.player ? a : null;
      if (!to) continue;
      const next = new GameState(index);
      next.player = current.player;
      next.states = [...current.states];
      if (next.move(to)) {
        next.arrive();
        queue.push({ player: next.player, states: next.states, steps: candidate.steps + 1 });
      }
    }
    for (const [i, device] of current.level.mechanisms.entries()) {
      const next = new GameState(index);
      next.player = candidate.player;
      next.states = [...candidate.states];
      // Pointer interaction with a reachable lift approaches it before switching it.
      if (device.type === 'lift' && device.node !== next.player && next.path(next.player, device.node)) continue;
      if (next.rotate(i)) {
        next.tick(.5);
        queue.push({ player: next.player, states: next.states, steps: candidate.steps + 1 });
      }
    }
  }
  return Infinity;
}

test('all ten rating targets include an exhaustive optimal route and have distinct local cutoffs', () => {
  for (const [index, id] of ORIGINAL_LEVEL_IDS.entries()) {
    const rule = RULES[id];
    assert.equal(shortestRealRoute(index), rule.optimal, id);
    assert.equal(solutions[index].length, rule.optimal, id);
    assert.equal(grade(id, rule.three), 3);
    assert.equal(grade(id, rule.three + 1), 2);
    assert.equal(grade(id, rule.two), 2);
    assert.equal(grade(id, rule.two + 1), 1);
  }
});

test('an automatically walked route emits one real step for every crossed edge', () => {
  const game = new GameState();
  const arrivals = [];
  game.subscribe(event => { if (event.type === 'node-arrived') arrivals.push(event.node); });
  assert.equal(game.move('void'), false);
  assert.equal(game.move('s'), true);
  assert.deepEqual(arrivals, []);
  assert.ok(game.move('g'));
  while (game.moving) game.arrive();
  assert.deepEqual(arrivals, ['a', 'b', 'c', 'g']);
});

test('replays update each best only when improved; duplicate attempts are ignored', () => {
  const profile = newProfile();
  assert.equal(recordRun(profile, run(1, 'ascent', 5, 8000)), false);
  assert.equal(recordRun(profile, run(1, 'first-light', 8, 18000)), true);
  assert.equal(recordRun(profile, run(2, 'first-light', 4, 22000)), true);
  assert.equal(recordRun(profile, run(3, 'first-light', 6, 16000)), true);
  assert.equal(recordRun(profile, run(3, 'first-light', 4, 9000)), false);
  assert.equal(recordRun(profile, run(4, 'first-light', 6, 24000)), true);
  assert.deepEqual(profile.progress.levels['first-light'], {
    unlocked: true, completed: true, stars: 3, bestTimeMs: 16000, bestSteps: 4,
  });
  assert.equal(profile.progress.runs.length, 4);
  assert.equal(profile.progress.levels['broken-bridge'].unlocked, true);
  assert.equal(profile.progress.levels.turn, undefined);
});

test('all five achievement groups use evidence and keep their original unlock time', () => {
  assert.ok(achievements.length >= 12);
  assert.equal(new Set(achievements.map(x => x.category)).size, categories.length);
  const profile = newProfile();
  assert.deepEqual(unlockAchievements(profile, stamp), []);
  profile.progress.mechanisms.bridge = stamp;
  assert.deepEqual(unlockAchievements(profile, stamp).map(x => x.id), ['touch-bridge']);
  profile.progress.mechanisms.lift = later;
  profile.progress.mechanisms.light = later;
  assert.deepEqual(unlockAchievements(profile, later).map(x => x.id), ['touch-lift', 'touch-light', 'mechanism-master']);
  for (const [index, id] of LEVEL_IDS.entries()) {
    assert.ok(recordRun(profile, run(index + 2, id, RULES[id].optimal, 14_000)));
    unlockAchievements(profile, later);
  }
  assert.equal(profile.achievements['touch-bridge'], stamp);
  assert.equal(profile.achievements['all-perfect'], later);
  assert.equal(profile.achievements['all-journey'], later);
  assert.deepEqual(unlockAchievements(profile, stamp), []);
  assert.deepEqual(summarize(profile), {
    completed: 20, total: 20, stars: 60, chapters: 4, chaptersTotal: 4, percent: 100, crystals: 0,
    earned: 18, totalPlayMs: 0, lastPlayedAt: null,
  });
});

test('import rejects duplicate IDs, invalid dates, skips, fabricated awards and malformed settings', () => {
  const profile = newProfile();
  profile.progress.totalPlayMs = 24000;
  recordRun(profile, run(1, 'first-light', 4, 6000));
  unlockAchievements(profile, stamp);
  const original = encodeProfile(profile);
  assert.deepEqual(importProfile(original).profile, profile);
  const mutations = [
    input => input.progress.runs.push({ ...input.progress.runs[0] }),
    input => { input.progress.runs[0].finishedAt = '2026-02-31T00:00:00.000Z'; },
    input => { input.progress.runs[0].levelId = 'ascent'; },
    input => { input.progress.runs[0].steps = 1; },
    input => { input.achievements['all-perfect'] = stamp; },
    input => { input.settings.masterVolume = 12; },
    input => { input.progress.lastLevelId = 'ascent'; },
    input => { input.progress.totalPlayMs = 1000; },
  ];
  for (const mutate of mutations) {
    const input = JSON.parse(original);
    mutate(input);
    assert.ok(importProfile(JSON.stringify(input)).error);
  }
  assert.ok(importProfile('null').error);
  assert.ok(importProfile('{"version":19}').error);
});

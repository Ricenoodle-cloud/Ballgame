const assert = require('node:assert/strict');
const { test } = require('node:test');
const { GameState } = require('../src/core/game-state.ts');
const { LEVEL_IDS, LEVELS, ORIGINAL_LEVEL_IDS } = require('../src/levels/index.ts');
const { connectedEdges, nextMechanismState, mechanismRejection, togglePlates } = require('../src/mechanisms/rules.ts');
const { traceLight } = require('../src/mechanisms/optics.ts');
const { nodePosition } = require('../src/mechanisms/visuals.ts');
const { CHAPTERS } = require('../src/levels/chapters.ts');
const { RULES } = require('../src/progression/ratings.ts');
const { recordRun } = require('../src/progression/records.ts');
const { unlockAchievements } = require('../src/progression/achievements.ts');
const { settleRewards } = require('../src/economy/rewards.ts');
const { newProfile, decodeProfile, encodeProfile } = require('../src/storage/profile.ts');
const routes = require('./expansion-routes.cjs');

function walk(game, node) {
  assert.ok(game.move(node), `node ${node} from ${game.player}: ${game.lastError}`);
  while (game.moving) game.arrive();
  assert.equal(game.player, node);
}

function operate(game, id) {
  const index = game.level.mechanisms.findIndex(device => device.id === id);
  assert.ok(game.rotate(index), id + ': ' + game.lastError);
  game.tick(2);
}

test('twenty stable IDs under four ordered chapters', () => {
  assert.equal(LEVELS.length, 20);
  assert.deepEqual(CHAPTERS.map(chapter => chapter.levelIds.length), [5, 5, 5, 5]);
  assert.equal(new Set(LEVEL_IDS).size, 20);
  assert.deepEqual(CHAPTERS.flatMap(chapter => chapter.levelIds), LEVEL_IDS);
});

test('reflection follows incoming ports, including chained and cyclic routes', () => {
  const level = LEVELS[11];
  assert.deepEqual(traceLight(level, [0, 1]).beams.map(beam => beam.to), ['m1']);
  assert.deepEqual(traceLight(level, [1, 1]).beams.map(beam => beam.to), ['m1', 'm2', 'r']);
  const sample = structuredClone(level);
  sample.mechanisms[0].states[1].rays[0].from = undefined;
  sample.mechanisms[1].states[1].rays[0] = { to: 'm1' };
  assert.equal(traceLight(sample, [1, 1]).beams.length, 3);
});

test('split beam activates two color receivers together', () => {
  const level = LEVELS[12];
  assert.deepEqual([...traceLight(level, [0]).lit], ['warm']);
  assert.deepEqual([...traceLight(level, [1]).lit], ['cool']);
  assert.deepEqual([...traceLight(level, [2]).lit], ['warm', 'cool']);
  assert.ok(connectedEdges(level, [2]).some(edge => edge.join() === 'a,b'));
  assert.ok(!connectedEdges(level, [0]).some(edge => edge.join() === 'a,b'));
});

test('filter rejects the wrong incident color and converts a permitted input', () => {
  const level = structuredClone(LEVELS[13]);
  assert.equal(traceLight(level, [1, 1, 1]).beams.at(-1).color, 'violet');
  level.optics.sources[2].color = 'gold';
  assert.ok(!traceLight(level, [1, 1, 1]).lit.has('violet'));
});

test('moving deck disconnects en route, carries player and auto-returns empty', () => {
  const game = new GameState(16);
  const [ferry] = game.level.mechanisms;
  walk(game, 'a');
  walk(game, 'p');
  const before = nodePosition(game.level, 'p', game);
  assert.ok(game.rotate(0));
  assert.ok(!game.edges().some(edge => edge.includes('p')));
  game.tick(.65);
  assert.equal(game.player, 'p');
  assert.notDeepEqual(nodePosition(game.level, 'p', game), before);
  game.tick(.65);
  game.tick(ferry.returnAfter + .01);
  assert.equal(game.states[0], 1, 'boarding suppresses the empty timeout');
  walk(game, 'c');
  game.tick(ferry.returnAfter + .01);
  assert.equal(game.rotating.automatic, true);
  game.tick(ferry.seconds);
  assert.equal(game.states[0], 0);
  operate(game, 'raft');
  assert.deepEqual(game.path('c', 'p'), ['c', 'p']);
  operate(game, 'm');
  assert.deepEqual(game.path('c', 'g'), ['c', 'g']);
  game.tick(ferry.returnAfter + .01);
  assert.equal(game.path('c', 'g'), null);
  assert.ok(traceLight(game.level, game.states).lit.has('r'), 'reflected light does not replace the docking requirement');
});

function safeReachability(level) {
  const identity = (node, states) => node + '|' + states.join(',');
  const queue = [];
  const entries = new Map();
  const incoming = new Map();
  const goals = [];
  function add(node, states, predecessor) {
    const id = identity(node, states);
    if (!entries.has(id)) {
      const entry = { id, node, states };
      entries.set(id, entry);
      queue.push(entry);
    }
    if (predecessor) {
      const parents = incoming.get(id) ?? [];
      parents.push(predecessor);
      incoming.set(id, parents);
    }
  }
  add(level.start, level.mechanisms.map(device => device.initial));
  for (const { id, node, states } of queue) {
    if (node === level.goal) { goals.push(id); continue; }
    for (const edge of connectedEdges(level, states)) {
      const target = edge[0] === node ? edge[1] : edge[1] === node ? edge[0] : null;
      if (!target) continue;
      const next = [...states];
      togglePlates(level, target, next);
      add(target, next, id);
    }
    level.mechanisms.forEach((device, i) => {
      if (!mechanismRejection(device, node)) {
        const next = [...states];
        next[i] = nextMechanismState(device, node, states[i]);
        add(node, next, id);
      }
      if (device.type === 'platform' && device.returnAfter && device.node !== node && states[i] !== device.initial) {
        const next = [...states];
        next[i] = device.initial;
        add(node, next, id);
      }
    });
  }
  const canFinish = new Set(goals);
  for (const goal of goals) {
    for (const id of incoming.get(goal) ?? []) {
      if (!canFinish.has(id)) { canFinish.add(id); goals.push(id); }
    }
  }
  assert.equal(canFinish.size, entries.size, 'every reachable state can return to a finish path');
  assert.ok(queue.some(entry => entry.node === level.crystal));
  return entries.size;
}

for (const [i, { path, steps }] of routes.entries()) {
  const index = i + 10;
  test(`new stage ${index + 1}: shortest route, safe states and crystal route`, t => {
    const game = new GameState(index);
    const id = LEVEL_IDS[index];
    assert.equal(game.solution().length, RULES[id].optimal);
    const states = safeReachability(game.level);
    let counted = 0;
    game.subscribe(event => {
      if (event.type === 'node-arrived' || event.type === 'mechanism-settled') counted++;
    });
    for (const action of path.split(' ')) {
      if (action.startsWith('@')) operate(game, action.slice(1));
      else walk(game, action);
    }
    assert.equal(game.complete, true);
    assert.equal(game.foundCrystal, true);
    assert.equal(counted, steps);
    t.diagnostic(`optimal ${RULES[id].optimal}; crystal route ${steps}; all ${states} reachable states have an exit`);
  });
}

test('sequential records, legacy awards, new rewards and crystals survive v5 round trip', () => {
  const profile = newProfile();
  const at = '2026-01-01T00:00:00.000Z';
  const finish = (id, index) => {
    const record = { id: String(index).padStart(32, '0'), levelId: id, steps: RULES[id].optimal, timeMs: 15000, finishedAt: at };
    assert.ok(recordRun(profile, record));
    profile.progress.totalPlayMs += record.timeMs;
  };
  assert.equal(recordRun(profile, { id: '1', levelId: 'mirror-face' }), false);
  ORIGINAL_LEVEL_IDS.forEach(finish);
  unlockAchievements(profile, at);
  assert.ok(profile.achievements['all-journey']);
  assert.ok(!profile.achievements['twenty-lights']);
  assert.ok(!profile.progress.levels['second-ray']);
  LEVEL_IDS.slice(10).forEach((id, index) => {
    finish(id, index + 10);
    profile.progress.crystals[id] = at;
  });
  assert.ok(unlockAchievements(profile, at).some(award => award.id === 'crystal-archive'));
  profile.currency = settleRewards(profile, at);
  assert.strictEqual(settleRewards(profile, at), profile.currency);
  assert.deepEqual(decodeProfile(encodeProfile(profile)).profile, profile);
  const invalid = JSON.parse(encodeProfile(profile));
  invalid.progress.crystals['first-light'] = at;
  assert.equal(decodeProfile(JSON.stringify(invalid)), null);
});

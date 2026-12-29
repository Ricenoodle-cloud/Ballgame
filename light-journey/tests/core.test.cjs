const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const vm = require('node:vm');
const { readOriginal } = require('./local-game.cjs');
const levels = require('./levels.snapshot.json');
const solutions = require('./solutions.cjs');

const source = readOriginal().match(/<script id="core">([\s\S]*?)<\/script>/);
assert.ok(source, 'The original game must expose its core script');
const context = { module: { exports: {} } };
vm.runInNewContext(source[1], context, { filename: 'Light-Journey.html#core' });
const implementations = {
  original: context.module.exports,
  modular: {
    ...require('../src/levels/index.ts'),
    ...require('../src/core/game-state.ts'),
  },
};
for (const [name, { LEVELS, GameState }] of Object.entries(implementations)) {
describe(name, () => {
  const plain = (value) => JSON.parse(JSON.stringify(value));

  function walk(game, destination) {
    assert.ok(game.move(destination), `Move to ${destination}: ${game.lastError}`);
    for (let remaining = Object.keys(game.level.nodes).length * 2; game.moving; remaining--) {
      assert.ok(remaining > 0, 'Walking must settle within the path bound');
      game.arrive();
    }
    assert.equal(game.player, destination);
  }

  function rotate(game, id) {
    const index = game.level.mechanisms.findIndex((mechanism) => mechanism.id === id);
    const initial = game.states[index];
    assert.ok(game.rotate(index), `Use mechanism ${id}: ${game.lastError}`);
    game.tick(0.49);
    assert.equal(game.states[index], initial, 'Edges must stay in their original state during animation');
    assert.ok(game.rotating);
    game.tick(0.01);
    assert.equal(game.rotating, null);
    assert.notEqual(game.states[index], initial);
  }

  function hasEdge(game, a, b) {
    return game.edges().some(([from, to]) => (from === a && to === b) || (from === b && to === a));
  }

  test('preserves the ten names, poems, coordinates, edges, initial states and goals', () => {
    assert.deepEqual(plain(LEVELS.slice(0, 10)), levels);
    assert.equal(LEVELS.length, name === 'original' ? solutions.length : 20);
  });

  for (const [index, level] of levels.entries()) {
    test(`level ${index + 1} ${level.name}: replays a known solution and advances at the original threshold`, () => {
      const game = new GameState(index);
      assert.ok(game.solution(), 'The original solver must find a solution');
      for (const action of solutions[index]) {
        if (action.startsWith('@')) rotate(game, action.slice(1));
        else walk(game, action);
      }
      assert.equal(game.complete, true);
      assert.equal(game.advance(), false);
      game.tick(1.69);
      assert.equal(game.advance(), false);
      game.tick(0.02);
      assert.equal(game.advance(), true);
      if (name === 'original' && index === levels.length - 1) {
        assert.equal(game.finished, true);
        assert.equal(game.advance(), false);
      } else {
        assert.equal(game.index, index + 1);
        assert.equal(game.player, 's');
        assert.equal(game.complete, false);
      }
    });
  }

  test('movement uses a reachable route, rejects invalid targets and serializes actions', () => {
    const game = new GameState(1);
    assert.equal(game.move('missing'), false);
    assert.equal(game.lastError, 'void');
    assert.equal(game.move('g'), false);
    assert.equal(game.lastError, 'blocked');
    assert.ok(game.move('a'));
    assert.equal(game.rotate(0), false);
    assert.equal(game.lastError, 'busy');
    game.arrive();
    rotate(game, 'r');
    assert.deepEqual(plain(game.path('a', 'g')), ['a', 'h', 'b', 'g']);
    assert.deepEqual(plain(game.path('g', 'a')), ['g', 'b', 'h', 'a']);
    assert.ok(game.move('g'));
    assert.equal(game.move('s'), false);
    while (game.moving) game.arrive();
    assert.equal(game.complete, true);
  });

  test('a bridge cannot move under the player and reset restores its original state', () => {
    const game = new GameState(2);
    walk(game, 'h');
    assert.equal(game.rotate(0), false);
    assert.equal(game.lastError, 'occupied');
    walk(game, 'a');
    rotate(game, 'r');
    assert.equal(hasEdge(game, 'h', 'b'), true);
    assert.equal(hasEdge(game, 'h', 'd'), false);
    game.reset();
    assert.equal(game.player, 's');
    assert.deepEqual(plain(game.states), [0]);
    assert.deepEqual([...game.visited], ['s']);
  });

  test('lift swaps landings and carries the logical player node', () => {
    const game = new GameState(3);
    walk(game, 'u');
    assert.equal(game.move('b'), false);
    assert.equal(hasEdge(game, 'a', 'u'), true);
    rotate(game, 'u');
    assert.equal(game.player, 'u');
    assert.equal(hasEdge(game, 'a', 'u'), false);
    assert.equal(hasEdge(game, 'u', 'b'), true);
    rotate(game, 'u');
    assert.equal(hasEdge(game, 'u', 'b'), false);
  });

  test('a plate toggles on reentry, preserves its collected marker, and resets', () => {
    const game = new GameState(4);
    assert.equal(game.rotate(0), false);
    assert.equal(game.lastError, 'plate');
    walk(game, 'p');
    assert.equal(hasEdge(game, 'b', 'c'), true);
    walk(game, 'a');
    walk(game, 'p');
    assert.equal(hasEdge(game, 'b', 'c'), false);
    assert.deepEqual([...game.collected], ['p']);
    game.reset();
    assert.equal(game.collected.size, 0);
    assert.equal(hasEdge(game, 'b', 'c'), false);
  });

  test('a route is recalculated and stops when passing a plate closes its only exit', () => {
    const game = new GameState(4);
    // A small graph with the same plate and gate rules, arranged across one route.
    game.level = {
      ...game.level,
      edges: [['s', 'p'], ['p', 'b'], ['c', 'g']],
    };
    game.states[0] = 1;
    assert.ok(game.move('g'));
    assert.deepEqual(plain(game.route), ['p', 'b', 'c', 'g']);
    assert.deepEqual(plain(game.arrive()), [0]);
    assert.equal(game.player, 'p');
    assert.equal(game.moving, false);
    assert.equal(game.complete, false);
  });

  test('level 7 requires both the open plate and the low lift; level 8 requires both plates', () => {
    const lift = new GameState(6);
    assert.equal(hasEdge(lift, 'a', 'u'), false);
    walk(lift, 'p');
    assert.equal(hasEdge(lift, 'a', 'u'), true);
    walk(lift, 'u');
    rotate(lift, 'u');
    assert.equal(hasEdge(lift, 'a', 'u'), false);

    const dual = new GameState(7);
    assert.equal(hasEdge(dual, 'b', 'g'), false);
    walk(dual, 'p');
    assert.equal(hasEdge(dual, 'b', 'g'), false);
    walk(dual, 'e');
    assert.equal(hasEdge(dual, 'b', 'g'), true);
    walk(dual, 'd');
    walk(dual, 'e');
    assert.equal(hasEdge(dual, 'b', 'g'), false);
  });

  test('level 9 gates bridge connectivity and level 10 gates the last static edge', () => {
    const combined = new GameState(8);
    rotate(combined, 't');
    assert.equal(hasEdge(combined, 'j', 'g'), false);
    rotate(combined, 't');
    assert.equal(hasEdge(combined, 'j', 'q'), true);
    assert.equal(hasEdge(new GameState(9), 'v', 'g'), false);
    const final = new GameState(9);
    for (const action of solutions[9].slice(0, -4)) {
      if (action.startsWith('@')) rotate(final, action.slice(1));
      else walk(final, action);
    }
    assert.equal(hasEdge(final, 'v', 'g'), true);
  });
});
}

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Session } = require('../src/core/session.ts');

test('pause freezes an active mechanism and active play time', () => {
  const session = new Session(1, { veil() {}, finish() {} });
  assert.ok(session.game.rotate(0));
  session.tick(.2, .35);
  session.setPaused(true);
  session.tick(.4, 2);
  session.finishFrame(.4);
  assert.equal(session.game.rotating.elapsed, .2);
  assert.equal(session.game.states[0], 0);
  assert.equal(session.elapsed, .35);
  session.setPaused(false);
  session.tick(.3, .5);
  assert.equal(session.game.states[0], 1);
  assert.equal(session.elapsed, .85);
});

test('completion waits for the next command, and pause freezes its transition', () => {
  const notices = [];
  const session = new Session(0, {
    veil: visible => notices.push(['veil', visible]),
    finish: seconds => notices.push(['finish', seconds]),
  });
  assert.equal(session.next(), false);
  assert.ok(session.game.move('g'));
  session.tick(.03, .7);
  while (session.game.moving) session.game.arrive();
  session.tick(1.9, 3);
  session.finishFrame(.05);
  assert.deepEqual(notices, [['finish', .7]]);
  assert.equal(session.game.index, 0);
  assert.ok(session.paused);
  assert.ok(session.next());
  session.setPaused(true);
  session.finishFrame(1);
  assert.equal(session.game.index, 0);
  session.setPaused(false);
  session.finishFrame(.5);
  assert.equal(session.game.index, 1);
  assert.equal(session.elapsed, 0);
  assert.deepEqual(notices, [['finish', .7], ['veil', true], ['veil', false]]);
});

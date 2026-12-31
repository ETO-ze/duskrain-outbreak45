import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Drill, STEP} from '../src/scripts/toy/drill/sim.mjs';
import {awardRound} from '../src/scripts/toy/drill/bio-kit.mjs';
import {startMatch, closeRound, nextRound} from '../src/scripts/toy/drill/rounds.mjs';
import * as terminal from '../src/scripts/toy/drill/port-zone.mjs';
import {siegeMotion} from '../src/scripts/toy/drill/siege-motion.mjs';
import * as squad from '../src/scripts/toy/drill/squad-play.mjs';

// Deterministic simulation. These tests run without a renderer or map downloads.
function game(options) {
  return new Drill('siege', options, () => {}, () => 0.4);
}

test('eight seconds of preparation, then two carriers among twelve players', () => {
  const g = game({role: 'human', rule: 'classic'});
  assert.equal(g.bots.length, 11);
  for (let frame = 1; frame < 8 / STEP; frame++) g.tick();
  assert.equal(g.bio.phase, 'prep');
  assert.equal(g.bio.infected, 0);
  g.tick();
  assert.equal(g.bio.phase, 'active');
  assert.equal(g.p.infected, false);
  assert.equal(g.bots.filter(b => b.mother && b.infected).length, 2);
  assert.equal(g.bio.humans, 10);
  assert.equal(g.bio.ultimate, null);
});

test('the final 45 seconds unlock a survivor hero or a single carrier promotion', () => {
  // Reuse the built-in spawn points with the extra-map rules, without loading a scene.
  const zone = {...terminal, extra: true, motion: siegeMotion, squad, assignPosts() {}};
  for (const [role, rule] of [['human', 'hero'], ['mother', 'evolution']]) {
    const g = game({role, rule, zone});
    g.bio.awaken();
    assert.equal(g.p.mother, role === 'mother');
    const u = g.bio.ultimate;
    g.bio.clock = 45 + STEP;
    assert.equal(u.start(), false);
    assert.equal(u.use(), false);
    g.bio.clock = 45;
    assert.equal(u.start(), true);
    assert.equal(u.start(), false);
    assert.equal(u.use(), true);
    if (role === 'human') {
      assert.equal(u.transform(g.p, 'blade'), true);
      assert.equal(u.transform(g.p, 'cannon'), false);
      assert.equal(g.p.fighter.mode, 'blade');
    } else {
      assert.equal(g.p.apex, true);
      const hp = g.p.max;
      assert.equal(u.use(), false);
      assert.equal(g.p.max, hp);
    }
  }
});

test('every win sequence ends at seven points or a 6–6 draw without double scoring', () => {
  const g = {stats: {kills: 2}, bio: {mutations: 1, impact: 10}};
  for (let outcomes = 0; outcomes < 2 ** 12; outcomes++) {
    const m = startMatch();
    let played = 0;
    do {
      assert.equal(m.round, played + 1);
      const reason = outcomes & (1 << played) ? 'spread' : played % 2 ? 'held' : 'cleared';
      assert.equal(closeRound(m, reason, g), true);
      assert.equal(closeRound(m, reason, g), false);
      played++;
      assert.equal(m.human + m.infected, played);
      assert.ok(played <= 12);
    } while (nextRound(m));
    if (m.result === 'draw') assert.deepEqual([m.human, m.infected], [6, 6]);
    else assert.equal(m[m.result], 7);
    assert.equal(m.kills, 2 * played);
  }
});

test('XP is awarded once and carried into the following round with the score', () => {
  const g = game({role: 'human', rule: 'classic'});
  g.bio.awaken();
  g.end('held');
  const {record, win} = awardRound(g.profile, g);
  assert.equal(win, true);
  assert.ok(record.xp > 0);
  g.end('spread');
  assert.equal(awardRound(record, g), null);
  assert.equal(g.advance(record), true);
  assert.equal(g.profile.xp, record.xp);
  assert.deepEqual([g.match.round, g.match.human, g.match.infected], [2, 1, 0]);
  assert.equal(g.bio.phase, 'prep');
});

function defender(i, x) {
  return {i, x, y: 0, z: 0, hp: 100, grounded: true, post: {held: true}, cool: 0, look: 0};
}

test('bots report a last known position, delegate one helper and forget stale sightings', () => {
  const scout = defender(1, 0), near = defender(2, 2), far = defender(3, 7);
  const outside = defender(4, 14);
  const bio = {g: {elapsed: 10, bots: [scout, near, far, outside]}};
  const enemy = {x: 9, y: 0, z: 0, hp: 100, infected: true, veil: 1};
  squad.report(bio, scout, enemy);
  assert.equal(near.contact, undefined);
  enemy.veil = 0;
  squad.report(bio, scout, enemy);
  assert.equal(near.contact.wing, near.i);
  assert.equal(far.contact.wing, near.i);
  assert.equal(outside.contact, undefined);
  enemy.x = -9;
  squad.watch(near, null, 10.1, STEP, 0);
  assert.ok(near.look < 0, 'turn toward the reported corner, not the hidden enemy');
  assert.ok(!near.aimAt);
  squad.watch(near, null, 12, 0.25, 0);
  assert.ok(Math.abs(near.look) < 1e-10);
});

test('defenders stagger reloads and mutants avoid heavy strikes at retreating targets', () => {
  const b = defender(1, 0), mate = defender(2, 2);
  const bio = {g: {bots: [b, mate]}, zone: {sight: () => true}};
  b.magazine = 8;
  mate.cool = 1;
  assert.equal(squad.canTopUp(bio, b), false);
  b.magazine = 2;
  assert.equal(squad.canTopUp(bio, b), true);
  const carrier = {...b, infected: true};
  assert.equal(squad.heavyInReach(carrier, {...mate, vx: 0, vz: 0}, 2), true);
  assert.equal(squad.heavyInReach(carrier, {...mate, vx: 5, vz: 0}, 2), false);
});

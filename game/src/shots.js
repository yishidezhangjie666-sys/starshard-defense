// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (look ahead
// each way the ship could move, keep clear of bullets and shard-ships, sit under the lowest
// enemy so the auto-guns hit it), so the frame is what a short game really looks like and the
// same seed always gives the same frame. The end scene plays well first, then flies
// recklessly at the enemy, as a careless player would — the game over that follows is real.
import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const BATTLE_SECONDS = 42;
const END_GOOD_SECONDS = 18;
const END_LIMIT_SECONDS = 180;
/**
 * How far ahead, in seconds, the autopilot checks each way it could move: the play scene's
 * pilot looks well ahead and keeps all its ships; the end scene's good phase looks less far.
 */
const HORIZON_PLAY = 0.7;
const HORIZON_BATTLE = 0.45;
const HORIZON_END = 0.4;
const SAMPLE = 1 / 30;
const DIRECTIONS = [0, -1, 1];
/** Extra room, each side, it keeps between the ship and a threat. */
const MARGIN = 12;

/** Seconds until moving in `direction` (-1, 0, 1) runs the ship into something; Infinity if never. */
function timeToHit(state, direction, horizon) {
  const player = state.player;
  const px = player.x;
  const py = player.y;
  const pw = player.width;
  const ph = player.height;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - pw, Math.max(0, px + direction * PLAYER.speed * t));
    for (let i = 0; i < state.ebullets.length; i += 1) {
      const b = state.ebullets[i];
      if (!b.active) continue;
      const bx = b.x + b.vx * t;
      const by = b.y + b.vy * t;
      const nx = Math.max(x, Math.min(bx, x + pw));
      const ny = Math.max(py, Math.min(by, py + ph));
      const dx = bx - nx;
      const dy = by - ny;
      if (dx * dx + dy * dy < (b.radius + MARGIN) * (b.radius + MARGIN)) return t;
    }
    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i];
      if (!e.active) continue;
      const ey = e.y + (e.diving ? 430 : e.speed) * t;
      if (ey + e.radius > py && ey - e.radius < py + ph && e.x + e.radius > x - MARGIN && e.x - e.radius < x + pw + MARGIN) return t;
    }
  }
  return Infinity;
}

/** Of the safe ways to move, the one toward the lowest enemy (or the centre); else the one hit last. */
function autopilot(state, horizon) {
  const player = state.player;
  let target = null;
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    if (e.active && (target === null || e.y > target.y)) target = e;
  }
  const aim = target === null ? FIELD.width / 2 : target.x;
  const centre = player.x + player.width / 2;
  const wanted = aim > centre + 10 ? 1 : aim < centre - 10 ? -1 : 0;
  let best = wanted;
  let bestTime = timeToHit(state, wanted, horizon);
  for (let i = 0; i < DIRECTIONS.length && bestTime !== Infinity; i += 1) {
    const time = timeToHit(state, DIRECTIONS[i], horizon);
    if (time > bestTime) {
      bestTime = time;
      best = DIRECTIONS[i];
    }
  }
  return best;
}

/**
 * Set `world` to the named scene (start, play, battle or end; any other name is start) and
 * return the screen to draw over it and the best score to show. Battle plays longer with a
 * middling pilot, so more shard-ships survive and more red orbs are in the air: the densest
 * frame.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'battle' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { dir: 0, targetX: null }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'battle') {
    for (let i = 0; i < BATTLE_SECONDS / STEP; i += 1) {
      if (world.step(STEP, { dir: autopilot(world.state, HORIZON_BATTLE), targetX: null }, false) & EVENT_OVER) break;
    }
    const over = world.state.lives === 0;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      if (world.step(STEP, { dir: autopilot(world.state, HORIZON_PLAY), targetX: null }, false) & EVENT_OVER) break;
    }
    const over = world.state.lives === 0;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  // End: play well for a while to build a score, then fly recklessly — straight at the
  // lowest enemy, never dodging — until the ship is lost. The auto-guns guard the column
  // above a ship that stands still, so standing still alone does not end the game.
  for (let i = 0; i < END_GOOD_SECONDS / STEP; i += 1) {
    if (world.step(STEP, { dir: autopilot(world.state, HORIZON_END), targetX: null }, false) & EVENT_OVER) break;
  }
  if (world.state.lives > 0) {
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      if (world.step(STEP, { dir: reckless(world.state), targetX: null }, false) & EVENT_OVER) break;
    }
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}

/** Steer flat-out at the lowest enemy: the fastest way a careless pilot loses a ship. */
function reckless(state) {
  let target = null;
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    if (e.active && (target === null || e.y > target.y)) target = e;
  }
  if (target === null) return 0;
  const centre = state.player.x + state.player.width / 2;
  return target.x > centre + 6 ? 1 : target.x < centre - 6 ? -1 : 0;
}

// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from a
// fresh world for a fixed number of steps, steered by a simple autopilot (look ahead each way the
// ship could move, keep clear of rocks, drones and their bullets, chase the nearest star when
// that is safe), so the frame is what a short game really looks like and the same seed always
// gives the same frame.
import { FIELD, PLAYER, STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_OVER, KIND_ASTEROID, KIND_DRONE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;
/**
 * How far ahead, in seconds, the autopilot checks each way it could move: the play scene's pilot
 * looks well ahead and keeps all its lives; the end scene's looks only a moment ahead and often
 * wanders, so it is caught out once the waves speed up, as a hurried player is.
 */
const HORIZON_PLAY = 0.8;
const HORIZON_END = 0.2;
const SAMPLE = 1 / 30;
const MARGIN = 8;
const CANDIDATES = [
  [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/** Where an enemy will be in `t` seconds, by its own motion. */
function enemyAt(e, elapsed, t) {
  if (e.kind === KIND_DRONE) {
    return {
      x: e.baseX + Math.sin((elapsed + t) * e.wobbleFreq + e.phase) * e.wobbleAmp,
      y: e.y + e.vy * t,
      radius: e.radius,
    };
  }
  return { x: e.x + e.vx * t, y: e.y + e.vy * t, radius: e.radius };
}

/** Seconds until steering in `direction` runs the ship into something; Infinity when it never does. */
function timeToHit(state, direction, horizon) {
  const player = state.player;
  const dx = direction[0] * PLAYER.speed;
  const dy = direction[1] * PLAYER.speed;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - player.radius, Math.max(player.radius, player.x + dx * t));
    const y = Math.min(FIELD.height - player.radius, Math.max(player.radius, player.y + dy * t));
    for (const e of state.enemies) {
      if (!e.active) continue;
      const at = enemyAt(e, state.elapsed, t);
      const ddx = at.x - x;
      const ddy = at.y - y;
      const r = at.radius + player.radius + MARGIN;
      if (ddx * ddx + ddy * ddy < r * r) return t;
    }
    for (const b of state.bullets) {
      if (!b.active || b.friendly) continue;
      const bx = b.x + b.vx * t;
      const by = b.y + b.vy * t;
      const ddx = bx - x;
      const ddy = by - y;
      const r = b.radius + player.radius + MARGIN;
      if (ddx * ddx + ddy * ddy < r * r) return t;
    }
  }
  return Infinity;
}

/**
 * Where the autopilot wants to be: the nearest star or power-up, or — when no pickup is close —
 * lined up under the nearest enemy above the ship, so its own fire can reach it. Else a holding
 * point low in the field.
 */
function targetPoint(state) {
  let best = null;
  let bestD = Infinity;
  const player = state.player;
  for (const s of state.stars) {
    if (!s.active) continue;
    const d = (s.x - player.x) ** 2 + (s.y - player.y) ** 2;
    if (d < bestD) { bestD = d; best = s; }
  }
  for (const p of state.powerups) {
    if (!p.active) continue;
    const d = (p.x - player.x) ** 2 + (p.y - player.y) ** 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best && bestD < 150 * 150) return { x: best.x, y: best.y };
  let prey = null;
  let preyDx = Infinity;
  for (const e of state.enemies) {
    if (!e.active || e.y > player.y - 100) continue;
    const dx = Math.abs(e.x - player.x);
    if (dx < preyDx) { preyDx = dx; prey = e; }
  }
  if (prey) return { x: prey.x, y: player.y };
  if (best) return { x: best.x, y: best.y };
  return { x: FIELD.width / 2, y: FIELD.height - 220 };
}

/**
 * Of the ways to move, the one that is hit last; among the safe ones, the one that ends nearest
 * the target. `wander` (the end scene) sometimes picks a way at random instead.
 */
function autopilot(state, horizon, wander, random) {
  if (wander && random() < 0.45) {
    return CANDIDATES[Math.floor(random() * CANDIDATES.length)];
  }
  const target = targetPoint(state);
  let best = CANDIDATES[0];
  let bestScore = -Infinity;
  for (const candidate of CANDIDATES) {
    const hit = timeToHit(state, candidate, horizon);
    const endX = Math.min(FIELD.width - state.player.radius, Math.max(state.player.radius, state.player.x + candidate[0] * PLAYER.speed * horizon));
    const endY = Math.min(FIELD.height - state.player.radius, Math.max(state.player.radius, state.player.y + candidate[1] * PLAYER.speed * horizon));
    const dist = Math.hypot(target.x - endX, target.y - endY);
    const score = hit === Infinity ? 1000 - dist : hit;
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world, seed = 1) {
  const jitter = createRandom((seed ^ 0x9e3779b9) >>> 0);
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { dx: 0, dy: 0 }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const horizon = name === 'end' ? HORIZON_END : HORIZON_PLAY;
  const wander = name === 'end';
  for (let i = 0; i < limit / STEP; i += 1) {
    const direction = autopilot(world.state, horizon, wander, jitter);
    if (world.step(STEP, { dx: direction[0], dy: direction[1] }, false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}

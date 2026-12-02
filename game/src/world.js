// The game's rules and state, with no drawing and no browser in it: the ship, its bullets, the
// asteroids and drones, the stars and power-ups, the waves, the combo and the score. step()
// advances one fixed step and returns what happened as bit flags, so the caller can react without
// the world knowing about screens or sound. Nothing here allocates after createWorld returns.
import { ASTEROID, BULLET, COMBO, DRONE, FIELD, LIVES, PLAYER, POOL, POWERUP, STAR, WAVE } from './config.js';

export const KIND_ASTEROID = 0;
export const KIND_DRONE = 1;

export const KIND_SHIELD = 0;
export const KIND_RAPID = 1;
export const KIND_MAGNET = 2;

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_PICKUP = 4;
export const EVENT_POWERUP = 8;
export const EVENT_WAVE = 16;
export const EVENT_OVER = 32;
export const EVENT_NEARMISS = 64;
export const EVENT_SHOOT = 128;

const TWO_PI = Math.PI * 2;

function circleHit(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const r = a.radius + b.radius;
  return dx * dx + dy * dy < r * r;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height - 110, vx: 0, vy: 0, radius: PLAYER.radius,
    invulnerable: 0, shield: false, rapidTimer: 0, magnetTimer: 0, fireTimer: 0, tilt: 0, flame: 0,
  };
  const bullets = [];
  for (let i = 0; i < POOL.bullets; i += 1) bullets.push({ active: false, friendly: true, x: 0, y: 0, vx: 0, vy: 0, radius: BULLET.radius });
  const enemies = [];
  for (let i = 0; i < POOL.enemies; i += 1) {
    enemies.push({
      active: false, kind: KIND_ASTEROID, x: 0, y: 0, vx: 0, vy: 0, radius: 20, hp: 1,
      rot: 0, rotSpeed: 0, verts: null, fireTimer: 0, baseX: 0, phase: 0, wobbleAmp: 0,
      wobbleFreq: 0, nearMissed: false, points: ASTEROID.points,
    });
  }
  const stars = [];
  for (let i = 0; i < POOL.stars; i += 1) stars.push({ active: false, x: 0, y: 0, vy: 0, radius: STAR.radius, spin: 0 });
  const powerups = [];
  for (let i = 0; i < POOL.powerups; i += 1) powerups.push({ active: false, kind: KIND_SHIELD, x: 0, y: 0, vy: 0, radius: POWERUP.radius, spin: 0 });
  const particles = [];
  for (let i = 0; i < POOL.particles; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff' });
  const floaters = [];
  for (let i = 0; i < POOL.floaters; i += 1) floaters.push({ active: false, x: 0, y: 0, text: '', life: 0, maxLife: 1, color: '#ffffff' });
  const starfield = [];
  for (let i = 0; i < POOL.starfield; i += 1) {
    starfield.push({ x: 0, y: 0, layer: 0, size: 1, twinkle: 0 });
  }

  const state = {
    player, bullets, enemies, stars, powerups, particles, floaters, starfield,
    score: 0, combo: 0, comboTimer: 0, multiplier: 1, lives: LIVES, wave: 1,
    waveState: 'banner', waveTimer: WAVE.bannerSeconds, spawned: 0, quota: 0,
    spawnTimer: 0, starTimer: STAR.spawnInterval, elapsed: 0, shake: 0,
    banner: '', bannerTimer: 0, kills: 0,
  };

  function waveQuota(wave) {
    return WAVE.baseQuota + WAVE.quotaPerWave * wave;
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height - 110;
    player.vx = 0;
    player.vy = 0;
    player.invulnerable = 0;
    player.shield = false;
    player.rapidTimer = 0;
    player.magnetTimer = 0;
    player.fireTimer = 0;
    player.tilt = 0;
    for (const b of bullets) b.active = false;
    for (const e of enemies) e.active = false;
    for (const s of stars) s.active = false;
    for (const p of powerups) p.active = false;
    for (const p of particles) p.active = false;
    for (const f of floaters) f.active = false;
    for (let i = 0; i < starfield.length; i += 1) {
      const s = starfield[i];
      s.x = random() * FIELD.width;
      s.y = random() * FIELD.height;
      s.layer = i % 3;
      s.size = s.layer === 0 ? 1 : s.layer === 1 ? 1.6 : 2.4;
      s.twinkle = random() * TWO_PI;
    }
    state.score = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.lives = LIVES;
    state.wave = 1;
    state.waveState = 'banner';
    state.waveTimer = WAVE.bannerSeconds;
    state.spawned = 0;
    state.quota = waveQuota(1);
    state.spawnTimer = 0;
    state.starTimer = STAR.spawnInterval;
    state.elapsed = 0;
    state.shake = 0;
    state.banner = 'WAVE 1';
    state.bannerTimer = WAVE.bannerSeconds;
    state.kills = 0;
  }

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function addFloater(x, y, text, color) {
    const f = free(floaters);
    if (f === null) return;
    f.active = true;
    f.x = Math.min(FIELD.width - 60, Math.max(60, x));
    f.y = y;
    f.text = text;
    f.life = 1.1;
    f.maxLife = 1.1;
    f.color = color;
  }

  function burst(x, y, color, count, speed) {
    let made = 0;
    for (let i = 0; i < particles.length && made < count; i += 1) {
      const p = particles[i];
      if (p.active) continue;
      const angle = random() * TWO_PI;
      const v = speed * (0.3 + random() * 0.7);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v;
      p.maxLife = 0.4 + random() * 0.5;
      p.life = p.maxLife;
      p.size = 1.5 + random() * 2.5;
      p.color = color;
      made += 1;
    }
  }

  /** One scoring action inside the combo window raises the combo and the multiplier. */
  function addCombo() {
    state.combo += 1;
    state.comboTimer = COMBO.windowSeconds;
    state.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.combo / COMBO.actionsPerMultiplier));
  }

  function award(points, x, y, label) {
    const gained = points * state.multiplier;
    state.score += gained;
    if (label) addFloater(x, y, `${label} +${gained}`, '#ffd60a');
    return gained;
  }

  function spawnAsteroid() {
    const e = free(enemies);
    if (e === null) return;
    const radius = ASTEROID.minRadius + random() * (ASTEROID.maxRadius - ASTEROID.minRadius);
    e.active = true;
    e.kind = KIND_ASTEROID;
    e.radius = radius;
    e.hp = radius > 32 ? 3 : radius > 22 ? 2 : 1;
    e.x = radius + random() * (FIELD.width - radius * 2);
    e.y = -radius;
    e.vx = (random() - 0.5) * ASTEROID.drift;
    e.vy = ASTEROID.baseSpeed + ASTEROID.speedPerWave * (state.wave - 1) + random() * 40;
    e.rot = random() * TWO_PI;
    e.rotSpeed = (random() - 0.5) * 2 * ASTEROID.spinMax;
    e.nearMissed = false;
    e.points = ASTEROID.points;
    if (e.verts === null) e.verts = [];
    e.verts.length = 0;
    const points = 9;
    for (let i = 0; i < points; i += 1) e.verts.push(0.72 + random() * 0.36);
  }

  function spawnDrone() {
    const e = free(enemies);
    if (e === null) return;
    e.active = true;
    e.kind = KIND_DRONE;
    e.radius = DRONE.radius;
    e.hp = 2;
    e.x = DRONE.radius + random() * (FIELD.width - DRONE.radius * 2);
    e.baseX = e.x;
    e.y = -DRONE.radius;
    e.vx = 0;
    e.vy = DRONE.baseSpeed + DRONE.speedPerWave * (state.wave - 1) + random() * 30;
    e.rot = 0;
    e.rotSpeed = 0;
    e.fireTimer = 1 + random() * 1.5;
    e.phase = random() * TWO_PI;
    e.wobbleAmp = 30 + random() * DRONE.wobbleAmp;
    e.wobbleFreq = DRONE.wobbleFreq * (0.8 + random() * 0.4);
    e.nearMissed = false;
    e.points = DRONE.points;
  }

  function spawnStar() {
    const s = free(stars);
    if (s === null) return;
    s.active = true;
    s.x = STAR.radius + random() * (FIELD.width - STAR.radius * 2);
    s.y = -STAR.radius;
    s.vy = STAR.fallSpeed + random() * STAR.fallJitter;
    s.spin = random() * TWO_PI;
  }

  function spawnPowerup(x, y) {
    const p = free(powerups);
    if (p === null) return;
    p.active = true;
    p.kind = Math.floor(random() * 3);
    p.x = Math.min(FIELD.width - p.radius, Math.max(p.radius, x));
    p.y = y;
    p.vy = POWERUP.fallSpeed;
    p.spin = random() * TWO_PI;
  }

  function firePlayerBullet() {
    const b = free(bullets);
    if (b === null) return false;
    b.active = true;
    b.friendly = true;
    b.x = player.x;
    b.y = player.y - player.radius - 6;
    b.vx = 0;
    b.vy = -PLAYER.bulletSpeed;
    b.radius = BULLET.radius;
    return true;
  }

  function fireDroneBullet(e) {
    const b = free(bullets);
    if (b === null) return;
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const len = Math.hypot(dx, dy) || 1;
    b.active = true;
    b.friendly = false;
    b.x = e.x;
    b.y = e.y + e.radius;
    b.vx = (dx / len) * BULLET.enemySpeed;
    b.vy = (dy / len) * BULLET.enemySpeed;
    b.radius = BULLET.enemyRadius;
  }

  // `scored` is false when the ship rams the enemy: it blows up, but ramming pays nothing.
  function destroyEnemy(e, events, scored = true) {
    e.active = false;
    state.kills += 1;
    burst(e.x, e.y, e.kind === KIND_DRONE ? '#ff2e88' : '#ff9f43', e.kind === KIND_DRONE ? 22 : 16, 260);
    if (!scored) return events | EVENT_KILL;
    addCombo();
    award(e.points, e.x, e.y, e.kind === KIND_DRONE ? 'DRONE' : 'ROCK');
    if (random() < POWERUP.dropChance) spawnPowerup(e.x, e.y);
    return events | EVENT_KILL;
  }

  function damagePlayer(events) {
    if (player.shield) {
      player.shield = false;
      player.invulnerable = 1.0;
      burst(player.x, player.y, '#00e5ff', 18, 300);
      addFloater(player.x, player.y - 30, 'SHIELD DOWN', '#00e5ff');
      state.shake = Math.max(state.shake, 8);
      return events | EVENT_HIT;
    }
    state.lives -= 1;
    state.combo = 0;
    state.multiplier = 1;
    state.comboTimer = 0;
    player.invulnerable = PLAYER.invulnerable;
    burst(player.x, player.y, '#00f0ff', 30, 340);
    burst(player.x, player.y, '#ff5c8a', 18, 240);
    state.shake = 16;
    events |= EVENT_HIT;
    if (state.lives <= 0) events |= EVENT_OVER;
    return events;
  }

  function spawnInterval() {
    return Math.max(WAVE.minSpawnInterval, WAVE.spawnInterval - WAVE.spawnPerWave * (state.wave - 1));
  }

  function startWave(wave) {
    state.wave = wave;
    state.waveState = 'banner';
    state.waveTimer = WAVE.bannerSeconds;
    state.spawned = 0;
    state.quota = waveQuota(wave);
    state.spawnTimer = 0.4;
    state.banner = `WAVE ${wave}`;
    state.bannerTimer = WAVE.bannerSeconds;
  }

  /**
   * One fixed step. `control` is { dx, dy } in -1..1 (keys, or steering toward the pointer).
   * With `harmless` set (the title screen's backdrop) rocks and stars drift but nothing fires,
   * scores or touches the player.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;

    for (const s of starfield) {
      s.y += (10 + s.layer * 22) * dt;
      if (s.y > FIELD.height + 2) {
        s.y = -2;
        s.x = random() * FIELD.width;
      }
    }

    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.rapidTimer > 0) player.rapidTimer = Math.max(0, player.rapidTimer - dt);
    if (player.magnetTimer > 0) player.magnetTimer = Math.max(0, player.magnetTimer - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 34);

    // The ship steers toward its target velocity and leans into the turn.
    const tx = (control.dx || 0) * PLAYER.speed;
    const ty = (control.dy || 0) * PLAYER.speed;
    const k = Math.min(1, dt * 12);
    player.vx += (tx - player.vx) * k;
    player.vy += (ty - player.vy) * k;
    player.x = Math.min(FIELD.width - player.radius, Math.max(player.radius, player.x + player.vx * dt));
    player.y = Math.min(FIELD.height - player.radius, Math.max(player.radius, player.y + player.vy * dt));
    player.tilt = Math.max(-0.35, Math.min(0.35, player.vx / PLAYER.speed * 0.35));
    player.flame = 0.6 + 0.4 * Math.sin(state.elapsed * 40);

    // Stars fall all the time; a magnetised ship pulls the near ones in.
    state.starTimer -= dt;
    if (state.starTimer <= 0) {
      spawnStar();
      state.starTimer += STAR.spawnInterval;
    }

    if (harmless) {
      // Title backdrop: a few rocks drift down, nothing else happens.
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnAsteroid();
        state.spawnTimer += 1.4;
      }
    } else {
      // Waves: banner, then spawn the quota, then the clear bonus and the next wave.
      if (state.waveState === 'banner') {
        state.waveTimer -= dt;
        if (state.waveTimer <= 0) state.waveState = 'active';
      } else if (state.waveState === 'active') {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0 && state.spawned < state.quota) {
          const droneShare = state.wave >= 2 ? Math.min(WAVE.droneShare, 0.1 * state.wave) : 0;
          if (random() < droneShare) spawnDrone();
          else spawnAsteroid();
          state.spawned += 1;
          state.spawnTimer += spawnInterval();
        }
        if (state.spawned >= state.quota) {
          let any = false;
          for (const e of enemies) if (e.active) { any = true; break; }
          if (!any) {
            const bonus = WAVE.clearBonus * state.wave;
            state.score += bonus;
            addFloater(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE CLEAR +${bonus}`, '#ffd60a');
            events |= EVENT_WAVE;
            startWave(state.wave + 1);
          }
        }
      }

      // The ship fires on its own; rapid fire doubles the rate for a while.
      player.fireTimer -= dt;
      if (player.fireTimer <= 0) {
        if (firePlayerBullet()) events |= EVENT_SHOOT;
        player.fireTimer += player.rapidTimer > 0 ? PLAYER.rapidFireInterval : PLAYER.fireInterval;
      }
    }

    // Stars: fall, get magnetised, get collected.
    for (const s of stars) {
      if (!s.active) continue;
      s.spin += dt * 3;
      if (!harmless && player.magnetTimer > 0) {
        const dx = player.x - s.x;
        const dy = player.y - s.y;
        const d = Math.hypot(dx, dy);
        if (d < POWERUP.magnetRadius && d > 1) {
          s.x += (dx / d) * 320 * dt;
          s.y += (dy / d) * 320 * dt;
        }
      }
      s.y += s.vy * dt;
      if (s.y > FIELD.height + s.radius) {
        s.active = false;
        continue;
      }
      if (harmless || !circleHit(s, player)) continue;
      s.active = false;
      addCombo();
      award(STAR.points, s.x, s.y, 'STAR');
      burst(s.x, s.y, '#ffd60a', 8, 160);
      events |= EVENT_PICKUP;
    }

    // Power-ups: fall, get collected, change the ship.
    for (const p of powerups) {
      if (!p.active) continue;
      p.spin += dt * 2;
      p.y += p.vy * dt;
      if (p.y > FIELD.height + p.radius) {
        p.active = false;
        continue;
      }
      if (harmless || !circleHit(p, player)) continue;
      p.active = false;
      if (p.kind === KIND_SHIELD) {
        player.shield = true;
        addFloater(player.x, player.y - 34, 'SHIELD UP', '#00e5ff');
      } else if (p.kind === KIND_RAPID) {
        player.rapidTimer = POWERUP.rapidSeconds;
        addFloater(player.x, player.y - 34, 'RAPID FIRE', '#ffea00');
      } else {
        player.magnetTimer = POWERUP.magnetSeconds;
        addFloater(player.x, player.y - 34, 'STAR MAGNET', '#b388ff');
      }
      burst(p.x, p.y, '#ffffff', 10, 180);
      events |= EVENT_POWERUP;
    }

    // Bullets: friendly ones climb and kill, enemy ones chase the ship.
    for (const b of bullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.y > FIELD.height + 20 || b.x < -20 || b.x > FIELD.width + 20) {
        b.active = false;
        continue;
      }
      if (b.friendly) {
        for (const e of enemies) {
          if (!e.active || !circleHit(b, e)) continue;
          b.active = false;
          e.hp -= 1;
          burst(b.x, b.y, '#7df9ff', 4, 120);
          if (e.hp <= 0) events = destroyEnemy(e, events);
          break;
        }
      } else if (!harmless && player.invulnerable === 0 && circleHit(b, player)) {
        b.active = false;
        events = damagePlayer(events);
        if (events & EVENT_OVER) return events;
      }
    }

    // Enemies: rocks tumble down, drones weave and shoot back.
    for (const e of enemies) {
      if (!e.active) continue;
      if (e.kind === KIND_ASTEROID) {
        e.rot += e.rotSpeed * dt;
        e.x += e.vx * dt;
        if (e.x < e.radius) { e.x = e.radius; e.vx = Math.abs(e.vx); }
        if (e.x > FIELD.width - e.radius) { e.x = FIELD.width - e.radius; e.vx = -Math.abs(e.vx); }
      } else {
        e.x = e.baseX + Math.sin(state.elapsed * e.wobbleFreq + e.phase) * e.wobbleAmp;
        e.fireTimer -= dt;
        if (!harmless && e.fireTimer <= 0 && e.y > 0 && e.y < player.y - 60) {
          fireDroneBullet(e);
          e.fireTimer += Math.max(DRONE.minFireInterval, DRONE.fireInterval - DRONE.firePerWave * (state.wave - 1));
        }
      }
      e.y += e.vy * dt;
      if (e.y > FIELD.height + e.radius + 10) {
        e.active = false;
        continue;
      }
      if (harmless) continue;
      // A near miss pays for risk: an enemy that slips past the ship, close, feeds the combo.
      if (!e.nearMissed) {
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const d = Math.hypot(dx, dy);
        if (d < COMBO.nearMissRadius && e.y > player.y - 10) {
          e.nearMissed = true;
          addCombo();
          award(COMBO.nearMissPoints, player.x, player.y - 30, 'NEAR MISS');
          events |= EVENT_NEARMISS;
        }
      }
      if (player.invulnerable === 0 && circleHit(e, player)) {
        events = destroyEnemy(e, events, false);
        events = damagePlayer(events);
        if (events & EVENT_OVER) return events;
      }
    }

    // Particles and floating score text fade out.
    for (const p of particles) {
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.4 * dt;
      p.vy *= 1 - 2.4 * dt;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }
    for (const f of floaters) {
      if (!f.active) continue;
      f.y -= 34 * dt;
      f.life -= dt;
      if (f.life <= 0) f.active = false;
    }

    return events;
  }

  reset();
  return { state, reset, step };
}

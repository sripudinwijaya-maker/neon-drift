// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const LIVES = 3;

/** The ship: a dart that steers in two dimensions and fires on its own. */
export const PLAYER = {
  radius: 16,
  speed: 430,
  fireInterval: 0.16,
  rapidFireInterval: 0.085,
  invulnerable: 2.0,
  bulletSpeed: 760,
};

export const BULLET = { radius: 4, enemyRadius: 5, enemySpeed: 300 };

/** Tumbling rocks: slow, dumb, and everywhere. Big ones take more hits. */
export const ASTEROID = {
  minRadius: 14,
  maxRadius: 42,
  baseSpeed: 70,
  speedPerWave: 9,
  drift: 60,
  spinMax: 2.2,
  points: 50,
};

/** Drones: they weave across the field and shoot back, from wave 2 on. */
export const DRONE = {
  radius: 18,
  baseSpeed: 110,
  speedPerWave: 10,
  fireInterval: 2.4,
  firePerWave: 0.06,
  minFireInterval: 1.4,
  wobbleAmp: 70,
  wobbleFreq: 2.0,
  points: 100,
};

/** The gold stars the ship collects: the combo's fuel. */
export const STAR = {
  radius: 11,
  fallSpeed: 120,
  fallJitter: 40,
  points: 25,
  spawnInterval: 1.15,
};

/** Drops from destroyed enemies: shield, rapid fire, magnet. */
export const POWERUP = {
  radius: 15,
  fallSpeed: 90,
  dropChance: 0.12,
  rapidSeconds: 8,
  magnetSeconds: 8,
  magnetRadius: 260,
};

/** Waves: each one fields more enemies, faster, and pays a clear bonus. */
export const WAVE = {
  bannerSeconds: 2.0,
  clearBonus: 100,
  baseQuota: 5,
  quotaPerWave: 3,
  spawnInterval: 1.05,
  spawnPerWave: 0.07,
  minSpawnInterval: 0.32,
  droneShare: 0.35,
};

/** The combo: scoring actions inside the window raise the multiplier that pays for risk. */
export const COMBO = {
  windowSeconds: 3.0,
  actionsPerMultiplier: 4,
  maxMultiplier: 8,
  nearMissRadius: 96,
  nearMissPoints: 10,
};

/** How many of each thing can exist at once; the pools are allocated once, at boot. */
export const POOL = { bullets: 128, enemies: 48, stars: 24, powerups: 8, particles: 256, floaters: 24, starfield: 150 };

export const PALETTE = {
  backdrop: '#04010d',
  skyTop: '#0a0620',
  skyBottom: '#04010d',
  nebulaCyan: '#00e5ff',
  nebulaMagenta: '#ff2e88',
  nebulaViolet: '#7c4dff',
  player: '#00f0ff',
  playerCore: '#e8feff',
  bullet: '#7df9ff',
  enemyBullet: '#ff5c8a',
  asteroid: '#ff9f43',
  asteroidFill: '#241208',
  drone: '#ff2e88',
  droneCore: '#ffd7ea',
  star: '#ffd60a',
  shield: '#00e5ff',
  rapid: '#ffea00',
  magnet: '#b388ff',
  panel: 'rgba(8, 6, 28, 0.92)',
  panelEdge: '#00f0ff',
  text: '#f2f6ff',
  muted: '#9aa7c7',
  gold: '#ffd60a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-drift.best';

// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// Game: Starshard Defense — a lone interceptor holds the line against waves of shard-ships.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  width: 46,
  height: 34,
  speed: 520,
  invulnerable: 2.0,
  fireInterval: 0.22,
  bulletSpeed: 720,
  bulletWidth: 5,
  bulletHeight: 14,
};

export const LIVES = 3;

/** Enemy kinds. Motes drift down swaying; weavers zigzag and shoot; divers lock on and dive. */
export const ENEMY = {
  mote: { radius: 14, hp: 1, speed: 120, sway: 46, points: 10 },
  weaver: { radius: 16, hp: 2, speed: 175, sway: 95, points: 20, shootEvery: 2.6 },
  diver: { radius: 15, hp: 1, speed: 150, diveSpeed: 430, points: 30, shootEvery: 3.4 },
};

/** Enemy bullets: slow enough to dodge, fast enough to matter. */
export const EBULLET = { radius: 5, speed: 265 };

/** Spawning: the gap between waves of enemies shrinks as the wave number grows. */
export const SPAWN = { interval: 0.9, intervalScale: 0.9, minInterval: 0.28 };

/** Seconds of play per wave, and the last wave: speeds and spawn rates stop growing there. */
export const WAVE = { seconds: 14, max: 10 };

/** Combo: kills chained inside the window raise the multiplier, one step per five kills. */
export const COMBO = { window: 2.5, perStep: 5, maxMultiplier: 5 };

/** A bullet that passes close without hitting pays a near-miss bonus. */
export const NEAR_MISS = { distance: 30, points: 5 };

/** Power-ups dropped by destroyed enemies: shield, rapid fire, spread shot. */
export const POWERUP = {
  dropChance: 0.12,
  size: 22,
  fallSpeed: 140,
  rapidSeconds: 8,
  spreadSeconds: 10,
};

/** Pool sizes; everything is allocated once at boot, nothing allocates mid-game. */
export const POOL = { enemies: 48, bullets: 64, ebullets: 64, particles: 256, popups: 24, powerups: 12 };

/** Stars: three parallax layers, each with its own speed and size. */
export const STARS = [
  { count: 70, speed: 18, size: 1, alpha: 0.45 },
  { count: 46, speed: 42, size: 2, alpha: 0.7 },
  { count: 24, speed: 85, size: 3, alpha: 1 },
];

export const PALETTE = {
  backdrop: '#070b1a',
  skyTop: '#0a1030',
  skyBottom: '#070b1a',
  player: '#4de3ff',
  playerAccent: '#ffb454',
  mote: '#ff5d8f',
  weaver: '#ff9f43',
  diver: '#b983ff',
  playerBullet: '#aef3ff',
  enemyBullet: '#ff6b6b',
  shield: '#59d8ff',
  rapid: '#ffe066',
  spread: '#7dff9e',
  panel: '#121a2e',
  panelEdge: '#2a3a5e',
  text: '#eaf2ff',
  muted: '#93a3c0',
  danger: '#ff5d5d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starshard-defense.best';

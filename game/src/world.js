// The game's rules and state, with no drawing and no browser in it: the interceptor, the
// shard-ship waves, bullets, power-ups, particles, score, combo, lives and wave. step()
// advances one fixed step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens or sound. Nothing here allocates after createWorld
// returns: every pool is filled once, at boot.
import { COMBO, EBULLET, ENEMY, FIELD, LIVES, NEAR_MISS, PLAYER, POOL, POWERUP, SPAWN, STARS, WAVE } from './config.js';

export const KIND_MOTE = 0;
export const KIND_WEAVER = 1;
export const KIND_DIVER = 2;

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_KILL = 4;
export const EVENT_POWERUP = 8;

function circleRect(cx, cy, radius, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < radius * radius;
}

function circleHit(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const r = ar + br;
  return dx * dx + dy * dy < r * r;
}

export function createWorld(random) {
  const player = {
    x: 0, y: FIELD.height - 90, width: PLAYER.width, height: PLAYER.height,
    invulnerable: 0, shield: false, rapidTimer: 0, spreadTimer: 0, fireTimer: 0.4,
  };
  const enemies = [];
  for (let i = 0; i < POOL.enemies; i += 1) {
    enemies.push({ active: false, kind: KIND_MOTE, x: 0, y: 0, radius: 0, hp: 1, speed: 0, baseX: 0, phase: 0, shootTimer: 0, diving: false, vx: 0 });
  }
  const bullets = [];
  for (let i = 0; i < POOL.bullets; i += 1) bullets.push({ active: false, x: 0, y: 0, vx: 0, speed: 0 });
  const ebullets = [];
  for (let i = 0; i < POOL.ebullets; i += 1) ebullets.push({ active: false, x: 0, y: 0, radius: EBULLET.radius, vx: 0, vy: 0, grazed: false });
  const particles = [];
  for (let i = 0; i < POOL.particles; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff' });
  const popups = [];
  for (let i = 0; i < POOL.popups; i += 1) popups.push({ active: false, x: 0, y: 0, text: '', life: 0 });
  const powerups = [];
  for (let i = 0; i < POOL.powerups; i += 1) powerups.push({ active: false, kind: 'shield', x: 0, y: 0 });
  const stars = [];
  for (const layer of STARS) {
    for (let i = 0; i < layer.count; i += 1) {
      stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, speed: layer.speed, size: layer.size, alpha: layer.alpha, twinkle: random() * Math.PI * 2 });
    }
  }
  const state = {
    player, enemies, bullets, ebullets, particles, popups, powerups, stars,
    score: 0, lives: LIVES, wave: 1, elapsed: 0, spawnTimer: 0.6,
    combo: 0, comboTimer: 0, multiplier: 1, kills: 0, shake: 0, lastHit: '',
  };

  function reset() {
    player.x = (FIELD.width - player.width) / 2;
    player.invulnerable = 0;
    player.shield = false;
    player.rapidTimer = 0;
    player.spreadTimer = 0;
    player.fireTimer = 0.4;
    for (const e of enemies) e.active = false;
    for (const b of bullets) b.active = false;
    for (const b of ebullets) b.active = false;
    for (const p of particles) p.active = false;
    for (const p of popups) p.active = false;
    for (const p of powerups) p.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.elapsed = 0;
    state.spawnTimer = 0.6;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.kills = 0;
    state.shake = 0;
    state.lastHit = '';
  }

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (p === null) return;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.7);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v;
      p.maxLife = 0.4 + random() * 0.5;
      p.life = p.maxLife;
      p.size = 2 + random() * 3;
      p.color = color;
    }
  }

  function popup(x, y, text) {
    const p = free(popups);
    if (p === null) return;
    p.active = true;
    p.x = x;
    p.y = y;
    p.text = text;
    p.life = 1.1;
  }

  function pickKind() {
    const roll = random();
    if (state.wave < 2) return KIND_MOTE;
    if (state.wave < 3) return roll < 0.7 ? KIND_MOTE : KIND_WEAVER;
    if (roll < 0.5) return KIND_MOTE;
    if (roll < 0.8) return KIND_WEAVER;
    return KIND_DIVER;
  }

  function spawnEnemy() {
    const e = free(enemies);
    if (e === null) return;
    const kind = pickKind();
    const spec = kind === KIND_MOTE ? ENEMY.mote : kind === KIND_WEAVER ? ENEMY.weaver : ENEMY.diver;
    const speedScale = 1 + 0.07 * (state.wave - 1);
    e.active = true;
    e.kind = kind;
    e.radius = spec.radius;
    e.hp = spec.hp;
    e.speed = spec.speed * speedScale;
    e.baseX = 40 + random() * (FIELD.width - 80);
    e.x = e.baseX;
    e.y = -spec.radius - 4;
    e.phase = random() * Math.PI * 2;
    e.shootTimer = (spec.shootEvery ?? 0) * (0.7 + random() * 0.6);
    e.diving = false;
    e.vx = 0;
  }

  function spawnInterval() {
    return Math.max(SPAWN.minInterval, SPAWN.interval * SPAWN.intervalScale ** (state.wave - 1));
  }

  function fireBullet(x, y, vx) {
    const b = free(bullets);
    if (b === null) return;
    b.active = true;
    b.x = x;
    b.y = y;
    b.vx = vx;
    b.speed = PLAYER.bulletSpeed;
  }

  function fireGuns() {
    const cx = player.x + player.width / 2;
    const top = player.y;
    if (player.spreadTimer > 0) {
      fireBullet(cx - 12, top, -90);
      fireBullet(cx, top, 0);
      fireBullet(cx + 12, top, 90);
    } else {
      fireBullet(cx, top, 0);
    }
  }

  function fireEnemyBullet(x, y) {
    const b = free(ebullets);
    if (b === null) return;
    const px = player.x + player.width / 2;
    const py = player.y + player.height / 2;
    const dx = px - x;
    const dy = py - y;
    const len = Math.hypot(dx, dy) || 1;
    b.active = true;
    b.x = x;
    b.y = y;
    b.vx = (dx / len) * EBULLET.speed;
    b.vy = (dy / len) * EBULLET.speed;
    b.grazed = false;
  }

  function dropPowerup(x, y) {
    if (random() > POWERUP.dropChance) return;
    const p = free(powerups);
    if (p === null) return;
    const roll = random();
    p.active = true;
    p.kind = roll < 0.4 ? 'shield' : roll < 0.7 ? 'rapid' : 'spread';
    p.x = x;
    p.y = y;
  }

  function killEnemy(e) {
    const points = (e.kind === KIND_MOTE ? ENEMY.mote.points : e.kind === KIND_WEAVER ? ENEMY.weaver.points : ENEMY.diver.points) * state.multiplier;
    state.score += points;
    state.kills += 1;
    state.combo += 1;
    state.comboTimer = COMBO.window;
    state.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.combo / COMBO.perStep));
    const color = e.kind === KIND_MOTE ? '#ff5d8f' : e.kind === KIND_WEAVER ? '#ff9f43' : '#b983ff';
    burst(e.x, e.y, color, 16, 260);
    popup(e.x, e.y - 10, `+${points}`);
    dropPowerup(e.x, e.y);
  }

  function hurtPlayer(cause) {
    if (player.shield) {
      player.shield = false;
      burst(player.x + player.width / 2, player.y, '#59d8ff', 14, 220);
      popup(player.x + player.width / 2, player.y - 18, '护盾抵挡!');
      for (const b of ebullets) b.active = false;
      return 0;
    }
    state.lives -= 1;
    state.lastHit = cause;
    player.invulnerable = PLAYER.invulnerable;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.shake = 0.35;
    burst(player.x + player.width / 2, player.y + player.height / 2, '#4de3ff', 22, 300);
    for (const b of ebullets) b.active = false;
    if (state.lives === 0) return EVENT_HIT | EVENT_OVER;
    return EVENT_HIT;
  }

  /**
   * One fixed step. `control` is { dir: -1|0|1, targetX: logical x or null }: the pointer
   * steers when it is present, the keys otherwise. With `harmless` set (the title screen's
   * backdrop) things drift but nothing shoots, scores or dies.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;
    state.wave = Math.min(WAVE.max, 1 + Math.floor(state.elapsed / WAVE.seconds));
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.rapidTimer > 0) player.rapidTimer -= dt;
    if (player.spreadTimer > 0) player.spreadTimer -= dt;

    // Stars drift down forever, at their own parallax speeds.
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > FIELD.height + 2) {
        s.y = -2;
        s.x = random() * FIELD.width;
      }
    }

    // Steering: ease toward the pointer, or run at full speed on the keys.
    const centre = player.x + player.width / 2;
    if (control.targetX !== null && control.targetX !== undefined) {
      const wanted = Math.min(FIELD.width - player.width / 2, Math.max(player.width / 2, control.targetX));
      const diff = wanted - centre;
      const move = Math.max(-PLAYER.speed * dt, Math.min(PLAYER.speed * dt, diff));
      player.x = Math.min(FIELD.width - player.width, Math.max(0, player.x + move));
    } else {
      player.x = Math.min(FIELD.width - player.width, Math.max(0, player.x + control.dir * PLAYER.speed * dt));
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEnemy();
      state.spawnTimer += spawnInterval();
    }

    if (!harmless) {
      player.fireTimer -= dt;
      if (player.fireTimer <= 0) {
        fireGuns();
        player.fireTimer += player.rapidTimer > 0 ? PLAYER.fireInterval / 2 : PLAYER.fireInterval;
      }
    }

    // Enemies: drift, sway, zigzag, dive, and shoot back.
    for (const e of enemies) {
      if (!e.active) continue;
      const spec = e.kind === KIND_MOTE ? ENEMY.mote : e.kind === KIND_WEAVER ? ENEMY.weaver : ENEMY.diver;
      if (e.kind === KIND_DIVER && e.y > 170) {
        e.diving = true;
        const px = player.x + player.width / 2;
        e.vx += (px - e.x) * 1.6 * dt;
        e.vx = Math.max(-160, Math.min(160, e.vx));
        e.x += e.vx * dt;
        e.y += ENEMY.diver.diveSpeed * dt;
      } else {
        e.y += e.speed * dt;
        const sway = spec.sway * Math.sin(state.elapsed * (e.kind === KIND_WEAVER ? 3.1 : 1.7) + e.phase);
        e.x = Math.min(FIELD.width - e.radius, Math.max(e.radius, e.baseX + sway));
      }
      if (!harmless && spec.shootEvery && e.y > 40 && e.y < FIELD.height * 0.6) {
        e.shootTimer -= dt;
        if (e.shootTimer <= 0) {
          fireEnemyBullet(e.x, e.y + e.radius);
          e.shootTimer = spec.shootEvery * (0.8 + random() * 0.5);
        }
      }
      if (e.y - e.radius > FIELD.height) e.active = false;
    }

    // Player bullets fly up; a hit eats the bullet and wounds the enemy.
    for (const b of bullets) {
      if (!b.active) continue;
      b.y -= b.speed * dt;
      b.x += b.vx * dt;
      if (b.y < -20) {
        b.active = false;
        continue;
      }
      for (const e of enemies) {
        if (!e.active) continue;
        if (circleHit(b.x, b.y, 5, e.x, e.y, e.radius)) {
          b.active = false;
          e.hp -= 1;
          burst(b.x, b.y, '#aef3ff', 4, 120);
          if (e.hp <= 0) {
            e.active = false;
            if (!harmless) {
              killEnemy(e);
              events |= EVENT_KILL;
            }
          }
          break;
        }
      }
    }

    // Enemy bullets fly at the ship; a close pass that misses pays a near-miss bonus.
    const pcx = player.x + player.width / 2;
    const pcy = player.y + player.height / 2;
    for (const b of ebullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false;
        continue;
      }
      if (harmless) continue;
      if (circleRect(b.x, b.y, b.radius, player.x, player.y, player.width, player.height)) {
        b.active = false;
        if (player.invulnerable === 0) events |= hurtPlayer('bullet');
        continue;
      }
      if (!b.grazed) {
        const dx = b.x - pcx;
        const dy = b.y - pcy;
        if (dx * dx + dy * dy < NEAR_MISS.distance * NEAR_MISS.distance) {
          b.grazed = true;
          state.score += NEAR_MISS.points;
          popup(pcx, pcy - 30, `+${NEAR_MISS.points} 擦弹`);
        }
      }
    }

    // Enemies that reach the ship ram it.
    if (!harmless) {
      for (const e of enemies) {
        if (!e.active) continue;
        if (circleRect(e.x, e.y, e.radius * 0.85, player.x, player.y, player.width, player.height)) {
          e.active = false;
          burst(e.x, e.y, '#ff5d8f', 14, 240);
          if (player.invulnerable === 0) {
            events |= hurtPlayer('ram');
            if (events & EVENT_OVER) break;
          }
        }
      }
    }

    // Power-ups drift down; flying into one collects it.
    for (const p of powerups) {
      if (!p.active) continue;
      p.y += POWERUP.fallSpeed * dt;
      if (p.y > FIELD.height + 20) {
        p.active = false;
        continue;
      }
      if (!harmless && circleRect(p.x, p.y, POWERUP.size / 2, player.x, player.y, player.width, player.height)) {
        p.active = false;
        if (p.kind === 'shield') {
          player.shield = true;
          popup(pcx, pcy - 30, '护盾!');
        } else if (p.kind === 'rapid') {
          player.rapidTimer = POWERUP.rapidSeconds;
          popup(pcx, pcy - 30, '速射!');
        } else {
          player.spreadTimer = POWERUP.spreadSeconds;
          popup(pcx, pcy - 30, '散射!');
        }
        events |= EVENT_POWERUP;
      }
    }

    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
    }
    for (const p of popups) {
      if (!p.active) continue;
      p.life -= dt;
      p.y -= 34 * dt;
      if (p.life <= 0) p.active = false;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}

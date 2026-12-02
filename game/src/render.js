// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Every sprite is drawn from canvas paths — no image files, no fonts to fetch.
// Text that holds a number is rebuilt only when the number changes, so a frame allocates
// nothing.
import { FIELD, FONT, LIVES, PALETTE } from './config.js';
import { KIND_DIVER, KIND_WEAVER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 640, top: 140, line: 34, bottom: 74 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const waveReachedLabel = cachedLabel('WAVE ');
  let skyGradient = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    skyGradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    skyGradient.addColorStop(0, PALETTE.skyTop);
    skyGradient.addColorStop(1, PALETTE.skyBottom);
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawStars(state) {
    const t = state.elapsed;
    for (let i = 0; i < state.stars.length; i += 1) {
      const s = state.stars[i];
      const twinkle = 0.7 + 0.3 * Math.sin(t * 2 + s.twinkle);
      context.globalAlpha = s.alpha * twinkle;
      context.fillStyle = '#cfe4ff';
      context.fillRect(s.x, s.y, s.size, s.size);
    }
    context.globalAlpha = 1;
  }

  function drawShipShape(x, y, size, color, accent) {
    // A sleek dart: swept wings, a bright cockpit, a hot engine glow.
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x, y - size);
    context.lineTo(x + size * 0.62, y + size * 0.7);
    context.lineTo(x + size * 0.28, y + size * 0.4);
    context.lineTo(x - size * 0.28, y + size * 0.4);
    context.lineTo(x - size * 0.62, y + size * 0.7);
    context.closePath();
    context.fill();
    context.fillStyle = accent;
    context.beginPath();
    context.arc(x, y - size * 0.25, size * 0.2, 0, Math.PI * 2);
    context.fill();
  }

  function drawPlayer(state) {
    const player = state.player;
    const cx = player.x + player.width / 2;
    const cy = player.y + player.height / 2;
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    // Engine flame, flickering with time.
    const flame = 10 + 6 * Math.sin(state.elapsed * 31);
    context.fillStyle = '#ff9f43';
    context.beginPath();
    context.moveTo(cx - 7, player.y + player.height - 2);
    context.lineTo(cx + 7, player.y + player.height - 2);
    context.lineTo(cx, player.y + player.height + flame);
    context.closePath();
    context.fill();
    drawShipShape(cx, cy, 24, PALETTE.player, PALETTE.playerAccent);
    if (player.shield) {
      context.strokeStyle = PALETTE.shield;
      context.lineWidth = 2;
      context.globalAlpha = 0.75 + 0.25 * Math.sin(state.elapsed * 6);
      context.beginPath();
      context.arc(cx, cy, 34, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
  }

  function drawEnemy(e, t) {
    context.save();
    context.translate(e.x, e.y);
    if (e.kind === KIND_WEAVER) {
      // Twin-wing dart, rocking side to side as it zigzags.
      context.rotate(Math.sin(t * 3.1 + e.phase) * 0.35);
      context.fillStyle = PALETTE.weaver;
      context.beginPath();
      context.moveTo(0, e.radius);
      context.lineTo(e.radius * 0.9, -e.radius * 0.4);
      context.lineTo(0, -e.radius * 0.2);
      context.lineTo(-e.radius * 0.9, -e.radius * 0.4);
      context.closePath();
      context.fill();
      context.fillStyle = '#ffd9a0';
      context.beginPath();
      context.arc(0, e.radius * 0.25, 4, 0, Math.PI * 2);
      context.fill();
    } else if (e.kind === KIND_DIVER) {
      // Arrowhead shard, nose-down when it dives.
      context.rotate(e.diving ? 0 : Math.sin(t * 2 + e.phase) * 0.2);
      context.fillStyle = PALETTE.diver;
      context.beginPath();
      context.moveTo(0, e.radius + 4);
      context.lineTo(e.radius * 0.75, -e.radius * 0.7);
      context.lineTo(0, -e.radius * 0.2);
      context.lineTo(-e.radius * 0.75, -e.radius * 0.7);
      context.closePath();
      context.fill();
      context.fillStyle = '#e6ccff';
      context.beginPath();
      context.arc(0, 0, 4, 0, Math.PI * 2);
      context.fill();
    } else {
      // Mote: a tumbling shard, spinning slowly as it drifts.
      context.rotate(t * 1.4 + e.phase);
      context.fillStyle = PALETTE.mote;
      context.beginPath();
      context.moveTo(0, -e.radius);
      context.lineTo(e.radius * 0.8, -e.radius * 0.3);
      context.lineTo(e.radius * 0.5, e.radius * 0.85);
      context.lineTo(-e.radius * 0.6, e.radius * 0.6);
      context.lineTo(-e.radius * 0.85, -e.radius * 0.5);
      context.closePath();
      context.fill();
      context.fillStyle = '#ffc2d4';
      context.beginPath();
      context.arc(0, 0, 3.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawBullets(state) {
    for (let i = 0; i < state.bullets.length; i += 1) {
      const b = state.bullets[i];
      if (!b.active) continue;
      context.fillStyle = 'rgba(174, 243, 255, 0.35)';
      context.fillRect(b.x - 4, b.y - 16, 8, 26);
      context.fillStyle = PALETTE.playerBullet;
      context.fillRect(b.x - 2, b.y - 14, 4, 22);
    }
    for (let i = 0; i < state.ebullets.length; i += 1) {
      const b = state.ebullets[i];
      if (!b.active) continue;
      context.fillStyle = 'rgba(255, 107, 107, 0.3)';
      context.beginPath();
      context.arc(b.x, b.y, b.radius + 3, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.enemyBullet;
      context.beginPath();
      context.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPowerups(state) {
    for (let i = 0; i < state.powerups.length; i += 1) {
      const p = state.powerups[i];
      if (!p.active) continue;
      const color = p.kind === 'shield' ? PALETTE.shield : p.kind === 'rapid' ? PALETTE.rapid : PALETTE.spread;
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, 13, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = color;
      if (p.kind === 'shield') {
        context.beginPath();
        context.arc(p.x, p.y, 5, 0, Math.PI * 2);
        context.fill();
      } else if (p.kind === 'rapid') {
        context.beginPath();
        context.moveTo(p.x + 2, p.y - 8);
        context.lineTo(p.x - 4, p.y + 1);
        context.lineTo(p.x, p.y + 1);
        context.lineTo(p.x - 2, p.y + 8);
        context.lineTo(p.x + 4, p.y - 1);
        context.lineTo(p.x, p.y - 1);
        context.closePath();
        context.fill();
      } else {
        context.beginPath();
        context.arc(p.x - 6, p.y + 3, 3, 0, Math.PI * 2);
        context.arc(p.x, p.y - 4, 3, 0, Math.PI * 2);
        context.arc(p.x + 6, p.y + 3, 3, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawParticles(state) {
    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;
    context.textBaseline = 'alphabetic';
    for (let i = 0; i < state.popups.length; i += 1) {
      const p = state.popups[i];
      if (!p.active) continue;
      context.globalAlpha = Math.min(1, p.life);
      text(p.text, p.x, p.y, 20, '#ffffff', 'center');
    }
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(waveLabel(state.wave), 24, 18, 26, PALETTE.text, 'left');
    text(scoreLabel(state.score), FIELD.width / 2, 14, 32, PALETTE.text, 'center');
    if (state.multiplier > 1) {
      text(`x${state.multiplier} COMBO`, FIELD.width / 2, 52, 20, PALETTE.rapid, 'center');
    }
    // Lives: little ships in the top-right corner.
    const firstLife = FIELD.width - 24 - LIVES * 34;
    text('SHIPS', firstLife - 14, 18, 26, PALETTE.text, 'right');
    for (let life = 0; life < LIVES; life += 1) {
      const x = firstLife + life * 34 + 12;
      if (life < state.lives) drawShipShape(x, 34, 11, PALETTE.player, PALETTE.playerAccent);
      else {
        context.strokeStyle = PALETTE.muted;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(x, 34, 8, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // Active power-up timers, small, under the lives.
    const player = state.player;
    let row = 0;
    if (player.shield) {
      text('SHIELD', FIELD.width - 24, 62 + row * 24, 18, PALETTE.shield, 'right');
      row += 1;
    }
    if (player.rapidTimer > 0) {
      text(`RAPID ${Math.ceil(player.rapidTimer)}s`, FIELD.width - 24, 62 + row * 24, 18, PALETTE.rapid, 'right');
      row += 1;
    }
    if (player.spreadTimer > 0) {
      text(`SPREAD ${Math.ceil(player.spreadTimer)}s`, FIELD.width - 24, 62 + row * 24, 18, PALETTE.spread, 'right');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(7, 11, 26, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 76, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.rapid, 'center');
  }

  const TITLE_LINES = [
    'Hold the line against the shard-ships. Your guns fire on their own.',
    'Steer with ← → or A D — or the mouse. Dodge the red orbs.',
    'Chain kills for a combo multiplier. Graze a bullet for +5. Grab the drops.',
    '',
  ];
  const PAUSED_LINES = ['The shard-ships will wait for you.'];
  const OVER_LINES = ['', '', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shake = state.shake > 0 ? state.shake * 22 : 0;
    const shx = shake * Math.sin(state.elapsed * 91);
    const shy = shake * Math.cos(state.elapsed * 113);
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shx * view.scale, view.y + shy * view.scale);
    context.fillStyle = skyGradient;
    context.fillRect(-40, -40, FIELD.width + 80, FIELD.height + 80);
    drawStars(state);
    for (let i = 0; i < state.enemies.length; i += 1) {
      if (state.enemies[i].active) drawEnemy(state.enemies[i], state.elapsed);
    }
    drawPowerups(state);
    drawBullets(state);
    drawPlayer(state);
    drawParticles(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = bestLabel(best);
      drawPanel('STARSHARD DEFENSE', TITLE_LINES, 'Press Space or click to launch');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = waveReachedLabel(state.wave);
      OVER_LINES[3] = state.lastHit === 'bullet' ? 'Last hit: enemy fire' : state.lastHit === 'ram' ? 'Last hit: rammed by a shard-ship' : '';
      drawPanel('GAME OVER', OVER_LINES, 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

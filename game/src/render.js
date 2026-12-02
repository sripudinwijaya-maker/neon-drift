// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Neon
// vector shapes, glow, particles and a starfield; canvas text for the HUD and the panels. Text
// that holds a number is rebuilt only when the number changes, so a frame allocates nothing.
import { FIELD, FONT, LIVES, PALETTE } from './config.js';
import { KIND_ASTEROID, KIND_DRONE, KIND_MAGNET, KIND_RAPID, KIND_SHIELD } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, line: 34 };
const TWO_PI = Math.PI * 2;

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
  const comboLabel = cachedLabel('COMBO x');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight = 700, spacing = 0) {
    if (!fonts.has(size + weight)) fonts.set(size + weight, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(size + weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    if (spacing && 'letterSpacing' in context) context.letterSpacing = `${spacing}px`;
    context.fillText(value, x, y);
    if (spacing && 'letterSpacing' in context) context.letterSpacing = '0px';
  }

  function glow(color, blur) {
    context.shadowColor = color;
    context.shadowBlur = blur;
  }

  function noGlow() {
    context.shadowBlur = 0;
  }

  /** The deep-space backdrop: gradient, three nebula blooms, and the drifting starfield. */
  function drawBackdrop(state) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    // Nebula blooms: radial gradients that fade to nothing, so the field reads as deep space
    // rather than flat discs.
    const blooms = [
      [230, 170, 210, PALETTE.nebulaMagenta],
      [1050, 480, 230, PALETTE.nebulaCyan],
      [900, 110, 150, PALETTE.nebulaViolet],
    ];
    for (const [x, y, r, color] of blooms) {
      const bloom = context.createRadialGradient(x, y, 0, x, y, r);
      bloom.addColorStop(0, color);
      bloom.addColorStop(1, 'rgba(4, 1, 13, 0)');
      context.globalAlpha = 0.16;
      context.fillStyle = bloom;
      context.fillRect(x - r, y - r, r * 2, r * 2);
    }
    context.globalAlpha = 1;

    for (const s of state.starfield) {
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(state.elapsed * (1 + s.layer) + s.twinkle));
      context.globalAlpha = twinkle * (0.35 + s.layer * 0.25);
      context.fillStyle = s.layer === 2 ? '#cfe9ff' : '#8fa8d8';
      context.fillRect(s.x, s.y, s.size, s.size);
    }
    context.globalAlpha = 1;
  }

  function drawShipIcon(x, y, size, color, filled) {
    context.beginPath();
    context.moveTo(x, y - size);
    context.lineTo(x + size * 0.85, y + size * 0.7);
    context.lineTo(x, y + size * 0.25);
    context.lineTo(x - size * 0.85, y + size * 0.7);
    context.closePath();
    if (filled) {
      context.fillStyle = color;
      context.fill();
    } else {
      context.strokeStyle = 'rgba(154, 167, 199, 0.5)';
      context.lineWidth = 1.5;
      context.stroke();
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 12) % 2 === 0) return;
    context.save();
    context.translate(p.x, p.y);
    context.rotate(p.tilt);
    // Engine flame, flickering with the ship's own clock.
    const flameLen = 14 + 12 * p.flame;
    glow('#ff9f43', 14);
    context.fillStyle = '#ff9f43';
    context.beginPath();
    context.moveTo(-6, 12);
    context.lineTo(0, 12 + flameLen);
    context.lineTo(6, 12);
    context.closePath();
    context.fill();
    // The dart itself.
    glow(PALETTE.player, 18);
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(0, -20);
    context.lineTo(15, 14);
    context.lineTo(0, 7);
    context.lineTo(-15, 14);
    context.closePath();
    context.fill();
    noGlow();
    context.fillStyle = PALETTE.playerCore;
    context.beginPath();
    context.moveTo(0, -12);
    context.lineTo(6, 8);
    context.lineTo(0, 4);
    context.lineTo(-6, 8);
    context.closePath();
    context.fill();
    context.restore();
    // Shield ring, when the ship carries one.
    if (p.shield) {
      glow(PALETTE.shield, 16);
      context.strokeStyle = PALETTE.shield;
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(p.x, p.y, p.radius + 9, 0, TWO_PI);
      context.stroke();
      noGlow();
    }
  }

  function drawAsteroid(e) {
    context.save();
    context.translate(e.x, e.y);
    context.rotate(e.rot);
    context.beginPath();
    const n = e.verts.length;
    for (let i = 0; i < n; i += 1) {
      const angle = (i / n) * TWO_PI;
      const r = e.radius * e.verts[i];
      if (i === 0) context.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else context.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    context.closePath();
    context.fillStyle = PALETTE.asteroidFill;
    context.fill();
    glow(PALETTE.asteroid, 10);
    context.strokeStyle = PALETTE.asteroid;
    context.lineWidth = 2;
    context.stroke();
    noGlow();
    // A couple of crater dots, so big rocks read as rocks, not blobs.
    context.fillStyle = 'rgba(255, 159, 67, 0.35)';
    context.beginPath();
    context.arc(-e.radius * 0.3, -e.radius * 0.2, Math.max(2, e.radius * 0.14), 0, TWO_PI);
    context.arc(e.radius * 0.35, e.radius * 0.3, Math.max(2, e.radius * 0.11), 0, TWO_PI);
    context.fill();
    context.restore();
  }

  function drawDrone(e) {
    context.save();
    context.translate(e.x, e.y);
    glow(PALETTE.drone, 16);
    context.fillStyle = PALETTE.drone;
    context.beginPath();
    context.moveTo(0, -e.radius);
    context.lineTo(e.radius * 0.8, 0);
    context.lineTo(0, e.radius);
    context.lineTo(-e.radius * 0.8, 0);
    context.closePath();
    context.fill();
    noGlow();
    context.fillStyle = PALETTE.droneCore;
    context.beginPath();
    context.arc(0, 0, 5.5, 0, TWO_PI);
    context.fill();
    context.strokeStyle = 'rgba(255, 46, 136, 0.7)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 0, e.radius + 4, 0, TWO_PI);
    context.stroke();
    context.restore();
  }

  /** A four-point star, the pickup: gold, pulsing, impossible to miss. */
  function drawStarPickup(s, elapsed) {
    const pulse = 1 + 0.18 * Math.sin(elapsed * 5 + s.spin);
    const r = s.radius * pulse;
    context.save();
    context.translate(s.x, s.y);
    context.rotate(Math.sin(elapsed * 2 + s.spin) * 0.3);
    glow(PALETTE.star, 14);
    context.fillStyle = PALETTE.star;
    context.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * TWO_PI - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.42;
      if (i === 0) context.moveTo(Math.cos(angle) * rad, Math.sin(angle) * rad);
      else context.lineTo(Math.cos(angle) * rad, Math.sin(angle) * rad);
    }
    context.closePath();
    context.fill();
    noGlow();
    context.restore();
  }

  function drawPowerup(p, elapsed) {
    const color = p.kind === KIND_SHIELD ? PALETTE.shield : p.kind === KIND_RAPID ? PALETTE.rapid : PALETTE.magnet;
    const label = p.kind === KIND_SHIELD ? 'S' : p.kind === KIND_RAPID ? 'R' : 'M';
    const bob = Math.sin(elapsed * 3 + p.spin) * 3;
    context.save();
    context.translate(p.x, p.y + bob);
    glow(color, 14);
    context.strokeStyle = color;
    context.lineWidth = 2.5;
    context.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * TWO_PI - Math.PI / 2;
      const x = Math.cos(angle) * p.radius;
      const y = Math.sin(angle) * p.radius;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.stroke();
    noGlow();
    text(label, 0, 7, 18, color, 'center', 800);
    context.restore();
  }

  function drawField(state) {
    drawBackdrop(state);

    for (const s of state.stars) {
      if (s.active) drawStarPickup(s, state.elapsed);
    }
    for (const p of state.powerups) {
      if (p.active) drawPowerup(p, state.elapsed);
    }
    for (const e of state.enemies) {
      if (!e.active) continue;
      if (e.kind === KIND_ASTEROID) drawAsteroid(e);
      else drawDrone(e);
    }

    // Bullets: friendly ones are cyan streaks, enemy ones magenta orbs.
    for (const b of state.bullets) {
      if (!b.active) continue;
      if (b.friendly) {
        glow(PALETTE.bullet, 10);
        context.strokeStyle = PALETTE.bullet;
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(b.x, b.y + 8);
        context.lineTo(b.x, b.y - 8);
        context.stroke();
        noGlow();
      } else {
        glow(PALETTE.enemyBullet, 12);
        context.fillStyle = PALETTE.enemyBullet;
        context.beginPath();
        context.arc(b.x, b.y, b.radius, 0, TWO_PI);
        context.fill();
        noGlow();
      }
    }

    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;

    drawPlayer(state);

    for (const f of state.floaters) {
      if (!f.active) continue;
      context.globalAlpha = Math.max(0, Math.min(1, f.life / (f.maxLife * 0.6)));
      text(f.text, f.x, f.y, 20, f.color, 'center', 800);
    }
    context.globalAlpha = 1;

    // The wave banner: big, centred, fading with its timer.
    if (state.bannerTimer > 0 && state.banner) {
      const alpha = Math.min(1, state.bannerTimer / 0.6);
      context.globalAlpha = alpha;
      glow(PALETTE.player, 24);
      text(state.banner, FIELD.width / 2, 300, 64, PALETTE.text, 'center', 900, 6);
      noGlow();
      context.globalAlpha = 1;
    }
  }

  /** Score top centre, lives top left, wave top right: readable at a glance. */
  function drawHud(state) {
    // Lives: little ships, filled while alive, hollow once spent.
    for (let life = 0; life < LIVES; life += 1) {
      drawShipIcon(40 + life * 32, 34, 11, PALETTE.player, life < state.lives);
    }
    if (state.player.shield) {
      glow(PALETTE.shield, 8);
      text('SHIELD', 24, 66, 15, PALETTE.shield, 'left', 800, 2);
      noGlow();
    }
    // Power-up timers, as thin bars under the lives.
    let barY = 76;
    if (state.player.rapidTimer > 0) {
      text('RAPID', 24, barY + 11, 13, PALETTE.rapid, 'left', 800, 1);
      context.fillStyle = 'rgba(255, 234, 0, 0.25)';
      context.fillRect(88, barY, 70, 7);
      context.fillStyle = PALETTE.rapid;
      context.fillRect(88, barY, 70 * (state.player.rapidTimer / 8), 7);
      barY += 20;
    }
    if (state.player.magnetTimer > 0) {
      text('MAGNET', 24, barY + 11, 13, PALETTE.magnet, 'left', 800, 1);
      context.fillStyle = 'rgba(179, 136, 255, 0.25)';
      context.fillRect(88, barY, 70, 7);
      context.fillStyle = PALETTE.magnet;
      context.fillRect(88, barY, 70 * (state.player.magnetTimer / 8), 7);
    }

    // Score, top centre, big.
    glow(PALETTE.player, 12);
    text(scoreLabel(state.score), FIELD.width / 2, 46, 36, PALETTE.text, 'center', 900, 2);
    noGlow();
    // The combo pays for risk: show it under the score while it lives.
    if (state.multiplier > 1) {
      glow(PALETTE.gold, 10);
      text(comboLabel(state.multiplier), FIELD.width / 2, 76, 22, PALETTE.gold, 'center', 800, 2);
      noGlow();
    }

    // Wave, top right.
    text(waveLabel(state.wave), FIELD.width - 24, 46, 30, PALETTE.drone, 'right', 900, 2);
  }

  function drawPanel(title, lines, prompt, titleColor = PALETTE.text) {
    const height = 150 + lines.length * PANEL.line + 74;
    const width = PANEL.width;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, width, height, 14);
    context.fill();
    context.stroke();
    glow(titleColor, 22);
    text(title, FIELD.width / 2, y + 78, 52, titleColor, 'center', 900, 4);
    noGlow();
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 132 + index * PANEL.line, 21, PALETTE.muted, 'center', 600);
    }
    text(prompt, FIELD.width / 2, y + height - 34, 23, PALETTE.gold, 'center', 700);
  }

  const TITLE_LINES = [
    'Dodge the rocks. Hunt the drones. Ride the combo.',
    'Steer with WASD or arrows — or the mouse. The ship fires on its own.',
    'Stars feed your combo. Near misses pay. Grab S, R and M power-ups.',
    '',
  ];
  const PAUSED_LINES = ['The rocks will wait for you.'];
  const OVER_LINES = ['', ''];

  /** Paint one frame: the field, then the HUD, then a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Screen shake, from the world's own clock so a frame is repeatable.
    const shake = state.shake;
    const ox = shake > 0 ? Math.sin(state.elapsed * 127.1) * shake * 0.5 : 0;
    const oy = shake > 0 ? Math.cos(state.elapsed * 311.7) * shake * 0.5 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + ox * view.scale, view.y + oy * view.scale);
    drawField(state);
    drawHud(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = bestLabel(best);
      drawPanel('NEON DRIFT', TITLE_LINES, 'Press Space or click to launch', PALETTE.player);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', PAUSED_LINES, 'Press P to resume', PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      drawPanel('GAME OVER', OVER_LINES, 'Press R to restart instantly', PALETTE.drone);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

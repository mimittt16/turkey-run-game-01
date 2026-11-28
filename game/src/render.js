// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Warm autumn dusk in the farmyard and barn, a warm tiled kitchen for the last
// stage; every sprite is drawn in canvas, no images. Text that holds a number is rebuilt
// only when the number changes, so a frame allocates nothing.

import { FIELD, FONT, LIVES, METRE_PX, PALETTE, STAGES, TOTAL_DISTANCE } from './config.js';
import { KIND_BALE, KIND_BEAM, KIND_CORN, KIND_FENCE, KIND_HAY, KIND_OVEN, KIND_PIE, KIND_PIN, KIND_THROWN } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER_CAUGHT = 'over-caught';
export const SCREEN_OVER_ESCAPED = 'over-escaped';

const PANEL = { width: 660, top: 150, line: 34, bottom: 76 };
const HEART_SIZE = 22;
const HEART_GAP = 8;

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
  const distanceLabel = cachedLabel('');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const bestDistanceLabel = cachedLabel('Best distance ');
  const gapLabel = cachedLabel('');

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

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  /** The turkey: a fanned tail in three autumn colours, a brown body, a worried eye. */
  function drawTurkey(player, phase) {
    const cx = player.x + player.width / 2;
    const base = player.y + player.height;
    const ducking = player.ducking || player.hidden;
    const squash = ducking ? 0.62 : 1;
    const bob = player.grounded && !ducking ? Math.sin(phase) * 2 : 0;
    // Tail fan, behind the body.
    for (let i = 0; i < 3; i += 1) {
      context.fillStyle = PALETTE.tail[i];
      context.beginPath();
      context.arc(cx - 6, base - 14 * squash, player.width * (0.66 - i * 0.13), Math.PI * 1.05, Math.PI * 1.95);
      context.fill();
    }
    // Body.
    context.fillStyle = PALETTE.turkey;
    context.beginPath();
    context.ellipse(cx + 4, base - 26 * squash + bob, player.width * 0.34, player.height * 0.42 * squash, 0, 0, Math.PI * 2);
    context.fill();
    // Wing.
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(cx + 2, base - 24 * squash + bob, player.width * 0.2, player.height * 0.24 * squash, -0.4, 0, Math.PI * 2);
    context.fill();
    // Head, beak, wattle, worried eye.
    const hx = cx + 22;
    const hy = base - 52 * squash + bob;
    context.fillStyle = PALETTE.head;
    context.beginPath();
    context.arc(hx, hy, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.beak;
    context.beginPath();
    context.moveTo(hx + 10, hy - 2);
    context.lineTo(hx + 24, hy + 3);
    context.lineTo(hx + 10, hy + 7);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.wattle;
    context.beginPath();
    context.ellipse(hx + 8, hy + 10, 4, 7, 0.3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#fff';
    context.beginPath();
    context.arc(hx + 4, hy - 3, 4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.eye;
    context.beginPath();
    context.arc(hx + 5, hy - 3, 2, 0, Math.PI * 2);
    context.fill();
    // Legs: two stepping lines while running, tucked while airborne.
    context.strokeStyle = PALETTE.beak;
    context.lineWidth = 3;
    if (player.grounded && !ducking) {
      const step = Math.sin(phase) * 8;
      context.beginPath();
      context.moveTo(cx - 2, base - 6);
      context.lineTo(cx - 2 + step, base + 2);
      context.moveTo(cx + 10, base - 6);
      context.lineTo(cx + 10 - step, base + 2);
      context.stroke();
    }
    // A "!" of panic on a near miss is drawn by the caller via state.
  }

  /** The farmer: straw hat, red shirt, blue overalls, pumping legs. */
  function drawFarmer(x, searching, phase) {
    const base = FIELD.groundY;
    const step = searching ? 0 : Math.sin(phase) * 9;
    // Legs.
    context.strokeStyle = PALETTE.farmerBoots;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x + 14, base - 34);
    context.lineTo(x + 14 + step, base);
    context.moveTo(x + 26, base - 34);
    context.lineTo(x + 26 - step, base);
    context.stroke();
    // Overalls.
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(x + 8, base - 62, 34, 30);
    // Shirt and arms.
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(x + 4, base - 78, 42, 18);
    context.fillRect(x + 2, base - 76, 8, 22);
    context.fillRect(x + 40, base - 76, 8, 22);
    // Head and hat.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(x + 25, base - 88, 12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(x + 25, base - 96, 20, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(x + 25, base - 100, 11, 7, 0, 0, Math.PI * 2);
    context.fill();
    if (searching) {
      context.fillStyle = PALETTE.panel;
      context.beginPath();
      context.arc(x + 46, base - 128, 14, 0, Math.PI * 2);
      context.fill();
      text('?', x + 46, base - 120, 22, PALETTE.text, 'center', 'bold ');
    }
  }

  function drawKnife(item) {
    const cx = item.x + item.width / 2;
    if (item.state === 'telegraph') {
      // A glint where the knife waits, and a warning where it is headed: a falling
      // knife glints at the top over its landing spot; a thrown one is hurled from
      // off-screen left, so its warning shows at the left edge.
      const glintY = item.kind === KIND_THROWN ? item.y + item.height / 2 : 26;
      const glintX = item.kind === KIND_THROWN ? 30 : cx;
      context.fillStyle = PALETTE.knifeGlint;
      context.beginPath();
      context.arc(glintX, glintY, 7, 0, Math.PI * 2);
      context.fill();
      text('!', glintX, FIELD.groundY - 8, 22, PALETTE.danger, 'center', 'bold ');
      return;
    }
    const tilt = item.state === 'stuck' ? 0.25 : 0;
    context.save();
    context.translate(cx, item.y + item.height / 2);
    context.rotate(tilt);
    context.fillStyle = PALETTE.handle;
    context.fillRect(-4, -item.height / 2, 8, item.height * 0.35);
    context.fillStyle = PALETTE.knife;
    context.beginPath();
    context.moveTo(-item.width / 2, -item.height / 2 + item.height * 0.35);
    context.lineTo(item.width / 2, -item.height / 2 + item.height * 0.35);
    context.lineTo(0, item.height / 2);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawObstacle(o) {
    if (o.kind === KIND_FENCE) {
      context.fillStyle = PALETTE.fence;
      context.fillRect(o.x, o.y, 6, o.height);
      context.fillRect(o.x + o.width - 6, o.y, 6, o.height);
      context.fillRect(o.x, o.y + 8, o.width, 8);
      context.fillRect(o.x, o.y + 34, o.width, 8);
    } else if (o.kind === KIND_BALE) {
      context.fillStyle = PALETTE.hay;
      roundRect(o.x, o.y, o.width, o.height, 12);
      context.fill();
      context.strokeStyle = PALETTE.hayDark;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(o.x + 8, o.y + 16);
      context.lineTo(o.x + o.width - 8, o.y + 16);
      context.moveTo(o.x + 8, o.y + 34);
      context.lineTo(o.x + o.width - 8, o.y + 34);
      context.stroke();
    } else if (o.kind === KIND_BEAM) {
      context.fillStyle = PALETTE.farmhouse;
      context.fillRect(o.x, o.y + o.height, 8, FIELD.groundY - o.y - o.height);
      context.fillRect(o.x + o.width - 8, o.y + o.height, 8, FIELD.groundY - o.y - o.height);
      context.fillStyle = PALETTE.fence;
      context.fillRect(o.x - 6, o.y, o.width + 12, o.height);
      text('DUCK!', o.x + o.width / 2, o.y - 10, 18, PALETTE.textLight, 'center', 'bold ');
    } else if (o.kind === KIND_OVEN) {
      context.fillStyle = PALETTE.ovenBody;
      roundRect(o.x, o.y, o.width, o.height, 8);
      context.fill();
      const phase = o.flameTimer % 4;
      const glowing = phase >= 2.6;
      context.fillStyle = glowing ? PALETTE.ovenGlow : '#7a3a12';
      roundRect(o.x + 16, o.y + 26, o.width - 32, o.height - 36, 6);
      context.fill();
      context.fillStyle = PALETTE.knifeGlint;
      context.fillRect(o.x + 12, o.y + 8, 20, 6);
      context.fillRect(o.x + o.width - 32, o.y + 8, 20, 6);
      if (phase >= 2.6 && phase < 3.2) {
        // Flame belch, telegraphed by the glow above, now roaring out of the door.
        context.fillStyle = PALETTE.flame;
        context.beginPath();
        context.moveTo(o.x + 8, o.y - 6);
        context.lineTo(o.x + o.width / 2, o.y - 110);
        context.lineTo(o.x + o.width - 8, o.y - 6);
        context.closePath();
        context.fill();
        context.fillStyle = PALETTE.flameCore;
        context.beginPath();
        context.moveTo(o.x + 22, o.y - 6);
        context.lineTo(o.x + o.width / 2, o.y - 70);
        context.lineTo(o.x + o.width - 22, o.y - 6);
        context.closePath();
        context.fill();
      }
    } else if (o.kind === KIND_PIN) {
      context.fillStyle = PALETTE.fence;
      roundRect(o.x, o.y + 8, o.width, 24, 12);
      context.fill();
      context.fillStyle = PALETTE.handle;
      context.fillRect(o.x - 10, o.y + 14, 12, 12);
      context.fillRect(o.x + o.width - 2, o.y + 14, 12, 12);
    } else if (o.kind === KIND_HAY) {
      context.fillStyle = PALETTE.hay;
      context.beginPath();
      context.arc(o.x + o.width / 2, FIELD.groundY, o.width / 2, Math.PI, 0);
      context.fill();
      context.strokeStyle = PALETTE.hayDark;
      context.lineWidth = 2;
      for (let i = -2; i <= 2; i += 1) {
        context.beginPath();
        context.moveTo(o.x + o.width / 2 + i * 14, FIELD.groundY - 12);
        context.lineTo(o.x + o.width / 2 + i * 16, FIELD.groundY - 52);
        context.stroke();
      }
    }
  }

  function drawPickup(p) {
    const bobY = p.y + Math.sin(p.bob) * 3;
    if (p.kind === KIND_CORN) {
      context.fillStyle = PALETTE.corn;
      context.beginPath();
      context.ellipse(p.x + p.width / 2, bobY + p.height / 2, p.width / 3, p.height / 2, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.cornHusk;
      context.beginPath();
      context.moveTo(p.x + 2, bobY + p.height - 4);
      context.lineTo(p.x + p.width / 2, bobY + p.height + 6);
      context.lineTo(p.x + p.width - 2, bobY + p.height - 4);
      context.closePath();
      context.fill();
    } else {
      context.fillStyle = PALETTE.pieCrust;
      context.beginPath();
      context.moveTo(p.x, bobY + p.height);
      context.lineTo(p.x + p.width, bobY + p.height);
      context.lineTo(p.x + p.width / 2, bobY);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.pie;
      context.beginPath();
      context.moveTo(p.x + 5, bobY + p.height - 4);
      context.lineTo(p.x + p.width - 5, bobY + p.height - 4);
      context.lineTo(p.x + p.width / 2, bobY + 6);
      context.closePath();
      context.fill();
    }
  }

  function drawHeart(x, y, filled) {
    context.fillStyle = filled ? PALETTE.heart : PALETTE.heartEmpty;
    context.beginPath();
    context.moveTo(x + HEART_SIZE / 2, y + HEART_SIZE * 0.9);
    context.bezierCurveTo(x, y + HEART_SIZE * 0.45, x + 2, y, x + HEART_SIZE * 0.3, y + HEART_SIZE * 0.18);
    context.bezierCurveTo(x + HEART_SIZE * 0.42, y + HEART_SIZE * 0.05, x + HEART_SIZE * 0.5, y + HEART_SIZE * 0.16, x + HEART_SIZE / 2, y + HEART_SIZE * 0.3);
    context.bezierCurveTo(x + HEART_SIZE * 0.5, y + HEART_SIZE * 0.16, x + HEART_SIZE * 0.58, y + HEART_SIZE * 0.05, x + HEART_SIZE * 0.7, y + HEART_SIZE * 0.18);
    context.bezierCurveTo(x + HEART_SIZE - 2, y, x + HEART_SIZE, y + HEART_SIZE * 0.45, x + HEART_SIZE / 2, y + HEART_SIZE * 0.9);
    context.fill();
  }

  function drawBackground(state) {
    const scroll = state.distance * METRE_PX;
    // Sky.
    const sky = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.6, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Low sun.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(1050, 180, 54, 0, Math.PI * 2);
    context.fill();
    if (state.stage === 2) {
      // The kitchen: calm subway tiles, a window on the dusk, hanging copper pans.
      context.fillStyle = '#f2e3c9';
      context.fillRect(0, 0, FIELD.width, FIELD.groundY);
      context.strokeStyle = '#e0cba6';
      context.lineWidth = 2;
      for (let row = 0; row < 16; row += 1) {
        const y = row * 40;
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(FIELD.width, y);
        context.stroke();
        const off = (row % 2) * 60;
        for (let col = -1; col < 12; col += 1) {
          const x = col * 120 + off;
          context.beginPath();
          context.moveTo(x, y);
          context.lineTo(x, y + 40);
          context.stroke();
        }
      }
      context.fillStyle = '#7a4a2b';
      context.fillRect(120, 90, 300, 220);
      context.fillStyle = PALETTE.skyMid;
      context.fillRect(140, 110, 260, 180);
      context.fillStyle = PALETTE.sun;
      context.beginPath();
      context.arc(330, 160, 34, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#b87333';
      context.beginPath();
      context.arc(700, 130, 30, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(820, 130, 26, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#8a5a22';
      context.beginPath();
      context.arc(700, 130, 18, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(820, 130, 15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#8a6b3f';
      context.fillRect(0, 560, FIELD.width, 14);
    } else {
      // Farmyard and barn: far tree line, farmhouse or barn, fence posts.
      const far = (scroll * 0.2) % 320;
      context.fillStyle = PALETTE.farTrees;
      for (let x = -far; x < FIELD.width + 320; x += 320) {
        context.beginPath();
        context.arc(x + 80, 520, 90, Math.PI, 0);
        context.fill();
        context.beginPath();
        context.arc(x + 220, 540, 70, Math.PI, 0);
        context.fill();
      }
      const mid = (scroll * 0.45) % 1280;
      if (state.stage === 1) {
        context.fillStyle = PALETTE.barnRed;
        context.fillRect(880 - mid, 300, 360, 240);
        context.beginPath();
        context.moveTo(860 - mid, 300);
        context.lineTo(1060 - mid, 210);
        context.lineTo(1260 - mid, 300);
        context.closePath();
        context.fill();
        context.fillStyle = PALETTE.barnTrim;
        context.fillRect(1020 - mid, 420, 80, 120);
        context.fillRect(880 - mid, 300, 360, 10);
      } else {
        context.fillStyle = PALETTE.farmhouse;
        context.fillRect(820 - mid, 380, 300, 160);
        context.beginPath();
        context.moveTo(800 - mid, 380);
        context.lineTo(970 - mid, 300);
        context.lineTo(1140 - mid, 380);
        context.closePath();
        context.fill();
      }
      const near = (scroll * 0.7) % 160;
      context.fillStyle = PALETTE.fence;
      for (let x = -near; x < FIELD.width + 160; x += 160) {
        context.fillRect(x, 560, 8, 60);
      }
      context.fillRect(0, 572, FIELD.width, 6);
      context.fillRect(0, 596, FIELD.width, 6);
    }
    // Ground.
    context.fillStyle = state.stage === 2 ? '#a97e4f' : PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = state.stage === 2 ? '#8a6b3f' : PALETTE.grass;
    context.fillRect(0, FIELD.groundY, FIELD.width, 12);
    if (state.stage === 2) {
      context.fillStyle = '#7a5a33';
      for (let x = 0; x < FIELD.width; x += 120) context.fillRect(x, FIELD.groundY + 40, 2, 60);
    }
  }

  function drawField(state) {
    drawBackground(state);
    for (const p of state.pickups) if (p.active) drawPickup(p);
    for (const o of state.obstacles) if (o.active) drawObstacle(o);
    for (const k of state.knives) if (k.active) drawKnife(k);
    // The farmer: behind the turkey, gap metres back, visible once the gap closes.
    const farmerX = state.player.x - 60 - state.farmer.gap * 6;
    if (farmerX > -90) drawFarmer(farmerX, state.farmer.mode === 'search', state.elapsed * 10);
    const player = state.player;
    if (!player.hidden) {
      // Blink while invulnerable after a hit: hidden on every other tenth of a second.
      if (player.invulnerable === 0 || Math.floor(player.invulnerable * 10) % 2 === 1) {
        drawTurkey(player, player.runPhase);
      }
    } else {
      // Hidden: only tail feathers poke out of the haystack.
      context.fillStyle = PALETTE.tail[1];
      context.beginPath();
      context.arc(player.x + player.width / 2, FIELD.groundY - 66, 12, Math.PI, 0);
      context.fill();
    }
    for (const f of state.feathers) {
      if (!f.active) continue;
      context.fillStyle = PALETTE.feather;
      context.beginPath();
      context.ellipse(f.x, f.y, 6, 3, f.vx * 0.002, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawHud(state, muted) {
    // A dark band behind the HUD so white text reads on the light kitchen tiles too.
    context.fillStyle = 'rgba(20, 12, 6, 0.28)';
    context.fillRect(0, 0, FIELD.width, 124);
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 16, 28, PALETTE.textLight, 'left', 'bold ');
    // Distance bar with stage ticks.
    const barW = 420;
    const barX = (FIELD.width - barW) / 2;
    const barY = 18;
    context.fillStyle = PALETTE.barBack;
    roundRect(barX, barY, barW, 18, 9);
    context.fill();
    context.fillStyle = PALETTE.barFill;
    const frac = Math.min(1, state.distance / TOTAL_DISTANCE);
    if (frac > 0) {
      roundRect(barX, barY, Math.max(18, barW * frac), 18, 9);
      context.fill();
    }
    context.fillStyle = PALETTE.textLight;
    context.fillRect(barX + (barW * 800) / TOTAL_DISTANCE - 1, barY - 3, 2, 24);
    context.fillRect(barX + (barW * 1600) / TOTAL_DISTANCE - 1, barY - 3, 2, 24);
    text(distanceLabel(`${Math.floor(state.distance)} / ${TOTAL_DISTANCE} m`), FIELD.width / 2, 42, 18, PALETTE.textLight, 'center');
    text(STAGES[state.stage].name, FIELD.width / 2, 62, 16, PALETTE.textLight, 'center');
    // Farmer gap meter.
    const gapW = 200;
    const gapX = (FIELD.width - gapW) / 2;
    const gapY = 86;
    context.fillStyle = PALETTE.barBack;
    roundRect(gapX, gapY, gapW, 10, 5);
    context.fill();
    const gapFrac = Math.max(0, state.farmer.gap / 70);
    context.fillStyle = state.farmer.gap < 15 ? PALETTE.barFarmer : state.farmer.gap < 30 ? '#e8873a' : PALETTE.barFill;
    if (gapFrac > 0) {
      roundRect(gapX, gapY, Math.max(10, gapW * gapFrac), 10, 5);
      context.fill();
    }
    text(gapLabel(`FARMER ${Math.round(state.farmer.gap)} m`), FIELD.width / 2, 100, 14, PALETTE.textLight, 'center');
    // Lives as hearts, top right.
    const firstHeart = FIELD.width - 24 - LIVES * (HEART_SIZE + HEART_GAP) + HEART_GAP;
    for (let life = 0; life < LIVES; life += 1) {
      drawHeart(firstHeart + life * (HEART_SIZE + HEART_GAP), 18, life < state.lives);
    }
    text(muted ? 'M: muted' : 'M: sound on', FIELD.width - 24, 48, 14, PALETTE.textLight, 'right');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    roundRect(x, y, PANEL.width, height, 16);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 52, PALETTE.text, 'center', 'bold ');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.danger, 'center', 'bold ');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, bestDistance, muted) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'A turkey, a farmer, an oven and a carving knife.',
        'Run 2,400 m to the forest gate. Jump the fences,',
        'duck the beams, hide in the haystacks, grab the corn.',
        '← → steer · Space / click jump · ↓ duck & hide',
        'P pause · M mute · R restart',
        // A fresh profile has no best yet: say so instead of showing two zero lines.
        ...(best > 0 || bestDistance > 0
          ? [bestLabel(best), bestDistanceLabel(`${bestDistance} m`)]
          : ['No runs yet — be the first to escape!']),
      ];
      drawPanel('GOBBLE RUN', lines, 'Press Space or click to start');
      // The turkey and the farmer flank the panel, so the cover reads at a glance.
      drawFarmer(130, false, 0);
      drawTurkey({ x: 1040, y: FIELD.groundY - 64, width: 64, height: 64, grounded: true, ducking: false, hidden: false, runPhase: 0 }, 0);
      return;
    }
    drawHud(state, muted);
    if (state.stageBanner > 0) {
      context.globalAlpha = Math.min(1, state.stageBanner);
      text(STAGES[state.stage].name, FIELD.width / 2, 200, 44, PALETTE.textLight, 'center', 'bold ');
      context.globalAlpha = 1;
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The farmer waits for no turkey, but he will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER_CAUGHT) {
      const lines = [finalLabel(state.score), bestLabel(best), ''];
      drawPanel('CAUGHT FOR DINNER', lines, 'Press Space or click to run again');
    } else if (screen === SCREEN_OVER_ESCAPED) {
      // The forest gate at the right: the way out the turkey ran for.
      context.fillStyle = PALETTE.nearTrees;
      context.beginPath();
      context.arc(1150, 560, 110, Math.PI, 0);
      context.fill();
      context.fillStyle = PALETTE.barFill;
      context.fillRect(1086, 500, 128, 120);
      context.fillStyle = '#6b4423';
      context.fillRect(1076, 470, 16, 150);
      context.fillRect(1208, 470, 16, 150);
      context.fillRect(1066, 460, 158, 16);
      const lines = [finalLabel(state.score), bestLabel(best), 'Thanksgiving is cancelled (for you).'];
      drawPanel('ESCAPED!', lines, 'Press Space or click to run again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

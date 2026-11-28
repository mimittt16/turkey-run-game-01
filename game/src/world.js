// The game's rules and state, with no drawing and no browser in it: the turkey's run, the
// farmer's chase, obstacles, knives, pickups, stages, distance, score and lives. step()
// advances one fixed step and returns what happened as bit flags, so the caller can react
// (sound, announcements) without the world knowing about screens or sound. Pools are
// allocated once at boot; nothing here allocates while playing.

import { CORN, FARMER, FIELD, KNIFE, LIVES, METRE_PX, OBSTACLE, PIE, PLAYER, POOLS, SCROLL, STAGES, TOTAL_DISTANCE } from './config.js';
import { pick } from './random.js';

export const KIND_FENCE = 'fence';
export const KIND_BALE = 'bale';
export const KIND_BEAM = 'beam';
export const KIND_OVEN = 'oven';
export const KIND_PIN = 'pin';
export const KIND_HAY = 'hay';
export const KIND_FALL = 'fall';
export const KIND_THROWN = 'thrown';
export const KIND_CORN = 'corn';
export const KIND_PIE = 'pie';

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_PIE = 4;
export const EVENT_OVER = 8;
export const EVENT_ESCAPED = 16;
export const EVENT_STAGE = 32;
export const EVENT_HIDE = 64;
export const EVENT_UNHIDE = 128;

const OVEN_PERIOD = 4;
const OVEN_TELEGRAPH = 2.6;
const OVEN_FLAME_END = 3.2;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const player = {
    x: PLAYER.anchorX, y: FIELD.groundY - PLAYER.height, width: PLAYER.width, height: PLAYER.height,
    vy: 0, grounded: true, ducking: false, hidden: false, flapUsed: false,
    invulnerable: 0, runPhase: 0, hideTimer: 0,
  };
  const farmer = { gap: FARMER.gapStart, mode: 'chase', searchTimer: 0 };
  const obstacles = [];
  for (let i = 0; i < POOLS.obstacles; i += 1) {
    obstacles.push({ active: false, kind: KIND_FENCE, x: 0, y: 0, width: 0, height: 0, flameTimer: 0 });
  }
  const knives = [];
  for (let i = 0; i < POOLS.knives; i += 1) {
    knives.push({ active: false, kind: KIND_FALL, x: 0, y: 0, width: 26, height: 46, vx: 0, vy: 0, state: 'telegraph', timer: 0 });
  }
  const pickups = [];
  for (let i = 0; i < POOLS.pickups; i += 1) {
    pickups.push({ active: false, kind: KIND_CORN, x: 0, y: 0, width: CORN.size, height: CORN.size, bob: 0 });
  }
  const feathers = [];
  for (let i = 0; i < POOLS.feathers; i += 1) {
    feathers.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  }
  const state = {
    player, farmer, obstacles, knives, pickups, feathers,
    distance: 0, bonus: 0, score: 0, lives: LIVES, stage: 0, stageBanner: 0,
    scroll: SCROLL.base, elapsed: 0, over: null,
    obstacleTimer: 1.2, knifeTimer: 1.6, cornTimer: 0.8, pieTimer: 6,
  };

  function reset() {
    player.x = PLAYER.anchorX;
    player.y = FIELD.groundY - PLAYER.height;
    player.width = PLAYER.width;
    player.height = PLAYER.height;
    player.vy = 0;
    player.grounded = true;
    player.ducking = false;
    player.hidden = false;
    player.flapUsed = false;
    player.invulnerable = 0;
    player.runPhase = 0;
    player.hideTimer = 0;
    farmer.gap = FARMER.gapStart;
    farmer.mode = 'chase';
    farmer.searchTimer = 0;
    for (const o of obstacles) o.active = false;
    for (const k of knives) k.active = false;
    for (const p of pickups) p.active = false;
    for (const f of feathers) f.active = false;
    state.distance = 0;
    state.bonus = 0;
    state.score = 0;
    state.lives = LIVES;
    state.stage = 0;
    state.stageBanner = 2;
    state.scroll = SCROLL.base;
    state.elapsed = 0;
    state.over = null;
    state.obstacleTimer = 1.2;
    state.knifeTimer = 1.6;
    state.cornTimer = 0.8;
    state.pieTimer = 6;
  }

  function stageOf(distance) {
    if (distance >= STAGES[1].until) return 2;
    if (distance >= STAGES[0].until) return 1;
    return 0;
  }

  function scrollSpeed(direction) {
    let speed = SCROLL.base + state.stage * SCROLL.perStage;
    if (direction > 0) speed += SCROLL.sprint;
    else if (direction < 0) speed -= SCROLL.slow;
    return speed;
  }

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function rightmostObstacleX() {
    let x = -1;
    for (const o of obstacles) if (o.active && o.x > x) x = o.x;
    return x;
  }

  function spawnObstacle() {
    const slot = free(obstacles);
    if (slot === null) return;
    if (rightmostObstacleX() > FIELD.width - OBSTACLE.minSpacingPx) return;
    const roll = random();
    let kind = KIND_FENCE;
    if (state.stage === 0) kind = roll < 0.4 ? KIND_FENCE : roll < 0.75 ? KIND_BALE : KIND_HAY;
    else if (state.stage === 1) kind = roll < 0.3 ? KIND_FENCE : roll < 0.55 ? KIND_BALE : roll < 0.8 ? KIND_BEAM : KIND_HAY;
    else kind = roll < 0.3 ? KIND_OVEN : roll < 0.55 ? KIND_PIN : roll < 0.75 ? KIND_BEAM : KIND_FENCE;
    slot.active = true;
    slot.kind = kind;
    slot.x = FIELD.width + 40;
    slot.flameTimer = random() * OVEN_PERIOD;
    if (kind === KIND_FENCE) { slot.width = 40; slot.height = 70; }
    else if (kind === KIND_BALE) { slot.width = 70; slot.height = 55; }
    else if (kind === KIND_BEAM) { slot.width = 70; slot.height = 55; }
    else if (kind === KIND_OVEN) { slot.width = 80; slot.height = 80; }
    else if (kind === KIND_PIN) { slot.width = 60; slot.height = 40; }
    else { slot.width = 90; slot.height = 70; }
    slot.y = kind === KIND_BEAM ? FIELD.groundY - 110 : FIELD.groundY - slot.height;
  }

  function spawnKnife() {
    const slot = free(knives);
    if (slot === null) return;
    slot.active = true;
    slot.state = 'telegraph';
    slot.timer = KNIFE.telegraphSeconds;
    if (state.stage === 2 && random() < 0.35) {
      // The farmer hurls one ahead on a flat arc.
      slot.kind = KIND_THROWN;
      slot.x = player.x - 280;
      slot.y = FIELD.groundY - 260;
      slot.vx = KNIFE.throwSpeed;
      slot.vy = 10;
    } else {
      slot.kind = KIND_FALL;
      slot.x = 150 + random() * (FIELD.width - 220);
      slot.y = -60;
      slot.vx = 0;
      slot.vy = 0;
    }
  }

  function spawnPickup(kind) {
    const slot = free(pickups);
    if (slot === null) return;
    slot.active = true;
    slot.kind = kind;
    slot.width = kind === KIND_PIE ? PIE.size : CORN.size;
    slot.height = slot.width;
    slot.x = FIELD.width + 30;
    // Half the pickups sit on the ground, half float above an obstacle's jump arc.
    slot.y = random() < 0.5 ? FIELD.groundY - slot.height : FIELD.groundY - 150 - random() * 60;
    slot.bob = random() * 6.28;
  }

  function burstFeathers() {
    let made = 0;
    for (const f of feathers) {
      if (made >= 8) break;
      if (f.active) continue;
      f.active = true;
      f.x = player.x + player.width / 2;
      f.y = player.y + player.height / 2;
      f.vx = (random() - 0.5) * 320;
      f.vy = -random() * 260 - 60;
      f.life = 0.7 + random() * 0.4;
      made += 1;
    }
  }

  function applyHit() {
    state.lives -= 1;
    player.invulnerable = PLAYER.invulnerable;
    farmer.gap = Math.max(0, farmer.gap - FARMER.surgeMetres);
    burstFeathers();
    if (state.lives <= 0 || farmer.gap <= 0) {
      state.over = 'caught';
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  /**
   * One fixed step. `input` is { direction (-1/0/1), jump (pressed this step), jumpHeld, duck }.
   * With `harmless` set (the title screen's backdrop) things move but nothing touches the
   * player and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    if (state.over !== null) return events;
    state.elapsed += dt;

    const stage = stageOf(state.distance);
    if (stage !== state.stage) {
      state.stage = stage;
      state.stageBanner = 2;
      events |= EVENT_STAGE;
    }
    if (state.stageBanner > 0) state.stageBanner -= dt;

    // --- the turkey ---
    if (input.jump) {
      if (player.grounded) {
        player.vy = -PLAYER.jumpVel;
        player.grounded = false;
        player.flapUsed = false;
      } else if (!player.flapUsed) {
        player.vy = -PLAYER.flapVel;
        player.flapUsed = true;
      }
    }
    if (!input.jumpHeld && player.vy < -300) player.vy = -300;
    player.vy += PLAYER.gravity * dt;
    player.y += player.vy * dt;
    if (player.y >= FIELD.groundY - player.height) {
      player.y = FIELD.groundY - player.height;
      player.vy = 0;
      player.grounded = true;
    } else {
      player.grounded = false;
    }
    if (player.grounded) player.flapUsed = false;

    const wantDuck = input.duck && player.grounded;
    player.ducking = wantDuck && !player.hidden;
    player.height = player.ducking ? PLAYER.duckHeight : PLAYER.height;
    if (player.grounded) player.y = FIELD.groundY - player.height;

    // Horizontal steering: drift back toward the anchor when no key is held.
    if (input.direction !== 0) {
      player.x += input.direction * PLAYER.moveSpeed * dt;
    } else if (!player.hidden) {
      const pull = PLAYER.anchorX - player.x;
      player.x += Math.max(-PLAYER.moveSpeed * dt, Math.min(PLAYER.moveSpeed * dt, pull * 2 * dt));
    }
    player.x = Math.max(PLAYER.minX, Math.min(PLAYER.maxX, player.x));
    if (player.grounded) player.runPhase += dt * (state.scroll / 40);

    // --- hiding in a haystack ---
    if (!player.hidden && wantDuck) {
      for (const o of obstacles) {
        if (o.active && o.kind === KIND_HAY && overlaps(player, o)) {
          player.hidden = true;
          player.hideTimer = 0;
          farmer.mode = 'search';
          farmer.searchTimer = FARMER.searchSeconds;
          events |= EVENT_HIDE;
          break;
        }
      }
    }
    if (player.hidden) {
      player.hideTimer += dt;
      if (player.hideTimer >= PLAYER.hideMax || !input.duck) {
        player.hidden = false;
        events |= EVENT_UNHIDE;
      }
    }

    // --- the farmer ---
    if (player.hidden) {
      // He cannot see the turkey: the gap freezes while he searches.
      if (farmer.mode === 'search') {
        farmer.searchTimer -= dt;
        if (farmer.searchTimer <= 0) farmer.mode = 'chase';
      }
    } else {
      farmer.gap = Math.min(FARMER.gapMax, farmer.gap + FARMER.widenPerSecond * dt);
      farmer.mode = 'chase';
    }

    // --- scrolling and distance ---
    const speed = player.hidden ? 0 : scrollSpeed(input.direction);
    state.scroll = speed;
    if (!harmless) {
      state.distance += (speed * dt) / METRE_PX;
      state.score = Math.floor(state.distance) + state.bonus;
    }

    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    // --- spawning ---
    state.obstacleTimer -= dt;
    if (state.obstacleTimer <= 0) {
      spawnObstacle();
      const base = OBSTACLE.interval + state.stage * OBSTACLE.intervalPerStage;
      state.obstacleTimer = Math.max(OBSTACLE.minInterval, base) + random() * OBSTACLE.intervalJitter;
    }
    state.knifeTimer -= dt;
    if (state.knifeTimer <= 0) {
      spawnKnife();
      const base = KNIFE.interval + state.stage * KNIFE.intervalPerStage;
      state.knifeTimer = Math.max(KNIFE.minInterval, base) + random() * 0.6;
    }
    state.cornTimer -= dt;
    if (state.cornTimer <= 0) {
      spawnPickup(KIND_CORN);
      state.cornTimer = CORN.interval + random() * CORN.intervalJitter;
    }
    state.pieTimer -= dt;
    if (state.pieTimer <= 0) {
      spawnPickup(KIND_PIE);
      state.pieTimer = PIE.interval + random() * PIE.intervalJitter;
    }

    // --- obstacles scroll left; ovens cycle their flame ---
    for (const o of obstacles) {
      if (!o.active) continue;
      o.x -= speed * dt;
      if (o.kind === KIND_OVEN) o.flameTimer += dt;
      if (o.x + o.width < -60) o.active = false;
    }

    // --- knives ---
    for (const k of knives) {
      if (!k.active) continue;
      if (k.state === 'telegraph') {
        k.timer -= dt;
        if (k.timer <= 0) {
          k.state = 'falling';
          if (k.kind === KIND_FALL) k.vy = KNIFE.fallSpeed + state.stage * KNIFE.fallSpeedPerStage;
        }
        continue;
      }
      if (k.state === 'falling') {
        if (k.kind === KIND_THROWN) {
          k.x += k.vx * dt;
          k.vy += 900 * dt;
        }
        k.y += k.vy * dt;
        if (k.y >= FIELD.groundY - k.height) {
          k.y = FIELD.groundY - k.height;
          k.state = 'stuck';
          k.timer = KNIFE.stuckSeconds;
          if (!harmless) state.bonus += KNIFE.dodgePoints;
        }
        continue;
      }
      k.timer -= dt;
      if (k.timer <= 0) k.active = false;
    }

    // --- pickups drift left with the world ---
    for (const p of pickups) {
      if (!p.active) continue;
      p.x -= speed * dt;
      p.bob += dt * 4;
      if (p.x + p.width < -40) p.active = false;
    }

    // --- feathers ---
    for (const f of feathers) {
      if (!f.active) continue;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 600 * dt;
      f.life -= dt;
      if (f.life <= 0) f.active = false;
    }

    if (harmless) return events;

    // --- collisions: a forgiving hitbox, narrower than the drawn turkey, so a jump that
    // visually clears an obstacle clears it in the rules too. Pickups keep the full box.
    const box = { x: player.x + 12, y: player.y + 4, width: player.width - 24, height: player.height - 4 };
    if (player.invulnerable === 0 && !player.hidden) {
      for (const o of obstacles) {
        if (!o.active || o.kind === KIND_HAY) continue;
        const hitBox = o.kind === KIND_BEAM
          ? { x: o.x, y: o.y, width: o.width, height: o.height }
          : o;
        // A beam only catches a standing turkey; ducking slides under it.
        if (o.kind === KIND_BEAM && player.ducking) continue;
        if (overlaps(box, hitBox)) {
          events |= applyHit();
          break;
        }
        if (o.kind === KIND_OVEN) {
          const phase = o.flameTimer % OVEN_PERIOD;
          if (phase >= OVEN_TELEGRAPH && phase < OVEN_FLAME_END) {
            const flame = { x: o.x + 8, y: o.y - 70, width: o.width - 16, height: 70 };
            if (overlaps(box, flame)) {
              events |= applyHit();
              break;
            }
          }
        }
      }
      if (state.over === null) {
        for (const k of knives) {
          if (!k.active || k.state === 'telegraph') continue;
          if (overlaps(box, k)) {
            k.active = false;
            events |= applyHit();
            break;
          }
        }
      }
    }
    if (state.over === null && !player.hidden) {
      for (const p of pickups) {
        if (!p.active) continue;
        if (overlaps(box, p)) {
          p.active = false;
          if (p.kind === KIND_CORN) {
            state.bonus += CORN.points;
            events |= EVENT_CORN;
          } else {
            state.bonus += PIE.points;
            events |= EVENT_PIE;
          }
        }
      }
    }

    if (state.over === null && state.distance >= TOTAL_DISTANCE) {
      state.over = 'escaped';
      events |= EVENT_ESCAPED;
    }
    if (farmer.gap <= 0 && state.over === null) {
      state.over = 'caught';
      events |= EVENT_OVER;
    }
    state.score = Math.floor(state.distance) + state.bonus;
    return events;
  }

  reset();
  return {
    state, reset, step, stageOf,
    stageName() {
      return STAGES[state.stage].name;
    },
    /** Test hooks: force a hit, a distance or a gap without playing. */
    debug: {
      hit() {
        return applyHit();
      },
      setDistance(d) {
        state.distance = d;
      },
      setGap(g) {
        farmer.gap = g;
      },
      setLives(n) {
        state.lives = n;
      },
    },
  };
}

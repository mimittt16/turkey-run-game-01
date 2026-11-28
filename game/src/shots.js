// The screenshot scenes behind ?shot=title|farm|kitchen|escaped|caught. Each one plays the
// real rules forward from a fresh world for a fixed stretch, steered by a simple autopilot
// (jump the ground obstacles, duck the beams, sidestep the knives, chase the corn), so the
// frame is what a real run looks like and the same seed always gives the same frame. The
// farm and kitchen shots also pull the farmer into view, so the chase reads in the picture.

import { FIELD, KNIFE, PLAYER, STEP } from './config.js';
import { EVENT_ESCAPED, EVENT_OVER } from './world.js';
import { SCREEN_OVER_CAUGHT, SCREEN_OVER_ESCAPED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 5;
const FARM_SECONDS = 14;
const LIMIT_SECONDS = 600;
const KITCHEN_DISTANCE = 1750;

/** The autopilot's steering: look ahead, jump what must be jumped, duck what must be ducked. */
export function makeAutopilot() {
  let holdJump = 0;
  return function autopilot(state) {
    const player = state.player;
    const front = player.x + player.width;
    let direction = 0;
    let jump = false;
    let duck = false;

    // The nearest ground obstacle ahead of the turkey; one is only "passed" once its
    // right edge is behind the turkey's left edge — before that it still collides.
    let threat = null;
    for (const o of state.obstacles) {
      if (!o.active || o.kind === 'hay') continue;
      if (o.x + o.width < player.x) continue;
      if (threat === null || o.x < threat.x) threat = o;
    }
    if (threat !== null) {
      const gap = threat.x - front;
      if (threat.kind === 'beam') {
        if (gap < 220) duck = true;
      } else if (player.grounded) {
        // Jump late, not early: the jump's high arc only clears the obstacle inside a
        // short window, and the wide oven needs an even later jump than a fence.
        const trigger = threat.kind === 'oven' ? 55 : 100;
        if (gap < trigger) {
          jump = true;
          // Hold the jump through the rise: a cut-short jump lands on the obstacle.
          holdJump = 0.5;
        }
      } else if (player.vy > 0 && !player.flapUsed && gap > 20 && gap < 200) {
        // Still descending toward an obstacle that is still ahead: flap for extra airtime.
        // Once the obstacle is under the turkey, flapping only delays the landing onto it.
        jump = true;
      }
    }
    if (holdJump > 0) {
      holdJump -= STEP;
    }

    // A knife that will land on the turkey: sidestep it.
    for (const k of state.knives) {
      if (!k.active || k.state === 'telegraph') continue;
      let landX = k.x + k.width / 2;
      let landIn = Infinity;
      if (k.kind === 'fall') {
        landIn = (FIELD.groundY - k.height - k.y) / Math.max(1, k.vy);
      } else {
        // A thrown knife arcs down: solve where it meets the ground, and when.
        const drop = (FIELD.groundY - k.height) - k.y;
        const disc = k.vy * k.vy + 2 * 900 * drop;
        landIn = disc <= 0 ? Infinity : (-k.vy + Math.sqrt(disc)) / 900;
        landX = k.x + k.vx * landIn;
      }
      if (landIn < 0.8 && Math.abs(landX - (player.x + player.width / 2)) < player.width / 2 + 30) {
        // Sidestep away from where it lands — and if the turkey is already pinned
        // against the edge in that direction, go the other way instead.
        const centre = player.x + player.width / 2;
        let away = landX > centre ? -1 : 1;
        if (away === 1 && player.x >= PLAYER.maxX - 10) away = -1;
        if (away === -1 && player.x <= PLAYER.minX + 10) away = 1;
        direction = away;
        break;
      }
    }

    // Chase the nearest pickup ahead when nothing is about to hit the turkey — and
    // never chase one into an obstacle: with a threat close, stay near the anchor.
    if (direction === 0 && !jump && !duck) {
      const nearThreat = threat !== null && (threat.x - front) < 400;
      if (!nearThreat) {
        let target = null;
        for (const p of state.pickups) {
          if (!p.active) continue;
          if (p.x < front - 20) continue;
          if (target === null || p.x < target.x) target = p;
        }
        if (target !== null) {
          const centre = player.x + player.width / 2;
          // Chase only inside a band around the anchor: camping at an edge leaves
          // no room to sidestep a knife.
          if (target.x + target.width / 2 > centre + 10 && player.x < 480) direction = 1;
          else if (target.x + target.width / 2 < centre - 10 && player.x > 200) direction = -1;
        }
      }
    }
    return { direction, jump, jumpHeld: holdJump > 0, duck };
  };
}

function playForward(world, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, pilot(world.state), false);
    if (events & (EVENT_OVER | EVENT_ESCAPED)) break;
  }
}

function playToDistance(world, metres, pilot) {
  const steps = Math.round(LIMIT_SECONDS / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, pilot(world.state), false);
    if (events & (EVENT_OVER | EVENT_ESCAPED)) break;
    if (world.state.distance >= metres) break;
  }
}

/**
 * Set `world` to the named scene (title, farm, kitchen, escaped or caught; any other name is
 * title) and return the screen to draw over it and the best score and distance to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'farm' && name !== 'kitchen' && name !== 'escaped' && name !== 'caught') {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) {
      world.step(STEP, { direction: 0, jump: false, jumpHeld: false, duck: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0, bestDistance: 0 };
  }
  if (name === 'caught') {
    // A hurried player who never jumps or ducks: the farmer catches up fast.
    const idle = () => ({ direction: 0, jump: false, jumpHeld: false, duck: false });
    playForward(world, LIMIT_SECONDS, idle);
    return { screen: SCREEN_OVER_CAUGHT, best: world.state.score, bestDistance: Math.floor(world.state.distance) };
  }
  const pilot = makeAutopilot();
  if (name === 'farm') {
    playForward(world, FARM_SECONDS, pilot);
    world.debug.setGap(18);
    return { screen: SCREEN_PLAY, best: world.state.score, bestDistance: Math.floor(world.state.distance) };
  }
  if (name === 'kitchen') {
    playToDistance(world, KITCHEN_DISTANCE, pilot);
    world.debug.setGap(20);
    // Frame the shot: a glowing oven and a falling knife must be in view, so if the
    // run's own spawns did not put them there, stage them (both are real game entities).
    const hasOven = world.state.obstacles.some((o) => o.active && o.kind === 'oven' && o.x > 500 && o.x < 1250);
    if (!hasOven) {
      const slot = world.state.obstacles.find((o) => !o.active);
      if (slot) {
        slot.active = true;
        slot.kind = 'oven';
        slot.x = 950;
        slot.y = FIELD.groundY - 80;
        slot.width = 80;
        slot.height = 80;
        slot.flameTimer = 2.8;
      }
    }
    const hasKnife = world.state.knives.some((k) => k.active && k.state === 'falling');
    if (!hasKnife) {
      const slot = world.state.knives.find((k) => !k.active);
      if (slot) {
        slot.active = true;
        slot.kind = 'fall';
        slot.x = world.state.player.x + 220;
        slot.y = 60;
        slot.state = 'falling';
        slot.vy = KNIFE.fallSpeed + 2 * KNIFE.fallSpeedPerStage;
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.score, bestDistance: Math.floor(world.state.distance) };
  }
  playForward(world, LIMIT_SECONDS, pilot);
  if (world.state.over === 'escaped') {
    return { screen: SCREEN_OVER_ESCAPED, best: world.state.score, bestDistance: Math.floor(world.state.distance) };
  }
  return { screen: SCREEN_PLAY, best: world.state.score, bestDistance: Math.floor(world.state.distance) };
}

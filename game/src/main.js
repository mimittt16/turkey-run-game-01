// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, caught and escaped.
//
// ?seed=N fixes the run's pattern. ?shot=title|farm|kitchen|escaped|caught (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_DISTANCE_KEY, BEST_KEY, LIVES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CORN, EVENT_ESCAPED, EVENT_HIT, EVENT_OVER, EVENT_PIE, EVENT_STAGE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER_CAUGHT, SCREEN_OVER_ESCAPED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { isMuted, playFanfare, playGobble, playHit, playJump, playPickup, playSurge, setMuted, unlockSound } from './sound.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest(key) {
  try {
    return Number.parseInt(window.localStorage.getItem(key) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Paint synchronously, twice, and flag ready at once: a headless screenshot must
  // catch the finished frame without waiting on animation frames.
  renderer.draw(world.state, scene.screen, scene.best, scene.bestDistance, true);
  renderer.draw(world.state, scene.screen, scene.best, scene.bestDistance, true);
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest(BEST_KEY);
  let bestDistance = readBest(BEST_DISTANCE_KEY);
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    unlockSound();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    playGobble();
    announce(`Playing. ${LIVES} lives. Run 2,400 metres to the forest gate.`);
  }

  function endGame(escaped) {
    screen = escaped ? SCREEN_OVER_ESCAPED : SCREEN_OVER_CAUGHT;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(BEST_KEY, best);
    }
    const distance = Math.floor(world.state.distance);
    if (distance > bestDistance) {
      bestDistance = distance;
      saveBest(BEST_DISTANCE_KEY, bestDistance);
    }
    if (escaped) {
      playFanfare();
      announce(`Escaped! Score ${world.state.score}. Best ${best}.`);
    } else {
      announce(`Caught for dinner. Score ${world.state.score}. Best ${best}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      setMuted(!isMuted());
      announce(isMuted() ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER_CAUGHT || screen === SCREEN_OVER_ESCAPED || screen === SCREEN_PAUSED)) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER_CAUGHT || screen === SCREEN_OVER_ESCAPED)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { direction: 0, jump: false, jumpHeld: false, duck: false }, true);
      return;
    }
    const wasAirborne = !world.state.player.grounded;
    const jumped = input.takeJump();
    if (jumped) playJump(wasAirborne);
    const events = world.step(STEP, {
      direction: input.direction(),
      jump: jumped,
      jumpHeld: input.jumpHeld(),
      duck: input.duckHeld(),
    }, false);
    if (events & EVENT_HIT) {
      playHit();
      playSurge();
      announce(world.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.state.lives} lives left.`);
    }
    if (events & EVENT_CORN) playPickup(false);
    if (events & EVENT_PIE) playPickup(true);
    if (events & EVENT_STAGE) announce(`Now entering ${world.stageName()}.`);
    if (events & EVENT_ESCAPED) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
    // The run can also end between frames (a test hook, a debug hit): catch that too.
    else if (world.state.over !== null && screen === SCREEN_PLAY) {
      endGame(world.state.over === 'escaped');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, bestDistance, isMuted());
  }

  // Leaving the tab pauses a running game rather than letting the farmer catch up unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // The test hook: the CDP playtest drives the game through this handle.
  window.__game = {
    world,
    get screen() {
      return screen;
    },
    get best() {
      return best;
    },
    get muted() {
      return isMuted();
    },
    start: startGame,
  };

  announce('Gobble Run. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

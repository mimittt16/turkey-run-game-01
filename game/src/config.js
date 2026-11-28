// Every tuning number and colour for Gobble Run in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. Distance is measured in metres: 20 scrolled pixels are one metre.

export const FIELD = { width: 1280, height: 720, groundY: 620 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Scrolled pixels per metre of escape distance. */
export const METRE_PX = 20;

/** The whole run: three stages of 800 m each, ending at the forest gate. */
export const TOTAL_DISTANCE = 2400;
export const STAGES = [
  { name: 'The Farmyard', until: 800 },
  { name: 'The Barn', until: 1600 },
  { name: 'The Kitchen', until: 2400 },
];

export const PLAYER = {
  width: 64,
  height: 64,
  duckHeight: 40,
  minX: 100,
  maxX: 620,
  anchorX: 300,
  moveSpeed: 380,
  gravity: 2000,
  jumpVel: 1150,
  flapVel: 800,
  invulnerable: 1.5,
  hideMax: 3,
};

/** The farmer behind the turkey: gap in metres, widening on clean running, surging on a stumble. */
export const FARMER = {
  gapStart: 45,
  gapMax: 70,
  widenPerSecond: 0.5,
  surgeMetres: 12,
  searchSeconds: 2.5,
};

/** Scroll speed in pixels per second: base, plus a step per stage, plus sprint / minus dawdle. */
export const SCROLL = { base: 220, perStage: 50, sprint: 40, slow: 40 };

export const LIVES = 3;

export const OBSTACLE = {
  interval: 1.6,
  intervalPerStage: -0.25,
  minInterval: 0.9,
  intervalJitter: 0.5,
  minSpacingPx: 460,
};

/** Falling and thrown carving knives. */
export const KNIFE = {
  fallSpeed: 520,
  fallSpeedPerStage: 60,
  telegraphSeconds: 0.45,
  stuckSeconds: 1.2,
  throwSpeed: 560,
  throwArc: 260,
  interval: 2.2,
  intervalPerStage: -0.35,
  minInterval: 1.3,
  dodgePoints: 2,
};

export const CORN = { size: 26, points: 10, interval: 1.1, intervalJitter: 0.5 };
export const PIE = { size: 30, points: 25, interval: 9, intervalJitter: 3 };

/** Pool sizes: allocated once at boot, never grown while playing. */
export const POOLS = { obstacles: 24, knives: 16, pickups: 16, feathers: 32, haystacks: 6 };

export const PALETTE = {
  backdrop: '#3a2415',
  skyTop: '#e8873a',
  skyMid: '#f6b95c',
  skyLow: '#f9d976',
  sun: '#ffe9a8',
  farTrees: '#6d8a45',
  nearTrees: '#4c6b32',
  farmhouse: '#7a4a2b',
  barnRed: '#a63a2e',
  barnTrim: '#f2e3c9',
  fence: '#8a6b3f',
  ground: '#9a7444',
  grass: '#7da05c',
  hay: '#e8c25a',
  hayDark: '#c9a13a',
  ovenBody: '#4a4a58',
  ovenGlow: '#ff7a1a',
  flame: '#ffb347',
  flameCore: '#fff3b0',
  knife: '#d7dde6',
  knifeGlint: '#ffffff',
  handle: '#6b4423',
  corn: '#f2c94c',
  cornHusk: '#7da05c',
  pie: '#c97b2e',
  pieCrust: '#e8b25a',
  turkey: '#8a5230',
  turkeyDark: '#6b3d22',
  tail: ['#a0522d', '#d2691e', '#e8a33c'],
  head: '#f0e6d2',
  beak: '#f2994a',
  wattle: '#e5534b',
  eye: '#241a10',
  farmerShirt: '#c0392b',
  farmerOveralls: '#2e5fa3',
  farmerHat: '#e8c25a',
  farmerSkin: '#e8b88a',
  farmerBoots: '#4a3220',
  feather: '#f0e6d2',
  panel: '#fff7e6',
  panelEdge: '#c9a13a',
  text: '#241a10',
  textLight: '#fff7e6',
  muted: '#7a6a55',
  heart: '#e5534b',
  heartEmpty: '#d8c9b0',
  danger: '#c0392b',
  barBack: '#00000033',
  barFill: '#2e7d4f',
  barFarmer: '#c0392b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score and distance are kept between visits (this browser only). */
export const BEST_KEY = 'gobble-run.best';
export const BEST_DISTANCE_KEY = 'gobble-run.bestDistance';

// Ember Hollow — every tuning number and colour in one place.
// The world is a fixed 2400x1600 clearing; the renderer shows a 1280x720
// window of it through a camera that follows the player.
export const WORLD = { width: 2400, height: 1600 };

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** One full day (dawn to dawn) lasts this many seconds of play. */
export const DAY_LENGTH = 96;
/** Survive this many days, then light the signal pyre to win. */
export const DAYS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  speed: 210,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  hungerDrain: 100 / 240, // ~4 minutes from full to empty
  warmthDrainNight: 100 / 75, // a cold night alone is dangerous
  warmthDrainDay: 100 / 600,
  starveDamage: 3, // health per second while starving
  freezeDamage: 4, // health per second while freezing
  gatherRange: 64,
  gatherTime: 0.9, // seconds of holding E on one resource node
  attackRange: 58,
  attackDamage: 34,
  attackCooldown: 0.45,
  invulnerable: 0.8,
};

export const WOLF = {
  radius: 15,
  speed: 165,
  speedNight: 195,
  maxHealth: 60,
  damage: 9,
  attackRange: 34,
  attackCooldown: 1.1,
  // Wolves appear once night falls and keep coming while it is dark.
  spawnInterval: 14,
  maxAtOnce: 6,
  // A wolf that reaches a campfire gnaws at it instead of the player.
  fireDamage: 6,
};

export const RESOURCE = {
  treeWood: 3,
  treeFiber: 1,
  rockStone: 3,
  bushBerry: 3,
  // Nodes slowly grow back so the clearing never runs dry.
  regrowTime: 45,
};

export const BUILD = {
  campfire: { wood: 5, stone: 3, name: 'Campfire', key: '1' },
  shelter: { wood: 8, fiber: 4, name: 'Shelter', key: '2' },
  spikes: { wood: 4, stone: 2, name: 'Spike Wall', key: '3' },
  pyre: { wood: 10, stone: 5, name: 'Signal Pyre', key: '4' },
};

export const CRAFT = {
  bandage: { fiber: 2, heal: 25, name: 'Bandage' },
  cooked: { berry: 1, hunger: 45, name: 'Roast Berry' },
};

export const PALETTE = {
  backdrop: '#0b0f14',
  grassA: '#3d6b35',
  grassB: '#35602f',
  grassC: '#467a3a',
  dirt: '#6b5233',
  treeTrunk: '#5a3d24',
  treeLeaf: '#2c5a26',
  treeLeafLight: '#3f7a33',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berryBush: '#2f6b2a',
  berry: '#d6455a',
  player: '#e8b34b',
  playerCloak: '#7a4a2b',
  wolf: '#5d6470',
  wolfDark: '#3c414d',
  wolfEye: '#ff5a3c',
  fireCore: '#ffd23e',
  fireMid: '#ff8c2e',
  fireOuter: '#e5532e',
  shelter: '#8a6a42',
  spikes: '#c9c2b4',
  pyre: '#a8845a',
  panel: 'rgba(12, 18, 24, 0.88)',
  panelBorder: '#5a4632',
  text: '#f2ead8',
  muted: '#b8ab8d',
  health: '#e5534b',
  hunger: '#f2a33c',
  warmth: '#ff7a2e',
  barBack: 'rgba(0, 0, 0, 0.55)',
  night: 'rgba(8, 12, 38, 0.55)',
  dusk: 'rgba(64, 32, 64, 0.28)',
  dawn: 'rgba(255, 170, 90, 0.16)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best survival (days) is kept between visits (this browser only). */
export const BEST_KEY = 'ember-hollow.best-days';

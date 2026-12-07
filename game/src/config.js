// Every number the game balances on: the pitch, the teams, the ball, the clock.
// Nothing here reads the network or the disk; it is plain data the other files import.

/** The pitch the whole game is drawn and played in, in world units. */
export const FIELD = {
  width: 960,
  height: 600,
  /** The low boards that keep a street game flowing: the ball bounces off them. */
  margin: 46,
  goalWidth: 150,
  goalDepth: 26,
  lineWidth: 3,
};

/** A full match, in seconds of play. Two minutes, end to end, no halves. */
export const MATCH_SECONDS = 120;
/** Seconds the "GOAL!" banner and the crowd's eruption last before the kick-off. */
export const CELEBRATION_SECONDS = 3.0;
/** Seconds a kick-off holds still while the whistle blows and the teams set. */
export const KICKOFF_SECONDS = 1.2;

export const STEP = 1 / 60;
export const BEST_KEY = 'rooftop-rivals-best';

/** The two teams: their names, their kits, and where each shirt lines up. */
export const TEAMS = [
  {
    id: 0,
    name: 'FOXES',
    fullName: 'Rooftop Foxes',
    shortName: 'FOX',
    shirt: '#e8632c',
    shirtDark: '#a83f14',
    shorts: '#20242e',
    socks: '#e8632c',
    skin: ['#f2c89b', '#c98d5f', '#8a5a3b', '#f2c89b', '#c98d5f'],
    attackDir: 1,
    homeGoalX: 0,
  },
  {
    id: 1,
    name: 'GULLS',
    fullName: 'Harbour Gulls',
    shortName: 'GUL',
    shirt: '#1fa8a0',
    shirtDark: '#0f6b66',
    shorts: '#f4f1e6',
    socks: '#1fa8a0',
    skin: ['#c98d5f', '#f2c89b', '#8a5a3b', '#f2c89b', '#c98d5f'],
    attackDir: -1,
    homeGoalX: 1,
  },
];

/** The five shirts on a side: keeper, defender, midfielder, two forwards. */
export const ROLES = ['GK', 'DF', 'MF', 'FW', 'FW'];
export const SHIRT_NUMBERS = [1, 4, 8, 9, 11];

/** How a player moves, tires and recovers. Units are world units per second. */
export const PLAYER = {
  radius: 13,
  accel: 1500,
  maxSpeed: 235,
  sprintSpeed: 305,
  turnRate: 14,
  /** Stamina drains while sprinting and comes back while jogging or standing. */
  staminaMax: 100,
  staminaSprintDrain: 26,
  staminaRecover: 15,
  staminaExhaustedAt: 18,
  /** A tired player shoots softer and runs slower. */
  tiredSpeedFactor: 0.82,
  tiredShotFactor: 0.8,
  /** How close the ball must be to count as under a player's foot. */
  controlRadius: 22,
  trapRadius: 30,
};

/** How the ball flies, rolls and bounces. */
export const BALL = {
  radius: 8,
  friction: 0.55,
  stopSpeed: 6,
  boardBounce: 0.62,
  postBounce: 0.7,
  /** A pass is firm but catchable; a shot is hit hard and climbs. */
  passSpeed: 430,
  passLead: 0.35,
  shotSpeedMin: 480,
  shotSpeedMax: 780,
  /** Holding shoot charges power; this long a hold is a full-power strike. */
  chargeSeconds: 0.9,
  /** A shot climbs: how high it can rise, and how fast it comes back down. */
  liftMax: 46,
  liftGravity: 150,
  dribbleOffset: 16,
  dribbleSpeed: 215,
};

/** When the AI decides to shoot, pass or press. Distances in world units. */
export const AI = {
  shootRange: 290,
  shootAngle: 0.62,
  passPressure: 90,
  pressRadius: 260,
  tackleRadius: 30,
  tackleCooldown: 0.9,
  keeperLine: 52,
  keeperDiveSpeed: 520,
  supportSpread: 130,
  repositionSpeed: 0.55,
};

/** Keyboard and mouse: the bindings the help line on the title screen lists. */
export const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  shoot: ['Space'],
  pass: ['KeyX'],
  tackle: ['KeyC', 'KeyZ'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter', 'Space'],
  restart: ['KeyR'],
  mute: ['KeyM'],
};

/** The crowd's rows around the pitch, and the colours its scarves come in. */
export const CROWD = {
  rows: 3,
  gap: 15,
  dotMin: 3,
  dotMax: 5,
  colours: ['#e8632c', '#1fa8a0', '#f4d35e', '#ef476f', '#f4f1e6', '#7fb069', '#118ab2'],
};

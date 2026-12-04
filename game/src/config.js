// Starlight Survey — every tuning number, name and colour in one place.
// The playfield is a fixed 1280x720 logical canvas; the camera follows the
// survey ship across a 4200x4200 sector, so no rule depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The survey sector, in world units. The ship stays inside it. */
export const SECTOR = 4200;

/** One mission day lasts this long, in seconds of play. */
export const SOL_SECONDS = 120;

/** How many planets must be mapped before the Ancient Beacon reveals itself. */
export const BEACON_NEEDS_MAPPED = 5;

export const SHIP = {
  radius: 14,
  /** Acceleration while thrusting, world units per second squared. */
  thrust: 260,
  /** Velocity retained each second while coasting (drift you can see). */
  drag: 0.995,
  maxSpeed: 420,
  fuelMax: 100,
  /** Fuel burned per second of full thrust. */
  fuelBurn: 5,
  /** Fuel a single scan costs. */
  scanCost: 3,
  hullMax: 100,
  cargoMax: 40,
  invulnerable: 1.2,
};

export const SCAN = {
  /** Base scan reach, in world units. The Mk II scanner extends it. */
  range: 430,
  rangeUpgraded: 680,
  /** How long the expanding scan ring is drawn, in seconds. */
  pulseTime: 0.9,
};

export const HARVEST = {
  /** Distance from a planet's edge at which its resource flows aboard. */
  reach: 150,
  /** Resource units gathered per second while in reach. */
  rate: 6,
};

export const STATION = {
  name: 'Haven Station',
  radius: 64,
  /** Distance from the station's edge at which docking begins. */
  dockReach: 130,
  fuelRate: 26,
  sellRate: 22,
};

export const UPGRADES = [
  { key: '1', name: 'Ion Engine Mk II', cost: 60, desc: '+45% thrust, sharper turns' },
  { key: '2', name: 'Deep Scanner Mk II', cost: 50, desc: '+58% scan range' },
  { key: '3', name: 'Cargo Hold Mk II', cost: 40, desc: '+40 cargo capacity' },
];

export const ASTEROIDS = { count: 34, minRadius: 10, maxRadius: 26, maxSpeed: 34, hitDamage: 12 };

export const SALVAGE = { count: 10, minValue: 8, maxValue: 16, radius: 12 };

export const ANOMALIES = { count: 4, minBonus: 25, maxBonus: 60 };

/** The survey targets. Each planet rolls one resource and one hazard. */
export const PLANET_NAMES = ['Veyra', 'Korr', 'Talos', 'Ilyndra', 'Nerys', 'Ostrom', 'Pell'];
export const PLANET_COUNT = 7;
export const PLANET_RADIUS = { min: 46, max: 92 };
export const PLANET_RESOURCE_MIN = 30;
export const PLANET_RESOURCE_MAX = 80;

export const RESOURCES = {
  helium: { name: 'Helium-3', price: 4, color: '#7fe7ff' },
  titanium: { name: 'Titanium', price: 3, color: '#c8ccd4' },
  xenocrystal: { name: 'Xenocrystal', price: 8, color: '#c07fff' },
  ice: { name: 'Water Ice', price: 2, color: '#9fd8ff' },
  plasma: { name: 'Plasma Ore', price: 6, color: '#ff9a5c' },
};
export const RESOURCE_KEYS = ['helium', 'titanium', 'xenocrystal', 'ice', 'plasma'];

export const HAZARDS = [
  { name: 'Calm', color: '#7ee2a8' },
  { name: 'Storms', color: '#ffd166' },
  { name: 'Radiation', color: '#ff7a6b' },
];

/** Floating-point colours for the sector's planets, in survey order. */
export const PLANET_COLORS = ['#d97b4f', '#7fae5c', '#5c8fd6', '#c65c8a', '#e0b45c', '#6bc2b8', '#9a7fd6'];

/** Seconds adrift with empty tanks before the mission is called off. */
export const STRANDED_SECONDS = 6;

export const PALETTE = {
  backdrop: '#05070f',
  nebulaA: '#1b2a55',
  nebulaB: '#3a1b4d',
  nebulaC: '#123a33',
  panel: 'rgba(8, 14, 28, 0.82)',
  panelEdge: '#2c3d5e',
  text: '#eef3fb',
  muted: '#93a3bd',
  dim: '#5f7089',
  fuel: '#59d68a',
  fuelLow: '#ff5d5d',
  hull: '#5cb8ff',
  credit: '#ffd166',
  cargo: '#c07fff',
  ship: '#e8f1ff',
  shipTrim: '#ff8c42',
  station: '#8fd0ff',
  beacon: '#ffe066',
  logText: '#cfe0f5',
  objective: '#ffd166',
  danger: '#ff5d5d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = '"SF Mono", ui-monospace, Menlo, Consolas, monospace';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-survey.best';

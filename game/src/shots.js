// The screenshot scenes behind ?shot=start|play|end|discovery. Each one plays
// the real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (steer toward the current goal with velocity damping,
// scan when in range, harvest by lingering, refuel at the station when low),
// so the frame is what a real game looks like and the same seed always gives
// the same frame.

import { HARVEST, SCAN, SHIP, STATION, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { distance } from './random.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 45;
const DISCOVERY_LIMIT_SECONDS = 420;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;

/** Desired velocity toward a target: fast far away, gentle up close. */
function desiredVelocity(fromX, fromY, toX, toY, maxSpeed) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.hypot(dx, dy);
  if (d < 1) return { vx: 0, vy: 0 };
  const speed = Math.min(maxSpeed, 60 + d * 0.55);
  return { vx: (dx / d) * speed, vy: (dy / d) * speed };
}

/** Thrust input that steers the ship toward `target`, dodging nearby asteroids. */
function steerTo(state, target, maxSpeed) {
  const ship = state.ship;
  let tx = target.x;
  let ty = target.y;
  // Nudge away from any asteroid straight ahead.
  for (const rock of state.asteroids) {
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d < rock.r + 150) {
      const away = Math.atan2(ship.y - rock.y, ship.x - rock.x);
      tx += Math.cos(away) * 260;
      ty += Math.sin(away) * 260;
    }
  }
  const want = desiredVelocity(ship.x, ship.y, tx, ty, maxSpeed);
  let ax = (want.vx - ship.vx) / 240;
  let ay = (want.vy - ship.vy) / 240;
  const mag = Math.hypot(ax, ay);
  if (mag > 1) {
    ax /= mag;
    ay /= mag;
  }
  return { tx: ax, ty: ay, scan: false };
}

/** The autopilot's current goal: refuel, sell, map the next planet, or the beacon. */
function pickGoal(state) {
  const ship = state.ship;
  const stationDist = distance(ship.x, ship.y, state.station.x, state.station.y);
  if (ship.fuel < 38 && stationDist > state.station.r + STATION.dockReach) {
    return { kind: 'station', x: state.station.x, y: state.station.y };
  }
  if (ship.cargo >= ship.cargoMax - 2 && stationDist > state.station.r + STATION.dockReach) {
    return { kind: 'station', x: state.station.x, y: state.station.y };
  }
  if (state.beacon.revealed) {
    return { kind: 'beacon', x: state.beacon.x, y: state.beacon.y };
  }
  let nearest = null;
  let nearestDist = Infinity;
  for (const planet of state.planets) {
    if (planet.mapped) continue;
    const d = distance(ship.x, ship.y, planet.x, planet.y);
    if (d < nearestDist) { nearest = planet; nearestDist = d; }
  }
  if (nearest !== null) return { kind: 'planet', planet: nearest, x: nearest.x, y: nearest.y };
  return { kind: 'station', x: state.station.x, y: state.station.y };
}

/** One autopilot step: move toward the goal, scan when a planet is in range. */
function autopilot(state) {
  const ship = state.ship;
  const goal = pickGoal(state);
  if (goal.kind === 'station') {
    return steerTo(state, { x: goal.x, y: goal.y }, SHIP.maxSpeed);
  }
  if (goal.kind === 'beacon') {
    return steerTo(state, { x: goal.x, y: goal.y }, SHIP.maxSpeed);
  }
  const planet = goal.planet;
  const edge = distance(ship.x, ship.y, planet.x, planet.y) - planet.r;
  if (!planet.scanned && edge < state.scanRange * 0.85) {
    return { tx: 0, ty: 0, scan: true };
  }
  if (planet.scanned && !planet.mapped) {
    // Park just outside the planet's edge and let the harvest flow.
    const dx = ship.x - planet.x;
    const dy = ship.y - planet.y;
    const d = Math.hypot(dx, dy) || 1;
    const park = planet.r + HARVEST.reach * 0.55;
    const px = planet.x + (dx / d) * park;
    const py = planet.y + (dy / d) * park;
    return steerTo(state, { x: px, y: py }, 200);
  }
  return steerTo(state, { x: planet.x, y: planet.y }, SHIP.maxSpeed);
}

function runAutopilot(world, seconds) {
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    events = world.step(STEP, autopilot(world.state), false);
    if (events & EVENT_OVER) break;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, play, end or discovery; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end' && name !== 'discovery') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { tx: 0, ty: 0, scan: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    runAutopilot(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'discovery') {
    // Fly until the beacon is revealed, then keep flying toward it until it is
    // in view, so the frame shows the ship closing on the beacon with the
    // discovery still in the log.
    const steps = Math.floor(DISCOVERY_LIMIT_SECONDS / STEP);
    let revealed = false;
    for (let index = 0; index < steps; index += 1) {
      const events = world.step(STEP, autopilot(world.state), false);
      if (events & EVENT_OVER) break;
      if (world.state.beacon.revealed) { revealed = true; break; }
    }
    if (revealed) {
      const approach = Math.floor(150 / STEP);
      for (let index = 0; index < approach; index += 1) {
        const events = world.step(STEP, autopilot(world.state), false);
        if (events & EVENT_OVER) break;
        if (distance(world.state.ship.x, world.state.ship.y, world.state.beacon.x, world.state.beacon.y) < 380) break;
      }
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // end: fly the whole mission until it is won or lost.
  runAutopilot(world, END_LIMIT_SECONDS);
  const over = world.state.won || world.state.lost;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}

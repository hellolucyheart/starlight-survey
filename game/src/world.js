// The game's rules and state, with no drawing and no browser in it: the survey
// ship, the seeded sector (planets, station, asteroids, salvage, anomalies and
// the hidden Ancient Beacon), fuel, hull, cargo, credits, the mission clock,
// the discovery log and the win/lose conditions. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react (sound, log
// announcements) without the world knowing about screens or sound. Nothing here
// allocates after createWorld returns, apart from short log strings.

import {
  ANOMALIES, ASTEROIDS, BEACON_NEEDS_MAPPED, HARVEST, HAZARDS, PLANET_COLORS,
  PLANET_COUNT, PLANET_NAMES, PLANET_RADIUS, PLANET_RESOURCE_MAX,
  PLANET_RESOURCE_MIN, RESOURCE_KEYS, RESOURCES, SALVAGE, SCAN, SECTOR,
  SHIP, SOL_SECONDS, STATION, STRANDED_SECONDS, UPGRADES,
} from './config.js';
import { distance, randomInt, randomPick } from './random.js';

export const EVENT_SCAN = 1;
export const EVENT_PICKUP = 2;
export const EVENT_HIT = 4;
export const EVENT_DISCOVERY = 8;
export const EVENT_MAPPED = 16;
export const EVENT_WIN = 32;
export const EVENT_OVER = 64;
export const EVENT_DOCK = 128;
export const EVENT_SELL = 256;
export const EVENT_BUY = 512;

const LOG_MAX = 9;
const PARTICLE_MAX = 90;

function makeStars(random) {
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = 90 - layer * 22;
    for (let index = 0; index < count; index += 1) {
      stars.push({
        x: random() * SECTOR,
        y: random() * SECTOR,
        layer,
        size: 0.6 + random() * (1.6 - layer * 0.4),
        twinkle: random() * Math.PI * 2,
      });
    }
  }
  return stars;
}

function makeNebulae(random) {
  const colors = ['#1b2a55', '#3a1b4d', '#123a33', '#2a1b3d', '#0f2f4d'];
  const nebulae = [];
  for (let index = 0; index < 9; index += 1) {
    nebulae.push({
      x: random() * SECTOR,
      y: random() * SECTOR,
      r: 380 + random() * 520,
      color: colors[index % colors.length],
    });
  }
  return nebulae;
}

function farEnough(x, y, others, minGap) {
  for (const other of others) {
    if (distance(x, y, other.x, other.y) < minGap) return false;
  }
  return true;
}

export function createWorld(random) {
  const station = { x: SECTOR / 2, y: SECTOR / 2, r: STATION.radius, name: STATION.name };
  const ship = {
    x: station.x, y: station.y + 260, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: SHIP.fuelMax, hull: SHIP.hullMax, credits: 0,
    cargo: 0, cargoMax: SHIP.cargoMax, cargoValue: 0,
    engine: 0, scanner: 0, cargoLevel: 0, invulnerable: 0, thrusting: false,
  };

  const planets = [];
  const placed = [{ x: station.x, y: station.y }];
  for (let index = 0; index < PLANET_COUNT; index += 1) {
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      x = 320 + random() * (SECTOR - 640);
      y = 320 + random() * (SECTOR - 640);
      tries += 1;
    } while (!farEnough(x, y, placed, 560) && tries < 80);
    placed.push({ x, y });
    const resourceKey = randomPick(random, RESOURCE_KEYS);
    const amount = randomInt(random, PLANET_RESOURCE_MIN, PLANET_RESOURCE_MAX);
    const craters = [];
    for (let c = 0; c < 5; c += 1) {
      craters.push({ dx: (random() - 0.5) * 1.1, dy: (random() - 0.5) * 1.1, r: 0.08 + random() * 0.16 });
    }
    planets.push({
      name: PLANET_NAMES[index],
      x, y,
      r: PLANET_RADIUS.min + random() * (PLANET_RADIUS.max - PLANET_RADIUS.min),
      color: PLANET_COLORS[index % PLANET_COLORS.length],
      resourceKey, resourceName: RESOURCES[resourceKey].name,
      price: RESOURCES[resourceKey].price,
      amount, amountMax: amount,
      hazard: randomInt(random, 0, HAZARDS.length - 1),
      ring: random() < 0.35,
      scanned: false, mapped: false, craters,
    });
  }

  const asteroids = [];
  for (let index = 0; index < ASTEROIDS.count; index += 1) {
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      x = 200 + random() * (SECTOR - 400);
      y = 200 + random() * (SECTOR - 400);
      tries += 1;
    } while (distance(x, y, station.x, station.y) < 420 && tries < 40);
    const angle = random() * Math.PI * 2;
    const speed = 6 + random() * ASTEROIDS.maxSpeed;
    const verts = [];
    const points = 7 + randomInt(random, 0, 3);
    for (let v = 0; v < points; v += 1) verts.push(0.72 + random() * 0.38);
    asteroids.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      r: ASTEROIDS.minRadius + random() * (ASTEROIDS.maxRadius - ASTEROIDS.minRadius),
      rot: random() * Math.PI * 2, vr: (random() - 0.5) * 0.9, verts,
    });
  }

  const salvage = [];
  for (let index = 0; index < SALVAGE.count; index += 1) {
    salvage.push({
      x: 240 + random() * (SECTOR - 480),
      y: 240 + random() * (SECTOR - 480),
      value: randomInt(random, SALVAGE.minValue, SALVAGE.maxValue),
      active: true, bob: random() * Math.PI * 2,
    });
  }

  const anomalies = [];
  const anomalyNames = ['Ghost Signal', 'Derelict Probe', 'Void Echo', 'Lost Capsule'];
  for (let index = 0; index < ANOMALIES.count; index += 1) {
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      x = 300 + random() * (SECTOR - 600);
      y = 300 + random() * (SECTOR - 600);
      tries += 1;
    } while (!farEnough(x, y, placed, 420) && tries < 60);
    placed.push({ x, y });
    anomalies.push({
      name: anomalyNames[index % anomalyNames.length],
      x, y, bonus: randomInt(random, ANOMALIES.minBonus, ANOMALIES.maxBonus),
      found: false, pulse: random() * Math.PI * 2,
    });
  }

  // The beacon waits far from the station, hidden until five planets are mapped.
  let beaconX = 0;
  let beaconY = 0;
  let tries = 0;
  do {
    beaconX = 300 + random() * (SECTOR - 600);
    beaconY = 300 + random() * (SECTOR - 600);
    tries += 1;
  } while (distance(beaconX, beaconY, station.x, station.y) < 1500 && tries < 80);
  const beacon = { x: beaconX, y: beaconY, revealed: false, flash: 0 };

  const stars = makeStars(random);
  const nebulae = makeNebulae(random);
  const particles = [];
  for (let index = 0; index < PARTICLE_MAX; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1, color: '#ffffff' });
  }

  const state = {
    ship, planets, station, asteroids, salvage, anomalies, beacon, stars, nebulae, particles,
    log: [], elapsed: 0, mappedCount: 0, discoveries: 0, salvageFound: 0,
    won: false, lost: false, loseReason: '', stranded: 0, docked: false,
    scanPulse: 0, scanRange: SCAN.range, lastScanText: '', beaconFlash: 0,
    objective: 'Scan and map 5 planets to find the Ancient Beacon',
    score: 0,
  };

  function missionTime() {
    const sol = 1 + Math.floor(state.elapsed / SOL_SECONDS);
    const within = Math.floor(state.elapsed % SOL_SECONDS);
    const mm = String(Math.floor(within / 60)).padStart(2, '0');
    const ss = String(within % 60).padStart(2, '0');
    return `SOL ${sol} ${mm}:${ss}`;
  }

  function addLog(text) {
    state.log.push({ t: missionTime(), text });
    while (state.log.length > LOG_MAX) state.log.shift();
  }

  function freeParticle() {
    for (let index = 0; index < particles.length; index += 1) {
      if (!particles[index].active) return particles[index];
    }
    return null;
  }

  function burst(x, y, color, count, speed) {
    for (let index = 0; index < count; index += 1) {
      const p = freeParticle();
      if (p === null) return;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(angle) * v; p.vy = Math.sin(angle) * v;
      p.maxLife = 0.5 + random() * 0.6;
      p.life = p.maxLife;
      p.size = 1.5 + random() * 2.5;
      p.color = color;
    }
  }

  function computeScore() {
    const timeBonus = state.won ? Math.max(0, 1500 - Math.floor(state.elapsed) * 2) : 0;
    return ship.credits + state.mappedCount * 150 + state.discoveries * 100 + timeBonus;
  }

  function reset() {
    ship.x = station.x;
    ship.y = station.y + 260;
    ship.vx = 0; ship.vy = 0; ship.angle = -Math.PI / 2;
    ship.fuel = SHIP.fuelMax; ship.hull = SHIP.hullMax; ship.credits = 0;
    ship.cargo = 0; ship.cargoValue = 0; ship.cargoMax = SHIP.cargoMax;
    ship.engine = 0; ship.scanner = 0; ship.cargoLevel = 0;
    ship.invulnerable = 0; ship.thrusting = false;
    for (const planet of planets) {
      planet.scanned = false;
      planet.mapped = false;
      planet.amount = planet.amountMax;
    }
    for (const item of salvage) item.active = true;
    for (const anomaly of anomalies) anomaly.found = false;
    beacon.revealed = false;
    beacon.flash = 0;
    for (const p of particles) p.active = false;
    state.log.length = 0;
    state.elapsed = 0;
    state.mappedCount = 0;
    state.discoveries = 0;
    state.salvageFound = 0;
    state.won = false;
    state.lost = false;
    state.loseReason = '';
    state.stranded = 0;
    state.docked = false;
    state.scanPulse = 0;
    state.scanRange = SCAN.range;
    state.lastScanText = '';
    state.beaconFlash = 0;
    state.objective = 'Scan and map 5 planets to find the Ancient Beacon';
    state.score = 0;
    addLog('Survey ship launched from Haven Station.');
    addLog('Objective: map 5 planets. Fly close and press E to scan.');
  }

  /** Buy an upgrade while docked. Returns true when the purchase went through. */
  function buyUpgrade(index) {
    if (!state.docked || state.won || state.lost) return false;
    const upgrade = UPGRADES[index];
    if (!upgrade) return false;
    if (index === 0 && ship.engine > 0) return false;
    if (index === 1 && ship.scanner > 0) return false;
    if (index === 2 && ship.cargoLevel > 0) return false;
    if (ship.credits < upgrade.cost) return false;
    ship.credits -= upgrade.cost;
    if (index === 0) ship.engine = 1;
    if (index === 1) {
      ship.scanner = 1;
      state.scanRange = SCAN.rangeUpgraded;
    }
    if (index === 2) {
      ship.cargoLevel = 1;
      ship.cargoMax = SHIP.cargoMax + 40;
    }
    addLog(`${upgrade.name} installed. (-${upgrade.cost} cr)`);
    return true;
  }

  function doScan() {
    let events = 0;
    if (ship.fuel < SHIP.scanCost) {
      state.lastScanText = 'Scan failed: not enough fuel.';
      addLog('Scan failed: fuel too low.');
      return events;
    }
    ship.fuel -= SHIP.scanCost;
    state.scanPulse = SCAN.pulseTime;
    events |= EVENT_SCAN;
    let best = null;
    let bestDist = Infinity;
    for (const planet of planets) {
      if (planet.scanned) continue;
      const d = distance(ship.x, ship.y, planet.x, planet.y) - planet.r;
      if (d < state.scanRange && d < bestDist) { best = planet; bestDist = d; }
    }
    let anomaly = null;
    let anomalyDist = Infinity;
    for (const item of anomalies) {
      if (item.found) continue;
      const d = distance(ship.x, ship.y, item.x, item.y);
      if (d < state.scanRange && d < anomalyDist) { anomaly = item; anomalyDist = d; }
    }
    if (anomaly !== null && (best === null || anomalyDist < bestDist)) {
      anomaly.found = true;
      ship.credits += anomaly.bonus;
      state.discoveries += 1;
      state.lastScanText = `Anomaly found: ${anomaly.name} (+${anomaly.bonus} cr)`;
      addLog(`Discovery! ${anomaly.name} recovered. (+${anomaly.bonus} cr)`);
      burst(anomaly.x, anomaly.y, '#ffe066', 18, 130);
      events |= EVENT_DISCOVERY;
      return events;
    }
    if (best !== null) {
      best.scanned = true;
      const hazard = HAZARDS[best.hazard];
      state.lastScanText = `${best.name}: ${best.resourceName} x${best.amount} - ${hazard.name}`;
      addLog(`Scanned ${best.name}: ${best.resourceName} x${best.amount}, ${hazard.name.toLowerCase()} conditions.`);
      burst(best.x, best.y, '#7fe7ff', 12, 90);
      events |= EVENT_SCAN;
      return events;
    }
    state.lastScanText = 'Scan: nothing new in range.';
    addLog('Scan complete: nothing new in range.');
    return events;
  }

  /**
   * One fixed step. `input` is { tx, ty, scan } — thrust direction -1..1 on each
   * axis and a one-frame scan pulse. With `harmless` set (the title screen's
   * backdrop) the ship drifts, asteroids tumble, but nothing scores or harms.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.scanPulse > 0) state.scanPulse = Math.max(0, state.scanPulse - dt);
    if (beacon.flash > 0) beacon.flash = Math.max(0, beacon.flash - dt);
    if (state.beaconFlash > 0) state.beaconFlash = Math.max(0, state.beaconFlash - dt);

    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const rock of asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.vr * dt;
      if (rock.x < 80 || rock.x > SECTOR - 80) rock.vx *= -1;
      if (rock.y < 80 || rock.y > SECTOR - 80) rock.vy *= -1;
      rock.x = Math.max(60, Math.min(SECTOR - 60, rock.x));
      rock.y = Math.max(60, Math.min(SECTOR - 60, rock.y));
    }
    for (const item of salvage) item.bob += dt * 2;
    for (const item of anomalies) item.pulse += dt * 2;

    const thrustMag = Math.min(1, Math.hypot(input.tx, input.ty));
    const hasFuel = ship.fuel > 0;
    ship.thrusting = thrustMag > 0.05 && hasFuel && !state.won && !state.lost;
    if (ship.thrusting) {
      const thrust = SHIP.thrust * (ship.engine > 0 ? 1.45 : 1);
      ship.vx += (input.tx / (thrustMag || 1)) * thrust * thrustMag * dt;
      ship.vy += (input.ty / (thrustMag || 1)) * thrust * thrustMag * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * thrustMag * dt);
      ship.angle = Math.atan2(input.ty, input.tx);
      if (random() < 0.6) {
        const p = freeParticle();
        if (p !== null) {
          p.active = true;
          p.x = ship.x - Math.cos(ship.angle) * 16;
          p.y = ship.y - Math.sin(ship.angle) * 16;
          p.vx = -Math.cos(ship.angle) * 60 + (random() - 0.5) * 30;
          p.vy = -Math.sin(ship.angle) * 60 + (random() - 0.5) * 30;
          p.maxLife = 0.35; p.life = 0.35;
          p.size = 2 + random() * 2;
          p.color = '#ff9a5c';
        }
      }
    }
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > SECTOR - 40) { ship.x = SECTOR - 40; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > SECTOR - 40) { ship.y = SECTOR - 40; ship.vy = -Math.abs(ship.vy) * 0.4; }
    ship.vx *= Math.pow(SHIP.drag, dt * 60);
    ship.vy *= Math.pow(SHIP.drag, dt * 60);
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    if (harmless) return events;
    if (state.won || state.lost) return events;

    // Docking: refuel and sell cargo at the station.
    const stationDist = distance(ship.x, ship.y, station.x, station.y);
    const wasDocked = state.docked;
    state.docked = stationDist < station.r + STATION.dockReach;
    if (state.docked && !wasDocked) {
      addLog('Docked at Haven Station. Refuelling and selling cargo.');
      events |= EVENT_DOCK;
    }
    if (state.docked) {
      if (ship.fuel < SHIP.fuelMax) ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + STATION.fuelRate * dt);
      if (ship.cargo > 0) {
        const sold = Math.min(ship.cargo, STATION.sellRate * dt);
        ship.cargo -= sold;
        const value = Math.round((ship.cargoValue / Math.max(1, ship.cargo + sold)) * sold);
        ship.credits += value;
        ship.cargoValue -= value;
        if (ship.cargo <= 0.01) {
          ship.cargo = 0;
          ship.cargoValue = 0;
          addLog('Cargo sold at Haven Station.');
          events |= EVENT_SELL;
        }
      }
    }

    // Stranded: empty tanks far from the station.
    if (ship.fuel <= 0 && !state.docked) {
      state.stranded += dt;
      if (state.stranded >= STRANDED_SECONDS) {
        state.lost = true;
        state.loseReason = 'Out of fuel, adrift far from Haven Station. Rescue never arrived.';
        state.score = computeScore();
        addLog('Distress call unanswered. Mission failed.');
        return events | EVENT_OVER;
      }
    } else {
      state.stranded = 0;
    }

    if (input.scan) events |= doScan();

    // Harvest: fly close to a scanned planet and its resource flows aboard.
    for (const planet of planets) {
      if (!planet.scanned || planet.mapped || planet.amount <= 0) continue;
      const d = distance(ship.x, ship.y, planet.x, planet.y) - planet.r;
      if (d > HARVEST.reach) continue;
      const room = ship.cargoMax - ship.cargo;
      if (room <= 0) continue;
      const take = Math.min(HARVEST.rate * dt, planet.amount, room);
      planet.amount -= take;
      ship.cargo += take;
      ship.cargoValue += take * planet.price;
      if (planet.amount <= 0.01) {
        planet.amount = 0;
        planet.mapped = true;
        state.mappedCount += 1;
        addLog(`${planet.name} fully mapped. (${state.mappedCount}/${BEACON_NEEDS_MAPPED} planets)`);
        events |= EVENT_MAPPED;
        burst(planet.x, planet.y, '#59d68a', 16, 120);
        if (state.mappedCount >= BEACON_NEEDS_MAPPED && !beacon.revealed) {
          beacon.revealed = true;
          beacon.flash = 4;
          state.beaconFlash = 4;
          state.objective = 'Ancient Beacon detected! Reach the beacon to complete the survey.';
          addLog('ANCIENT BEACON DETECTED at the far edge of the sector!');
          events |= EVENT_DISCOVERY;
        }
      }
    }

    // Salvage crates drift in open space; fly through one to grab it.
    for (const item of salvage) {
      if (!item.active) continue;
      if (distance(ship.x, ship.y, item.x, item.y) < SHIP.radius + SALVAGE.radius + 6) {
        item.active = false;
        ship.credits += item.value;
        state.salvageFound += 1;
        addLog(`Salvage recovered: +${item.value} cr.`);
        burst(item.x, item.y, '#ffd166', 10, 100);
        events |= EVENT_PICKUP;
      }
    }

    // Asteroid impacts cost hull and bounce the ship away.
    if (ship.invulnerable <= 0) {
      for (const rock of asteroids) {
        if (distance(ship.x, ship.y, rock.x, rock.y) < SHIP.radius + rock.r) {
          ship.hull -= ASTEROIDS.hitDamage;
          ship.invulnerable = SHIP.invulnerable;
          const dx = ship.x - rock.x;
          const dy = ship.y - rock.y;
          const len = Math.hypot(dx, dy) || 1;
          ship.vx = (dx / len) * 260;
          ship.vy = (dy / len) * 260;
          rock.vx = -(dx / len) * 30;
          rock.vy = -(dy / len) * 30;
          addLog(`Hull hit by asteroid! Hull ${Math.max(0, Math.round(ship.hull))}%.`);
          burst(ship.x, ship.y, '#ff7a6b', 14, 160);
          events |= EVENT_HIT;
          if (ship.hull <= 0) {
            ship.hull = 0;
            state.lost = true;
            state.loseReason = 'Hull destroyed by an asteroid impact.';
            state.score = computeScore();
            addLog('Ship destroyed. Mission failed.');
            return events | EVENT_OVER;
          }
          break;
        }
      }
    }

    // The beacon ends the mission when the ship reaches it.
    if (beacon.revealed && distance(ship.x, ship.y, beacon.x, beacon.y) < 180) {
      state.won = true;
      state.score = computeScore();
      addLog('Ancient Beacon reached. Survey complete!');
      burst(beacon.x, beacon.y, '#ffe066', 40, 220);
      return events | EVENT_WIN | EVENT_OVER;
    }

    return events;
  }

  reset();
  return { state, reset, step, buyUpgrade, missionTime };
}

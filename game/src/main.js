// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and game over. Clicking a planet sets it as the navigation target; clicking
// empty space clears it. A click on a planet already in scan range scans it.
//
// ?seed=N fixes the sector. ?shot=start|play|end|discovery (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP, UPGRADES } from './config.js';
import { createRandom, distance } from './random.js';
import {
  createWorld, EVENT_DISCOVERY, EVENT_DOCK, EVENT_HIT, EVENT_OVER,
  EVENT_PICKUP, EVENT_SCAN, EVENT_WIN,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN,
  ACTION_UPGRADE_1, ACTION_UPGRADE_2, ACTION_UPGRADE_3, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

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
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** Win rating from mission time: faster surveys rate higher. */
export function ratingFor(elapsed) {
  if (elapsed < 240) return 'S';
  if (elapsed < 360) return 'A';
  if (elapsed < 540) return 'B';
  return 'C';
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, {
      // Fixed phase for the title scene so its "press space" line is on in the
      // screenshot (300 steps of 1/60 s sum to 4.999… and would blink it off).
      time: name === 'start' ? 4 : world.state.elapsed,
      missionTime: world.missionTime(),
      best: scene.best,
      rating: ratingFor(world.state.elapsed),
      muted: false,
      upgrades: UPGRADES,
      navTarget: null,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let navTarget = null;
  let scanPressed = false;
  let titleDrift = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    navTarget = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.resume();
    announce('Playing. Map 5 planets to find the Ancient Beacon.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.setThrust(0);
    if (world.state.won) audio.winFanfare();
    else audio.loseDrone();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(world.state.won
      ? `Survey complete. Score ${world.state.score}.`
      : `Mission failed. Score ${world.state.score}.`);
  }

  /** Convert a canvas click into world coordinates using the current camera. */
  function clickToWorld(click) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    const lx = click.x * scaleX;
    const ly = click.y * scaleY;
    const camera = {
      x: world.state.ship.x - 640,
      y: world.state.ship.y - 360,
    };
    return { x: lx + camera.x, y: ly + camera.y };
  }

  function handleClick() {
    const click = input.takeClick();
    if (click === null) return;
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const point = clickToWorld(click);
    let clickedPlanet = null;
    for (const planet of world.state.planets) {
      if (distance(point.x, point.y, planet.x, planet.y) < planet.r + 30) {
        clickedPlanet = planet;
        break;
      }
    }
    if (clickedPlanet !== null) {
      const edge = distance(world.state.ship.x, world.state.ship.y, clickedPlanet.x, clickedPlanet.y) - clickedPlanet.r;
      if (!clickedPlanet.scanned && edge < world.state.scanRange) scanPressed = true;
      else navTarget = { x: clickedPlanet.x, y: clickedPlanet.y, label: clickedPlanet.name };
      return;
    }
    navTarget = { x: point.x, y: point.y, label: 'NAV' };
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(0);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) scanPressed = true;
    if (screen === SCREEN_PLAY && world.state.docked) {
      if (actions & ACTION_UPGRADE_1 && world.buyUpgrade(0)) audio.pickupTick();
      if (actions & ACTION_UPGRADE_2 && world.buyUpgrade(1)) audio.pickupTick();
      if (actions & ACTION_UPGRADE_3 && world.buyUpgrade(2)) audio.pickupTick();
    }
    handleClick();
  }

  function playStep() {
    const dir = input.direction();
    let tx = dir.tx;
    let ty = dir.ty;
    // Navigation target: gentle autopilot assist toward it until the player thrusts.
    if (navTarget !== null && tx === 0 && ty === 0) {
      const ship = world.state.ship;
      const dx = navTarget.x - ship.x;
      const dy = navTarget.y - ship.y;
      const d = Math.hypot(dx, dy);
      if (d < 60) {
        navTarget = null;
      } else {
        const want = Math.min(300, 50 + d * 0.5);
        const vx = (dx / d) * want;
        const vy = (dy / d) * want;
        tx = (vx - ship.vx) / 240;
        ty = (vy - ship.vy) / 240;
        const mag = Math.hypot(tx, ty);
        if (mag > 1) { tx /= mag; ty /= mag; }
      }
    }
    const events = world.step(STEP, { tx, ty, scan: scanPressed }, false);
    scanPressed = false;
    if (events & EVENT_SCAN) audio.scanBlip();
    if (events & EVENT_PICKUP) audio.pickupTick();
    if (events & EVENT_HIT) audio.hitThud();
    if (events & EVENT_DISCOVERY) audio.discoveryChime();
    if (events & EVENT_DOCK) audio.dockChime();
    if (events & EVENT_WIN) audio.winFanfare();
    if (events & EVENT_OVER) endGame();
    audio.setThrust(world.state.ship.thrusting ? Math.min(1, Math.hypot(tx, ty)) : 0);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      titleDrift += STEP;
      while (accumulator >= STEP) {
        world.step(STEP, { tx: 0, ty: 0, scan: false }, true);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        playStep();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      audio.setThrust(0);
    }
    renderer.draw(world.state, screen, {
      time: screen === SCREEN_TITLE ? titleDrift : world.state.elapsed,
      missionTime: world.missionTime(),
      best,
      rating: ratingFor(world.state.elapsed),
      muted: audio.isMuted(),
      upgrades: UPGRADES,
      navTarget,
    });
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(0);
      announce('Paused.');
    }
  });

  announce('Starlight Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

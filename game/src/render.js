// Every pixel the game paints: the sector (nebulae, twinkling stars, planets
// with craters and rings, the station, asteroids, salvage and the beacon), the
// survey ship with its thrust flame and drift, and the full HUD — fuel and
// hull gauges, credits, cargo, the mission clock, the minimap, the discovery
// log and the objective line — plus the title, pause and end screens. The
// camera follows the ship; the title screen drifts slowly around the station.

import { FIELD, FONT, FONT_MONO, HAZARDS, PALETTE, RESOURCES, SECTOR, STATION } from './config.js';
import { distance } from './random.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const MINIMAP = { x: 1108, y: 14, size: 158 };

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, fraction, fill, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  const inner = Math.max(0, Math.min(1, fraction)) * (w - 4);
  if (inner > 0) {
    roundRect(ctx, x + 2, y + 2, inner, h - 4, 3);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h / 2 + 0.5);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    return dpr;
  }

  function cameraFor(state, screen, time) {
    if (screen === SCREEN_TITLE) {
      const t = time * 0.05;
      return {
        x: state.station.x + Math.cos(t) * 320 - FIELD.width / 2,
        y: state.station.y + Math.sin(t * 0.7) * 200 - FIELD.height / 2,
      };
    }
    return {
      x: state.ship.x - FIELD.width / 2,
      y: state.ship.y - FIELD.height / 2,
    };
  }

  function drawBackground(state, camera, time) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of state.nebulae) {
      const sx = nebula.x - camera.x;
      const sy = nebula.y - camera.y;
      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, nebula.r);
      grad.addColorStop(0, nebula.color + '55');
      grad.addColorStop(1, nebula.color + '00');
      ctx.fillStyle = grad;
      ctx.fillRect(sx - nebula.r, sy - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of state.stars) {
      const parallax = 0.85 + star.layer * 0.06;
      const sx = star.x - camera.x * parallax;
      const sy = star.y - camera.y * parallax;
      if (sx < -4 || sx > FIELD.width + 4 || sy < -4 || sy > FIELD.height + 4) continue;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 1.4 + star.twinkle);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = star.layer === 0 ? '#ffffff' : '#bcd2ff';
      ctx.fillRect(sx, sy, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(ctx2, planet, time) {
    const grad = ctx2.createRadialGradient(
      planet.x - planet.r * 0.35, planet.y - planet.r * 0.35, planet.r * 0.1,
      planet.x, planet.y, planet.r,
    );
    grad.addColorStop(0, planet.color);
    grad.addColorStop(1, '#0a0d18');
    ctx2.fillStyle = grad;
    ctx2.beginPath();
    ctx2.arc(planet.x, planet.y, planet.r, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.fillStyle = 'rgba(0,0,0,0.28)';
    for (const crater of planet.craters) {
      ctx2.beginPath();
      ctx2.arc(planet.x + crater.dx * planet.r, planet.y + crater.dy * planet.r, crater.r * planet.r, 0, Math.PI * 2);
      ctx2.fill();
    }
    if (planet.ring) {
      ctx2.strokeStyle = planet.color + 'aa';
      ctx2.lineWidth = 5;
      ctx2.beginPath();
      ctx2.ellipse(planet.x, planet.y, planet.r * 1.55, planet.r * 0.42, -0.4, 0, Math.PI * 2);
      ctx2.stroke();
    }
    ctx2.strokeStyle = planet.mapped ? '#59d68a' : planet.scanned ? '#7fe7ff' : 'rgba(238,243,251,0.35)';
    ctx2.lineWidth = 1.5;
    ctx2.beginPath();
    ctx2.arc(planet.x, planet.y, planet.r + 4, 0, Math.PI * 2);
    ctx2.stroke();
  }

  function drawPlanetLabels(state, camera) {
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const planet of state.planets) {
      const sx = planet.x - camera.x;
      const sy = planet.y - camera.y;
      if (sx < -120 || sx > FIELD.width + 120 || sy < -140 || sy > FIELD.height + 140) continue;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(planet.name, sx, sy - planet.r - 10);
      ctx.font = `11px ${FONT_MONO}`;
      if (planet.mapped) {
        ctx.fillStyle = '#59d68a';
        ctx.fillText('MAPPED', sx, sy - planet.r + 16);
      } else if (planet.scanned) {
        ctx.fillStyle = RESOURCES[planet.resourceKey].color;
        const left = Math.max(0, Math.floor(planet.amount));
        ctx.fillText(`${planet.resourceName} ${left} left`, sx, sy - planet.r + 16);
      } else {
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText('? UNSCANNED', sx, sy - planet.r + 16);
      }
      ctx.font = `600 13px ${FONT}`;
    }
  }

  function drawStation(state, showLabels) {
    const s = state.station;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = '#1c2a44';
    ctx.strokeStyle = PALETTE.station;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, s.r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#24395c';
    ctx.beginPath();
    ctx.arc(0, 0, s.r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-s.r - 14, 0);
    ctx.lineTo(-s.r * 0.62, 0);
    ctx.moveTo(s.r * 0.62, 0);
    ctx.lineTo(s.r + 14, 0);
    ctx.stroke();
    ctx.fillStyle = PALETTE.station;
    ctx.fillRect(-s.r - 22, -7, 10, 14);
    ctx.fillRect(s.r + 12, -7, 10, 14);
    ctx.restore();
    if (!showLabels) return;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(STATION.name, s.x - 0, s.y - s.r - 10);
    ctx.font = `11px ${FONT_MONO}`;
    ctx.fillStyle = '#59d68a';
    ctx.fillText('DOCK: REFUEL + SELL', s.x, s.y - s.r + 16);
  }

  function drawAsteroids(state) {
    for (const rock of state.asteroids) {
      ctx.save();
      ctx.translate(rock.x, rock.y);
      ctx.rotate(rock.rot);
      ctx.fillStyle = '#6d5b4a';
      ctx.strokeStyle = '#9c8a76';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let index = 0; index < rock.verts.length; index += 1) {
        const angle = (index / rock.verts.length) * Math.PI * 2;
        const r = rock.r * rock.verts[index];
        if (index === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
        else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawSalvage(state, time) {
    for (const item of state.salvage) {
      if (!item.active) continue;
      const bob = Math.sin(item.bob) * 3;
      ctx.save();
      ctx.translate(item.x, item.y + bob);
      ctx.fillStyle = '#2a2118';
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-9, -7, 18, 14);
      ctx.strokeRect(-9, -7, 18, 14);
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.stroke();
      ctx.restore();
    }
    void time;
  }

  function drawAnomalies(state, time) {
    for (const item of state.anomalies) {
      if (item.found) continue;
      const pulse = 1 + 0.25 * Math.sin(item.pulse);
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.strokeStyle = `rgba(255, 224, 102, ${0.5 + 0.3 * Math.sin(item.pulse)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 16 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    void time;
  }

  function drawBeacon(state, time) {
    if (!state.beacon.revealed) return;
    const b = state.beacon;
    const pulse = 1 + 0.18 * Math.sin(time * 3);
    ctx.save();
    ctx.translate(b.x, b.y);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 150 * pulse);
    glow.addColorStop(0, 'rgba(255, 224, 102, 0.35)');
    glow.addColorStop(1, 'rgba(255, 224, 102, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-160, -160, 320, 320);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 2;
    const s = 22 * pulse;
    ctx.beginPath();
    ctx.rect(-s / 2, -s / 2, s, s);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#ffe066';
    ctx.fillText('ANCIENT BEACON', b.x, b.y - 30);
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawShip(state, time) {
    const ship = state.ship;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle + Math.PI / 2);
    if (ship.thrusting) {
      const flicker = 0.8 + 0.4 * Math.sin(time * 40);
      const flame = ctx.createLinearGradient(0, 12, 0, 12 + 26 * flicker);
      flame.addColorStop(0, '#ffd166');
      flame.addColorStop(0.5, '#ff8c42');
      flame.addColorStop(1, 'rgba(255, 92, 66, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-6, 12);
      ctx.lineTo(0, 12 + 26 * flicker);
      ctx.lineTo(6, 12);
      ctx.closePath();
      ctx.fill();
    }
    if (ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.fillStyle = PALETTE.ship;
    ctx.strokeStyle = PALETTE.shipTrim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(11, 12);
    ctx.lineTo(4, 8);
    ctx.lineTo(-4, 8);
    ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5cb8ff';
    ctx.beginPath();
    ctx.arc(0, -4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawScanPulse(state) {
    if (state.scanPulse <= 0) return;
    const progress = 1 - state.scanPulse / 0.9;
    const radius = 40 + progress * state.scanRange;
    ctx.save();
    ctx.globalAlpha = (1 - progress) * 0.8;
    ctx.strokeStyle = '#7fe7ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(state.ship.x, state.ship.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = (1 - progress) * 0.25;
    ctx.fillStyle = '#7fe7ff';
    ctx.beginPath();
    ctx.arc(state.ship.x, state.ship.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawNavTarget(view) {
    if (!view.navTarget) return;
    const t = view.navTarget;
    ctx.save();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(t.x, t.y, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(t.x - 24, t.y);
    ctx.lineTo(t.x + 24, t.y);
    ctx.moveTo(t.x, t.y - 24);
    ctx.lineTo(t.x, t.y + 24);
    ctx.stroke();
    ctx.restore();
  }

  function drawOffscreenMarkers(state, camera) {
    const markers = [];
    for (const planet of state.planets) {
      if (!planet.scanned) markers.push({ x: planet.x, y: planet.y, color: '#8b93a3', label: planet.name });
    }
    if (state.beacon.revealed) markers.push({ x: state.beacon.x, y: state.beacon.y, color: '#ffe066', label: 'BEACON' });
    markers.push({ x: state.station.x, y: state.station.y, color: '#8fd0ff', label: 'STATION' });
    ctx.font = `600 11px ${FONT}`;
    for (const marker of markers) {
      const sx = marker.x - camera.x;
      const sy = marker.y - camera.y;
      if (sx > 0 && sx < FIELD.width && sy > 0 && sy < FIELD.height) continue;
      const cx = clamp(sx, 30, FIELD.width - 30);
      const cy = clamp(sy, 30, FIELD.height - 48);
      // Never draw a marker over the minimap.
      if (cx > MINIMAP.x - 14 && cy < MINIMAP.y + MINIMAP.size + 14) continue;
      const angle = Math.atan2(sy - FIELD.height / 2, sx - FIELD.width / 2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = marker.color;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -7);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = marker.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(marker.label, cx, cy + 12);
    }
  }

  function drawMinimap(state) {
    const { x, y, size } = MINIMAP;
    const scale = size / SECTOR;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, size, size, 6);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    roundRect(ctx, x, y, size, size, 6);
    ctx.clip();
    for (const planet of state.planets) {
      ctx.fillStyle = planet.mapped ? '#59d68a' : planet.scanned ? '#7fe7ff' : '#8b93a3';
      ctx.beginPath();
      ctx.arc(x + planet.x * scale, y + planet.y * scale, planet.mapped ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const item of state.anomalies) {
      if (item.found) continue;
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(x + item.x * scale - 2, y + item.y * scale - 2, 4, 4);
    }
    if (state.beacon.revealed) {
      ctx.fillStyle = '#ffe066';
      ctx.save();
      ctx.translate(x + state.beacon.x * scale, y + state.beacon.y * scale);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }
    ctx.fillStyle = '#8fd0ff';
    ctx.beginPath();
    ctx.arc(x + state.station.x * scale, y + state.station.y * scale, 4, 0, Math.PI * 2);
    ctx.fill();
    const ship = state.ship;
    ctx.save();
    ctx.translate(x + ship.x * scale, y + ship.y * scale);
    ctx.rotate(ship.angle + Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4, 5);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
    ctx.font = `600 10px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('SECTOR MAP', x + 2, y + size + 13);
  }

  function drawHud(state, view) {
    const ship = state.ship;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 12, 12, 250, 108, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    bar(ctx, 22, 22, 230, 20, ship.fuel / 100, ship.fuel < 25 ? PALETTE.fuelLow : PALETTE.fuel, 'FUEL', `${Math.round(ship.fuel)}`);
    bar(ctx, 22, 48, 230, 20, ship.hull / 100, PALETTE.hull, 'HULL', `${Math.round(ship.hull)}%`);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.credit;
    ctx.fillText(`◈ ${ship.credits} cr`, 22, 82);
    ctx.fillStyle = PALETTE.cargo;
    ctx.fillText(`▣ Cargo ${Math.floor(ship.cargo)}/${ship.cargoMax}`, 130, 82);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT_MONO}`;
    ctx.fillText(view.missionTime, 22, 104);
    ctx.fillStyle = '#59d68a';
    ctx.fillText(`MAPPED ${state.mappedCount}/5`, 150, 104);

    drawMinimap(state);

    // Objective line, top centre.
    ctx.font = `600 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const objective = state.won ? 'SURVEY COMPLETE' : state.objective;
    const ow = ctx.measureText(objective).width + 28;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, (FIELD.width - ow) / 2, 12, ow, 30, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    ctx.fillStyle = PALETTE.objective;
    ctx.fillText(objective, FIELD.width / 2, 28);

    // Discovery log, bottom left.
    const logLines = state.log.slice(-5);
    if (logLines.length > 0) {
      ctx.font = `12px ${FONT_MONO}`;
      const lineH = 18;
      const lh = logLines.length * lineH + 22;
      ctx.fillStyle = PALETTE.panel;
      roundRect(ctx, 12, FIELD.height - lh - 12, 520, lh, 8);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.stroke();
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 11px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('DISCOVERY LOG', 22, FIELD.height - lh + 2);
      ctx.font = `12px ${FONT_MONO}`;
      logLines.forEach((entry, index) => {
        const ly = FIELD.height - lh + 18 + index * lineH;
        ctx.fillStyle = PALETTE.dim;
        ctx.fillText(entry.t, 22, ly);
        ctx.fillStyle = PALETTE.logText;
        const text = entry.text.length > 62 ? entry.text.slice(0, 61) + '…' : entry.text;
        ctx.fillText(text, 132, ly);
      });
    }

    // Scan answer, above the log.
    if (state.lastScanText && state.scanPulse <= 0) {
      ctx.font = `600 13px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const sw = ctx.measureText(state.lastScanText).width + 24;
      const sy = FIELD.height - (logLines.length > 0 ? logLines.length * 18 + 34 : 24) - 34;
      ctx.fillStyle = 'rgba(8, 20, 36, 0.9)';
      roundRect(ctx, 12, sy, sw, 26, 6);
      ctx.fill();
      ctx.strokeStyle = '#7fe7ff';
      ctx.stroke();
      ctx.fillStyle = '#7fe7ff';
      ctx.fillText(state.lastScanText, 24, sy + 14);
    }

    // Stranded warning.
    if (ship.fuel <= 0 && !state.docked && !state.won && !state.lost) {
      ctx.font = `700 18px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.danger;
      ctx.fillText('OUT OF FUEL — DRIFTING', FIELD.width / 2, 92);
    }

    // Docked upgrade shop, bottom right.
    if (state.docked && !state.won && !state.lost) {
      const lines = [
        'HAVEN STATION — DOCKED',
        'Refuelling… cargo selling…',
      ];
      const shop = [];
      const upgrades = view.upgrades;
      upgrades.forEach((up, index) => {
        const owned = index === 0 ? ship.engine > 0 : index === 1 ? ship.scanner > 0 : ship.cargoLevel > 0;
        shop.push(`[${up.key}] ${up.name} — ${owned ? 'INSTALLED' : `${up.cost} cr`}`);
      });
      const all = [...lines, ...shop];
      ctx.font = `12px ${FONT}`;
      let maxW = 0;
      for (const line of all) maxW = Math.max(maxW, ctx.measureText(line).width);
      const bw = maxW + 24;
      const bh = all.length * 20 + 16;
      const bx = FIELD.width - bw - 12;
      const by = FIELD.height - bh - 12;
      ctx.fillStyle = PALETTE.panel;
      roundRect(ctx, bx, by, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      all.forEach((line, index) => {
        ctx.fillStyle = index === 0 ? '#ffd166' : PALETTE.text;
        ctx.font = index === 0 ? `600 12px ${FONT}` : `12px ${FONT}`;
        ctx.fillText(line, bx + 12, by + 16 + index * 20);
      });
    }

    // Controls hint, bottom right when not docked.
    if (!state.docked && !state.won && !state.lost) {
      ctx.font = `11px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText('WASD thrust · E scan · click planet to navigate · P pause · M mute', FIELD.width - 14, FIELD.height - 12);
    }
    if (view.muted) {
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('MUTED (M)', FIELD.width - 14, MINIMAP.y + MINIMAP.size + 18);
    }
  }

  function drawTitle(state, view) {
    ctx.fillStyle = 'rgba(4, 7, 15, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe066';
    ctx.font = `700 64px ${FONT}`;
    ctx.fillText('STARLIGHT SURVEY', FIELD.width / 2, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Chart the unknown. Map five worlds. Find the Ancient Beacon.', FIELD.width / 2, 248);
    const panelW = 560;
    const panelH = 190;
    const px = (FIELD.width - panelW) / 2;
    const py = 300;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, px, py, panelW, panelH, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `15px ${FONT}`;
    const lines = [
      'WASD / Arrow keys — thrust (drift is real: plan your burns)',
      'E or click a planet — scan it to learn its resource and hazard',
      'Fly close to a scanned planet — harvest its resource into cargo',
      'Dock at Haven Station — refuel, sell cargo, buy upgrades (keys 1–3)',
      'Map 5 planets to reveal the Ancient Beacon — then reach it.',
    ];
    lines.forEach((line, index) => {
      ctx.fillText(line, FIELD.width / 2, py + 28 + index * 28);
    });
    ctx.fillStyle = '#59d68a';
    ctx.font = `700 22px ${FONT}`;
    const blink = Math.floor(view.time * 2) % 2 === 0;
    if (blink) ctx.fillText('PRESS SPACE OR CLICK TO LAUNCH', FIELD.width / 2, 540);
    if (view.best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `14px ${FONT}`;
      ctx.fillText(`Best survey score: ${view.best}`, FIELD.width / 2, 580);
    }
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `12px ${FONT_MONO}`;
    ctx.fillText('A make.fun bounty entry · original art, music and code · no network needed', FIELD.width / 2, 668);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 7, 15, 0.65)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 44px ${FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, 330);
    ctx.font = `18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or Space to resume', FIELD.width / 2, 380);
  }

  function drawOver(state, view) {
    ctx.fillStyle = 'rgba(4, 7, 15, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (state.won) {
      ctx.fillStyle = '#ffe066';
      ctx.font = `700 52px ${FONT}`;
      ctx.fillText('SURVEY COMPLETE', FIELD.width / 2, 180);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `20px ${FONT}`;
      ctx.fillText('The Ancient Beacon sings. The sector is charted.', FIELD.width / 2, 232);
      ctx.fillStyle = '#59d68a';
      ctx.font = `700 30px ${FONT}`;
      ctx.fillText(`RATING ${view.rating}  ·  SCORE ${state.score}`, FIELD.width / 2, 300);
    } else {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `700 52px ${FONT}`;
      ctx.fillText('MISSION FAILED', FIELD.width / 2, 180);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `20px ${FONT}`;
      ctx.fillText(state.loseReason, FIELD.width / 2, 232);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 30px ${FONT}`;
      ctx.fillText(`SCORE ${state.score}`, FIELD.width / 2, 300);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `16px ${FONT}`;
    const stats = `Planets mapped ${state.mappedCount}/5 · Discoveries ${state.discoveries} · Salvage ${state.salvageFound} · Credits ${state.ship.credits} · ${view.missionTime}`;
    ctx.fillText(stats, FIELD.width / 2, 360);
    if (view.best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `14px ${FONT}`;
      ctx.fillText(`Best survey score: ${view.best}`, FIELD.width / 2, 400);
    }
    const blink = Math.floor(view.time * 2) % 2 === 0;
    if (blink) {
      ctx.fillStyle = '#59d68a';
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText('PRESS SPACE TO SURVEY AGAIN', FIELD.width / 2, 470);
    }
  }

  function draw(state, screen, view) {
    const dpr = resize();
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const time = view.time;
    const camera = cameraFor(state, screen, time);
    ctx.save();
    ctx.translate(-camera.x, -camera.y);
    drawBackground(state, camera, time);
    for (const planet of state.planets) drawPlanet(ctx, planet, time);
    drawStation(state, screen !== SCREEN_TITLE);
    drawAsteroids(state);
    drawSalvage(state, time);
    drawAnomalies(state, time);
    drawBeacon(state, time);
    drawParticles(state);
    drawShip(state, time);
    drawScanPulse(state);
    drawNavTarget(view);
    ctx.restore();
    drawOffscreenMarkers(state, camera);
    if (screen !== SCREEN_TITLE) drawPlanetLabels(state, camera);
    if (screen === SCREEN_TITLE) drawTitle(state, view);
    else {
      drawHud(state, view);
      if (screen === SCREEN_PAUSED) drawPaused();
      if (screen === SCREEN_OVER) drawOver(state, view);
    }
    void dpr;
  }

  return { draw };
}

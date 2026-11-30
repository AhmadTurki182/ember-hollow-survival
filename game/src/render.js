// Drawing only: the world's state and the current screen in, pixels out.
// A camera follows the player across the 2400x1600 clearing; the visible
// window is always 1280x720 logical pixels, scaled to fit the browser window.
// Ground, trees, rocks, fires, wolves and the player are drawn sorted by
// their feet (painter's algorithm), then the day/night tint, firelight and HUD.
import { BUILD, DAYS_TO_WIN, FONT, PALETTE, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TILE = 80;

/** A stable hash of a tile coordinate, for ground variation that never flickers. */
function tileHash(tx, ty) {
  let h = (tx * 374761393 + ty * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, cssW: 1280, cssH: 720 };
  const cam = { x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
    view.cssW = window.innerWidth;
    view.cssH = window.innerHeight;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  /** How dark the night tint is right now, 0 (noon) to 1 (midnight). */
  function nightFactor(tod) {
    if (tod < 0.5) return 0;
    if (tod < 0.58) return (tod - 0.5) / 0.08 * 0.45;
    if (tod < 0.9) return 0.45 + (tod - 0.58) / 0.32 * 0.55;
    if (tod < 0.96) return 1 - (tod - 0.9) / 0.06 * 0.55;
    return 0.45 * (1 - (tod - 0.96) / 0.04);
  }

  function drawGround(state) {
    const x0 = Math.max(0, Math.floor(cam.x / TILE) * TILE);
    const y0 = Math.max(0, Math.floor(cam.y / TILE) * TILE);
    const x1 = Math.min(WORLD.width, cam.x + VIEW.width + TILE);
    const y1 = Math.min(WORLD.height, cam.y + VIEW.height + TILE);
    for (let ty = y0; ty < y1; ty += TILE) {
      for (let tx = x0; tx < x1; tx += TILE) {
        const h = tileHash(tx / TILE, ty / TILE);
        context.fillStyle = h < 0.45 ? PALETTE.grassA : h < 0.8 ? PALETTE.grassB : PALETTE.grassC;
        context.fillRect(tx, ty, TILE, TILE);
        if (h > 0.86) {
          context.fillStyle = PALETTE.dirt;
          context.beginPath();
          context.ellipse(tx + TILE * 0.5, ty + TILE * 0.55, 16, 9, 0, 0, Math.PI * 2);
          context.fill();
        }
        if (h > 0.62 && h <= 0.72) {
          context.fillStyle = '#2a5222';
          context.beginPath();
          context.ellipse(tx + TILE * (0.3 + h * 0.3), ty + TILE * 0.6, 5, 8, 0, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    // The clearing's edge: dark treeline beyond the playable world.
    context.fillStyle = '#1d3a1c';
    context.fillRect(0, 0, WORLD.width, 26);
    context.fillRect(0, WORLD.height - 26, WORLD.width, 26);
    context.fillRect(0, 0, 26, WORLD.height);
    context.fillRect(WORLD.width - 26, 0, 26, WORLD.height);
  }

  function drawTree(r, time) {
    const sway = Math.sin(time * 0.9 + r.sway) * 2;
    context.fillStyle = PALETTE.treeTrunk;
    context.fillRect(r.x - 5, r.y - 14, 10, 22);
    circle(r.x + sway, r.y - 26, 24, PALETTE.treeLeaf);
    circle(r.x - 14 + sway, r.y - 14, 16, PALETTE.treeLeafLight);
    circle(r.x + 14 + sway, r.y - 14, 16, PALETTE.treeLeaf);
    if (r.amount <= 0) {
      context.fillStyle = 'rgba(0,0,0,0.35)';
      context.beginPath();
      context.arc(r.x, r.y - 20, 22, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawRock(r) {
    context.fillStyle = PALETTE.rockDark;
    context.beginPath();
    context.moveTo(r.x - 22, r.y + 8);
    context.lineTo(r.x - 14, r.y - 16);
    context.lineTo(r.x + 6, r.y - 20);
    context.lineTo(r.x + 22, r.y + 2);
    context.lineTo(r.x + 14, r.y + 10);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.rock;
    context.beginPath();
    context.moveTo(r.x - 16, r.y + 4);
    context.lineTo(r.x - 10, r.y - 12);
    context.lineTo(r.x + 6, r.y - 15);
    context.lineTo(r.x + 16, r.y + 2);
    context.closePath();
    context.fill();
  }

  function drawBush(r) {
    circle(r.x - 12, r.y - 6, 14, PALETTE.berryBush);
    circle(r.x + 12, r.y - 8, 14, PALETTE.berryBush);
    circle(r.x, r.y - 14, 15, '#3a7d33');
    if (r.amount > 0) {
      circle(r.x - 10, r.y - 12, 4, PALETTE.berry);
      circle(r.x + 8, r.y - 16, 4, PALETTE.berry);
      circle(r.x + 2, r.y - 6, 4, PALETTE.berry);
    }
  }

  function drawCampfire(s, time) {
    const flick = Math.sin(time * 9 + s.x) * 3 + Math.sin(time * 13.7) * 2;
    context.fillStyle = '#4a3826';
    context.beginPath();
    context.ellipse(s.x, s.y + 6, 26, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.treeTrunk;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(s.x - 18, s.y + 2);
    context.lineTo(s.x + 18, s.y + 10);
    context.moveTo(s.x + 18, s.y + 2);
    context.lineTo(s.x - 18, s.y + 10);
    context.stroke();
    if (!s.lit) return;
    circle(s.x, s.y - 6 + flick * 0.3, 14 + flick * 0.4, PALETTE.fireOuter);
    circle(s.x, s.y - 8, 9 + flick * 0.3, PALETTE.fireMid);
    circle(s.x, s.y - 9, 5, PALETTE.fireCore);
  }

  function drawShelter(s) {
    context.fillStyle = PALETTE.shelter;
    context.beginPath();
    context.moveTo(s.x - 44, s.y + 16);
    context.lineTo(s.x - 30, s.y - 34);
    context.lineTo(s.x + 30, s.y - 34);
    context.lineTo(s.x + 44, s.y + 16);
    context.closePath();
    context.fill();
    context.fillStyle = '#6b4e2e';
    context.fillRect(s.x - 30, s.y - 34, 60, 8);
    context.fillStyle = '#2a1c10';
    context.fillRect(s.x - 12, s.y - 6, 24, 22);
  }

  function drawSpikes(s) {
    context.strokeStyle = PALETTE.spikes;
    context.lineWidth = 4;
    context.lineCap = 'round';
    for (let i = -2; i <= 2; i += 1) {
      context.beginPath();
      context.moveTo(s.x + i * 12, s.y + 14);
      context.lineTo(s.x + i * 12 + (i % 2 === 0 ? 4 : -4), s.y - 18);
      context.stroke();
    }
  }

  function drawPyre(s, time) {
    const flick = Math.sin(time * 8) * 4;
    context.fillStyle = PALETTE.pyre;
    context.fillRect(s.x - 26, s.y - 6, 52, 14);
    context.fillRect(s.x - 18, s.y - 20, 36, 14);
    if (!s.lit) return;
    circle(s.x, s.y - 30 + flick * 0.3, 22 + flick * 0.5, PALETTE.fireOuter);
    circle(s.x, s.y - 34, 14, PALETTE.fireMid);
    circle(s.x, s.y - 36, 8, PALETTE.fireCore);
  }

  function drawWolf(w, time) {
    const bob = Math.sin(time * 10 + w.x) * 2;
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.ellipse(w.x - 14, w.y - 2 + bob, 10, 5, -0.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wolf;
    context.beginPath();
    context.ellipse(w.x, w.y + bob, 18, 11, 0, 0, Math.PI * 2);
    context.fill();
    // Head toward the player (wolves always face their prey).
    circle(w.x + 18, w.y - 6 + bob, 9, PALETTE.wolf);
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(w.x + 12, w.y - 12 + bob);
    context.lineTo(w.x + 14, w.y - 20 + bob);
    context.lineTo(w.x + 18, w.y - 12 + bob);
    context.closePath();
    context.fill();
    circle(w.x + 21, w.y - 8 + bob, 1.8, PALETTE.wolfEye);
    circle(w.x + 21, w.y - 4 + bob, 1.8, PALETTE.wolfEye);
  }

  function drawPlayer(p, time) {
    const blink = p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0;
    if (blink) return;
    const bob = Math.sin(time * 8) * 1.5;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(p.x, p.y + 14, 16, 6, 0, 0, Math.PI * 2);
    context.fill();
    // Cloak body.
    context.fillStyle = PALETTE.playerCloak;
    context.beginPath();
    context.moveTo(p.x, p.y - 18 + bob);
    context.lineTo(p.x - 13, p.y + 12);
    context.lineTo(p.x + 13, p.y + 12);
    context.closePath();
    context.fill();
    // Hooded head.
    circle(p.x, p.y - 16 + bob, 10, PALETTE.player);
    circle(p.x + p.faceX * 3, p.y - 15 + bob + p.faceY * 2, 5.5, '#f7d9a0');
    // Axe, raised while the swing is fresh.
    const swing = p.attackCd > 0.25 ? (0.45 - p.attackCd) * 6 : 0.5;
    const ax = p.x + p.faceX * 20 - p.faceY * 8;
    const ay = p.y - 6 + bob + p.faceY * 20 + p.faceX * 8;
    context.strokeStyle = '#8a6a42';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(p.x, p.y - 4 + bob);
    context.lineTo(ax, ay);
    context.stroke();
    context.fillStyle = '#c9c9cf';
    context.beginPath();
    context.arc(ax + Math.cos(swing) * 6, ay + Math.sin(swing) * 6, 7, 0, Math.PI * 2);
    context.fill();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / (p.maxLife || 1));
      circle(p.x, p.y, p.size, p.color);
    }
    context.globalAlpha = 1;
  }

  function drawWorld(state) {
    const p = state.player;
    cam.x = Math.max(0, Math.min(WORLD.width - VIEW.width, p.x - VIEW.width / 2));
    cam.y = Math.max(0, Math.min(WORLD.height - VIEW.height, p.y - VIEW.height / 2));
    context.save();
    context.translate(-cam.x, -cam.y);
    drawGround(state);

    // Everything that stands on the ground, painted by its feet.
    const drawables = [];
    for (const r of state.resources) if (r.amount > 0 || r.kind === 'tree') drawables.push({ y: r.y, draw: () => (r.kind === 'tree' ? drawTree(r, state.time) : r.kind === 'rock' ? drawRock(r) : drawBush(r)) });
    for (const s of state.structures) {
      drawables.push({ y: s.y, draw: () => (s.kind === 'campfire' ? drawCampfire(s, state.time) : s.kind === 'shelter' ? drawShelter(s) : s.kind === 'spikes' ? drawSpikes(s) : drawPyre(s, state.time)) });
    }
    for (const w of state.wolves) drawables.push({ y: w.y, draw: () => drawWolf(w, state.time) });
    drawables.push({ y: p.y, draw: () => drawPlayer(p, state.time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();

    drawParticles(state);

    // Gather progress ring over the node being worked.
    if (p.gatherTarget && p.gatherProgress > 0) {
      const t = p.gatherTarget;
      context.strokeStyle = 'rgba(255,255,255,0.35)';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(t.x, t.y - 34, 16, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = '#ffd23e';
      context.beginPath();
      context.arc(t.x, t.y - 34, 16, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2);
      context.stroke();
      text('Gathering...', t.x, t.y - 58, 15, PALETTE.text, 'center', 'alphabetic');
    }
    context.restore();

    // --- light and weather over the whole view ---
    const night = nightFactor(state.tod);
    if (night > 0) {
      context.fillStyle = `rgba(8, 12, 38, ${(night * 0.55).toFixed(3)})`;
      context.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (state.tod >= 0.5 && state.tod < 0.58) {
      context.fillStyle = 'rgba(96, 48, 96, 0.14)';
      context.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (state.tod >= 0.96 || state.tod < 0.12) {
      context.fillStyle = 'rgba(255, 170, 90, 0.10)';
      context.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    // Firelight: warm pools around every lit fire, cut through the dark.
    for (const s of state.structures) {
      if ((s.kind !== 'campfire' && s.kind !== 'pyre') || !s.lit) continue;
      const sx = (s.x - cam.x);
      const sy = (s.y - cam.y);
      const radius = s.kind === 'pyre' ? 260 : 170;
      const grad = context.createRadialGradient(sx, sy, 10, sx, sy, radius);
      grad.addColorStop(0, 'rgba(255, 170, 60, 0.30)');
      grad.addColorStop(1, 'rgba(255, 170, 60, 0)');
      context.fillStyle = grad;
      context.beginPath();
      context.arc(sx, sy, radius, 0, Math.PI * 2);
      context.fill();
    }
    // Night fog drifting across the clearing.
    if (night > 0.35) {
      context.fillStyle = `rgba(180, 190, 220, ${((night - 0.35) * 0.10).toFixed(3)})`;
      for (let i = 0; i < 3; i += 1) {
        const fx = ((state.time * 12 + i * 430) % (VIEW.width + 500)) - 250;
        context.beginPath();
        context.ellipse(fx, 140 + i * 190, 260, 34, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function bar(x, y, w, h, frac, color, label, value) {
    context.fillStyle = PALETTE.barBack;
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * Math.max(0, Math.min(1, frac))), h - 4);
    text(label, x, y - 6, 14, PALETTE.text, 'left', 'alphabetic');
    text(value, x + w, y - 6, 14, PALETTE.text, 'right', 'alphabetic');
  }

  function drawHud(state) {
    const p = state.player;
    const inv = state.inventory;
    // Top-left vitals.
    bar(20, 34, 220, 16, p.health / 100, PALETTE.health, 'HEALTH', `${Math.ceil(p.health)}`);
    bar(20, 74, 220, 16, p.hunger / 100, PALETTE.hunger, 'HUNGER', `${Math.ceil(p.hunger)}`);
    bar(20, 114, 220, 16, p.warmth / 100, PALETTE.warmth, 'WARMTH', `${Math.ceil(p.warmth)}`);
    // Top-centre day and clock.
    const dayLabel = `DAY ${state.day} / ${DAYS_TO_WIN}`;
    text(dayLabel, VIEW.width / 2, 26, 24, PALETTE.text, 'center', 'alphabetic');
    const clockW = 220;
    const clockX = VIEW.width / 2 - clockW / 2;
    context.fillStyle = PALETTE.barBack;
    context.fillRect(clockX, 34, clockW, 10);
    const dayFrac = state.tod;
    context.fillStyle = dayFrac < 0.5 ? '#ffd23e' : dayFrac < 0.58 ? '#ff8c2e' : '#7a86c8';
    context.fillRect(clockX + 2, 36, Math.max(0, (clockW - 4) * dayFrac), 6);
    const phase = state.tod < 0.5 ? 'Daytime' : state.tod < 0.58 ? 'Dusk — night soon' : state.tod < 0.96 ? 'Night — wolves hunt' : 'Dawn';
    text(phase, VIEW.width / 2, 62, 15, PALETTE.muted, 'center', 'alphabetic');
    // Top-right tallies.
    text(`Wolves driven off: ${state.kills}`, VIEW.width - 20, 26, 16, PALETTE.text, 'right', 'alphabetic');
    text(`Built: ${state.built}   Gathered: ${state.gathered}`, VIEW.width - 20, 48, 16, PALETTE.muted, 'right', 'alphabetic');
    if (state.day >= DAYS_TO_WIN && !state.pyreLit) {
      text('Survived 5 days — build the SIGNAL PYRE (B, then 4)!', VIEW.width / 2, 92, 18, '#ffd23e', 'center', 'alphabetic');
    }

    // Bottom inventory bar.
    const slots = [
      { key: '1', name: 'Wood', n: inv.wood, hint: '' },
      { key: '2', name: 'Stone', n: inv.stone, hint: '' },
      { key: '3', name: 'Berry', n: inv.berry, hint: 'eat' },
      { key: '4', name: 'Fiber', n: inv.fiber, hint: '' },
    ];
    const slotW = 92;
    const slotH = 56;
    const totalW = slots.length * slotW + (slots.length - 1) * 10;
    let sx = (VIEW.width - totalW) / 2;
    const sy = VIEW.height - slotH - 14;
    for (let i = 0; i < slots.length; i += 1) {
      const s = slots[i];
      context.fillStyle = p.selectedSlot === i ? 'rgba(255, 210, 62, 0.25)' : PALETTE.panel;
      context.fillRect(sx, sy, slotW, slotH);
      context.strokeStyle = p.selectedSlot === i ? '#ffd23e' : PALETTE.panelBorder;
      context.lineWidth = 2;
      context.strokeRect(sx, sy, slotW, slotH);
      text(`${s.key} ${s.name}`, sx + 8, sy + 20, 15, PALETTE.text, 'left', 'alphabetic');
      text(String(s.n), sx + 8, sy + 44, 22, PALETTE.text, 'left', 'alphabetic');
      if (s.hint) text(s.hint, sx + slotW - 8, sy + 44, 13, PALETTE.muted, 'right', 'alphabetic');
      sx += slotW + 10;
    }
    text('WASD move · E gather · Click attack · B build · 1 eat berry · Q bandage · C roast berry (near fire)', VIEW.width / 2, VIEW.height - 76, 14, PALETTE.muted, 'center', 'alphabetic');

    // Messages, bottom-left.
    let my = VIEW.height - 110;
    for (let i = state.messages.length - 1; i >= 0; i -= 1) {
      text(state.messages[i].text, 20, my, 15, PALETTE.text, 'left', 'alphabetic');
      my -= 20;
    }

    // Build menu.
    if (state.buildMenu) {
      const items = [
        { name: BUILD.campfire.name, cost: `5 wood · 3 stone`, ok: inv.wood >= 5 && inv.stone >= 3, key: '1', note: 'Warmth + light. Wolves gnaw it.' },
        { name: BUILD.shelter.name, cost: `8 wood · 4 fiber`, ok: inv.wood >= 8 && inv.fiber >= 4, key: '2', note: 'Warmth + slow healing nearby.' },
        { name: BUILD.spikes.name, cost: `4 wood · 2 stone`, ok: inv.wood >= 4 && inv.stone >= 2, key: '3', note: 'Hurts wolves that push through.' },
        { name: BUILD.pyre.name, cost: `10 wood · 5 stone`, ok: inv.wood >= 10 && inv.stone >= 5 && state.day >= DAYS_TO_WIN, key: '4', note: state.day >= DAYS_TO_WIN ? 'WIN: light it and be rescued!' : `Locked until day ${DAYS_TO_WIN}.` },
      ];
      const w = 520;
      const h = 64 + items.length * 52;
      const x = (VIEW.width - w) / 2;
      const y = (VIEW.height - h) / 2 - 40;
      context.fillStyle = PALETTE.panel;
      context.fillRect(x, y, w, h);
      context.strokeStyle = PALETTE.panelBorder;
      context.lineWidth = 2;
      context.strokeRect(x, y, w, h);
      text('BUILD  (press 1-4, B to close)', VIEW.width / 2, y + 34, 22, PALETTE.text, 'center', 'alphabetic');
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        const iy = y + 56 + i * 52;
        text(`[${it.key}] ${it.name}`, x + 20, iy + 18, 18, it.ok ? PALETTE.text : PALETTE.muted, 'left', 'alphabetic');
        text(it.cost, x + w - 20, iy + 18, 15, it.ok ? '#8fd07a' : '#c96a5a', 'right', 'alphabetic');
        text(it.note, x + 20, iy + 40, 13, PALETTE.muted, 'left', 'alphabetic');
      }
    }
  }

  function drawPanel(title, lines, prompt) {
    const w = 640;
    const h = 150 + lines.length * 32;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(title, VIEW.width / 2, y + 72, 46, PALETTE.text, 'center', 'alphabetic');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 118 + i * 32, 19, PALETTE.muted, 'center', 'alphabetic');
    }
    text(prompt, VIEW.width / 2, y + h - 34, 20, '#ffd23e', 'center', 'alphabetic');
  }

  /** Paint one frame: the world, then the HUD or a panel for the screen. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawWorld(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('EMBER HOLLOW', [
        'You wake in a cold hollow, far from any road.',
        'Gather wood, stone, berries and fiber. Build a campfire',
        'before night — the wolves hunt after dark.',
        `Survive ${DAYS_TO_WIN} days, then raise the signal pyre to be rescued.`,
        best > 0 ? `Best so far: survived ${best} day${best === 1 ? '' : 's'}.` : '',
      ], 'Press Space or click to begin');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The hollow waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      if (state.won) {
        drawPanel('RESCUED!', [
          `You survived ${state.day} day${state.day === 1 ? '' : 's'} in Ember Hollow.`,
          `Wolves driven off: ${state.kills} · Things built: ${state.built}`,
          'Smoke from your pyre brought the rescue party home.',
        ], 'Press Space or click to play again');
      } else {
        drawPanel('THE HOLLOW KEEPS YOU', [
          `You ${state.loseReason || 'did not survive'} on day ${state.day}.`,
          `Wolves driven off: ${state.kills} · Things built: ${state.built}`,
          'Gather more, build a fire earlier, stay warm.',
        ], 'Press Space or click to try again');
      }
    }
  }

  /** Convert canvas CSS pixels to world coordinates (for click-to-face). */
  function screenToWorld(cssX, cssY) {
    const ratio = window.devicePixelRatio || 1;
    const lx = (cssX * ratio - view.x) / view.scale;
    const ly = (cssY * ratio - view.y) / view.scale;
    return { x: lx + cam.x, y: ly + cam.y };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, screenToWorld };
}

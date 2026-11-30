// Ember Hollow — the game's rules and state, with no drawing and no browser
// in it: the player, the clearing's resources, campfires and shelters, the
// wolves that come at night, hunger/warmth/health, gathering, building,
// crafting, and the win/lose conditions. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (sound,
// announcements) without the world knowing about screens.
import { BUILD, CRAFT, DAYS_TO_WIN, DAY_LENGTH, PLAYER, RESOURCE, WOLF, WORLD } from './config.js';
import { range, rangeInt } from './random.js';

export const EVENT_GATHER = 1;
export const EVENT_HIT = 2;
export const EVENT_WOLF_DIED = 4;
export const EVENT_BUILT = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;
export const EVENT_EAT = 64;
export const EVENT_CRAFT = 128;

const KIND_TREE = 'tree';
const KIND_ROCK = 'rock';
const KIND_BUSH = 'bush';

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const player = {
    x: WORLD.width / 2, y: WORLD.height / 2,
    health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, warmth: PLAYER.maxWarmth,
    faceX: 0, faceY: 1, invulnerable: 0, attackCd: 0,
    gatherTarget: null, gatherProgress: 0, selectedSlot: 0,
  };
  const inventory = { wood: 0, stone: 0, berry: 0, fiber: 0 };
  const resources = [];
  const structures = [];
  const wolves = [];
  const particles = [];
  const messages = [];
  const state = {
    player, inventory, resources, structures, wolves, particles, messages,
    day: 1, tod: 0.08, // morning of day one
    time: 0, kills: 0, gathered: 0, built: 0,
    buildMenu: false, buildIndex: 0, won: false, lost: false, loseReason: '',
    pyreLit: false, wolfTimer: 8, shake: 0,
  };

  function say(text) {
    messages.push({ text, ttl: 5 });
    if (messages.length > 5) messages.shift();
  }

  function scatterResources() {
    resources.length = 0;
    const margin = 120;
    for (let i = 0; i < 46; i += 1) {
      resources.push(makeNode(KIND_TREE, margin + random() * (WORLD.width - margin * 2), margin + random() * (WORLD.height - margin * 2)));
    }
    for (let i = 0; i < 26; i += 1) {
      resources.push(makeNode(KIND_ROCK, margin + random() * (WORLD.width - margin * 2), margin + random() * (WORLD.height - margin * 2)));
    }
    for (let i = 0; i < 22; i += 1) {
      resources.push(makeNode(KIND_BUSH, margin + random() * (WORLD.width - margin * 2), margin + random() * (WORLD.height - margin * 2)));
    }
  }

  function makeNode(kind, x, y) {
    const amount = kind === KIND_TREE ? 3 : kind === KIND_ROCK ? 3 : 2;
    return { kind, x, y, amount, maxAmount: amount, regrow: 0, sway: random() * Math.PI * 2 };
  }

  function reset() {
    player.x = WORLD.width / 2;
    player.y = WORLD.height / 2;
    player.health = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.warmth = PLAYER.maxWarmth;
    player.faceX = 0;
    player.faceY = 1;
    player.invulnerable = 0;
    player.attackCd = 0;
    player.gatherTarget = null;
    player.gatherProgress = 0;
    player.selectedSlot = 0;
    inventory.wood = 0;
    inventory.stone = 0;
    inventory.berry = 0;
    inventory.fiber = 0;
    structures.length = 0;
    wolves.length = 0;
    particles.length = 0;
    messages.length = 0;
    state.day = 1;
    state.tod = 0.08;
    state.time = 0;
    state.kills = 0;
    state.gathered = 0;
    state.built = 0;
    state.buildMenu = false;
    state.buildIndex = 0;
    state.won = false;
    state.lost = false;
    state.loseReason = '';
    state.pyreLit = false;
    state.wolfTimer = 8;
    state.shake = 0;
    scatterResources();
  }

  function isNight() {
    return state.tod >= 0.58 && state.tod < 0.96;
  }

  function isDusk() {
    return state.tod >= 0.5 && state.tod < 0.58;
  }

  function nearestLitFire(x, y, maxDist) {
    let best = null;
    let bestD = maxDist * maxDist;
    for (const s of structures) {
      if ((s.kind !== 'campfire' && s.kind !== 'pyre') || !s.lit) continue;
      const d = dist2(x, y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  function nearestShelter(x, y, maxDist) {
    let best = null;
    let bestD = maxDist * maxDist;
    for (const s of structures) {
      if (s.kind !== 'shelter') continue;
      const d = dist2(x, y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  function nearestResource(x, y, maxDist) {
    let best = null;
    let bestD = maxDist * maxDist;
    for (const r of resources) {
      if (r.amount <= 0) continue;
      const d = dist2(x, y, r.x, r.y);
      if (d < bestD) { bestD = d; best = r; }
    }
    return best;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (particles.length >= 220) return;
      const a = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.5 + random() * 0.5, maxLife: 1, color, size: 2 + random() * 3 });
    }
  }

  function gatherYield(node) {
    if (node.kind === KIND_TREE) {
      inventory.wood += RESOURCE.treeWood;
      inventory.fiber += RESOURCE.treeFiber;
      say(`+${RESOURCE.treeWood} wood, +${RESOURCE.treeFiber} fiber`);
    } else if (node.kind === KIND_ROCK) {
      inventory.stone += RESOURCE.rockStone;
      say(`+${RESOURCE.rockStone} stone`);
    } else {
      inventory.berry += RESOURCE.bushBerry;
      say(`+${RESOURCE.bushBerry} berries`);
    }
    state.gathered += 1;
    burst(node.x, node.y - 10, node.kind === KIND_TREE ? '#7ec850' : node.kind === KIND_ROCK ? '#c9c9cf' : '#d6455a', 10, 90);
  }

  function tryGather(dt) {
    const node = nearestResource(player.x, player.y, PLAYER.gatherRange + 26);
    player.gatherTarget = node;
    if (!node) {
      player.gatherProgress = 0;
      return 0;
    }
    player.gatherProgress += dt / PLAYER.gatherTime;
    if (player.gatherProgress >= 1) {
      player.gatherProgress = 0;
      node.amount -= 1;
      if (node.amount <= 0) node.regrow = RESOURCE.regrowTime;
      gatherYield(node);
      return EVENT_GATHER;
    }
    return 0;
  }

  function canAfford(cost) {
    return Object.keys(cost).every((k) => (inventory[k] ?? 0) >= cost[k]);
  }

  function pay(cost) {
    for (const k of Object.keys(cost)) inventory[k] -= cost[k];
  }

  function buildCost(kind) {
    if (kind === 'campfire') return { wood: BUILD.campfire.wood, stone: BUILD.campfire.stone };
    if (kind === 'shelter') return { wood: BUILD.shelter.wood, fiber: BUILD.shelter.fiber };
    if (kind === 'spikes') return { wood: BUILD.spikes.wood, stone: BUILD.spikes.stone };
    return { wood: BUILD.pyre.wood, stone: BUILD.pyre.stone };
  }

  function tryBuild(kind) {
    const cost = buildCost(kind);
    if (!canAfford(cost)) {
      say('Not enough materials.');
      return 0;
    }
    if (kind === 'pyre' && state.day < DAYS_TO_WIN) {
      say(`The signal pyre can only be raised after day ${DAYS_TO_WIN}.`);
      return 0;
    }
    if (kind === 'pyre' && structures.some((s) => s.kind === 'campfire')) {
      // A campfire's flame lights the pyre: the win.
      pay(cost);
      structures.push({ kind: 'pyre', x: player.x + player.faceX * 46, y: player.y + player.faceY * 46, health: 100, lit: true });
      state.pyreLit = true;
      state.won = true;
      state.built += 1;
      say('The signal pyre burns! Rescue will see the smoke!');
      burst(player.x, player.y, '#ffd23e', 30, 160);
      return EVENT_BUILT | EVENT_WIN;
    }
    pay(cost);
    const px = player.x + player.faceX * 52;
    const py = player.y + player.faceY * 52;
    structures.push({
      kind, x: Math.max(40, Math.min(WORLD.width - 40, px)), y: Math.max(40, Math.min(WORLD.height - 40, py)),
      health: kind === 'campfire' ? 60 : kind === 'shelter' ? 120 : 80,
      lit: kind === 'campfire',
    });
    state.built += 1;
    say(`${BUILD[kind].name} built.`);
    burst(px, py, '#ffd23e', 14, 110);
    return EVENT_BUILT;
  }

  function consumeSlot(slot) {
    if (slot === 0) {
      if (inventory.berry <= 0) { say('No berries to eat.'); return 0; }
      inventory.berry -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + 18);
      say('Ate a berry. (+18 hunger)');
      return EVENT_EAT;
    }
    return 0;
  }

  function craft(kind) {
    if (kind === 'bandage') {
      if (inventory.fiber < CRAFT.bandage.fiber) { say('Need 2 fiber for a bandage.'); return 0; }
      inventory.fiber -= CRAFT.bandage.fiber;
      player.health = Math.min(PLAYER.maxHealth, player.health + CRAFT.bandage.heal);
      say(`Bandage applied. (+${CRAFT.bandage.heal} health)`);
      return EVENT_CRAFT;
    }
    if (kind === 'cooked') {
      if (inventory.berry < CRAFT.cooked.berry) { say('Need a berry to roast.'); return 0; }
      if (!nearestLitFire(player.x, player.y, 170)) { say('Roast berries only near a lit campfire.'); return 0; }
      inventory.berry -= CRAFT.cooked.berry;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + CRAFT.cooked.hunger);
      say(`Roasted berry eaten. (+${CRAFT.cooked.hunger} hunger)`);
      return EVENT_CRAFT | EVENT_EAT;
    }
    return 0;
  }

  function attack() {
    if (player.attackCd > 0) return 0;
    player.attackCd = PLAYER.attackCooldown;
    let events = 0;
    let hitAny = false;
    for (const w of wolves) {
      const d = Math.sqrt(dist2(player.x, player.y, w.x, w.y));
      if (d > PLAYER.attackRange + WOLF.radius) continue;
      w.health -= PLAYER.attackDamage;
      hitAny = true;
      burst(w.x, w.y, '#ff5a3c', 8, 120);
      if (w.health <= 0) {
        w.dead = true;
        state.kills += 1;
        events |= EVENT_WOLF_DIED;
        say('Wolf driven off!');
        burst(w.x, w.y, '#8d94a3', 16, 140);
      }
    }
    if (!hitAny) burst(player.x + player.faceX * 40, player.y + player.faceY * 40, '#e8b34b', 4, 60);
    return events;
  }

  function spawnWolf() {
    const angle = random() * Math.PI * 2;
    const r = 520 + random() * 160;
    const x = Math.max(60, Math.min(WORLD.width - 60, player.x + Math.cos(angle) * r));
    const y = Math.max(60, Math.min(WORLD.height - 60, player.y + Math.sin(angle) * r));
    wolves.push({ x, y, health: WOLF.maxHealth, attackCd: 0, target: 'player', dead: false, howl: 0 });
    say('A wolf howls in the dark...');
  }

  function stepWolves(dt) {
    if (isNight() && wolves.length < WOLF.maxAtOnce) {
      state.wolfTimer -= dt;
      if (state.wolfTimer <= 0) {
        spawnWolf();
        state.wolfTimer = WOLF.spawnInterval * (0.8 + random() * 0.5);
      }
    }
    const speed = isNight() ? WOLF.speedNight : WOLF.speed;
    for (const w of wolves) {
      if (w.dead) continue;
      if (w.attackCd > 0) w.attackCd -= dt;
      // Pick a target: the nearest lit campfire is tempting, otherwise the player.
      const fire = nearestLitFire(w.x, w.y, 130);
      const tx = fire ? fire.x : player.x;
      const ty = fire ? fire.y : player.y;
      const dx = tx - w.x;
      const dy = ty - w.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      w.x += (dx / d) * speed * dt;
      w.y += (dy / d) * speed * dt;
      // Spike walls hurt wolves that push through them.
      for (const s of structures) {
        if (s.kind !== 'spikes') continue;
        if (Math.sqrt(dist2(w.x, w.y, s.x, s.y)) < 46) {
          w.health -= 14 * dt;
          if (w.health <= 0 && !w.dead) {
            w.dead = true;
            state.kills += 1;
            say('A wolf died on the spikes!');
          }
        }
      }
      if (fire && d < 52 && w.attackCd <= 0) {
        w.attackCd = WOLF.attackCooldown;
        fire.health -= WOLF.fireDamage;
        burst(fire.x, fire.y, '#ff8c2e', 8, 100);
        if (fire.health <= 0) {
          fire.lit = false;
          say('Your campfire was smashed out!');
        }
      } else if (!fire && d < WOLF.attackRange + PLAYER.radius && w.attackCd <= 0 && player.invulnerable <= 0) {
        w.attackCd = WOLF.attackCooldown;
        player.health -= WOLF.damage;
        player.invulnerable = PLAYER.invulnerable;
        state.shake = 0.25;
        burst(player.x, player.y, '#e5534b', 10, 130);
        say('A wolf bites you!');
        if (player.health <= 0) {
          player.health = 0;
          state.lost = true;
          state.loseReason = 'slain by wolves';
          return EVENT_HIT | EVENT_OVER;
        }
        return EVENT_HIT;
      }
    }
    // Remove the dead.
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      if (wolves[i].dead) wolves.splice(i, 1);
    }
    return 0;
  }

  function stepNeeds(dt) {
    player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
    const nearFire = nearestLitFire(player.x, player.y, 170);
    const nearShelter = nearestShelter(player.x, player.y, 110);
    if (nearFire || nearShelter) {
      player.warmth = Math.min(PLAYER.maxWarmth, player.warmth + 22 * dt);
    } else if (isNight()) {
      player.warmth = Math.max(0, player.warmth - PLAYER.warmthDrainNight * dt);
    } else {
      player.warmth = Math.max(0, player.warmth - PLAYER.warmthDrainDay * dt);
    }
    if (player.hunger <= 0) {
      player.health -= PLAYER.starveDamage * dt;
      if (player.health <= 0) {
        player.health = 0;
        state.lost = true;
        state.loseReason = 'starved';
        return EVENT_OVER;
      }
    }
    if (player.warmth <= 0) {
      player.health -= PLAYER.freezeDamage * dt;
      if (player.health <= 0) {
        player.health = 0;
        state.lost = true;
        state.loseReason = 'froze in the dark';
        return EVENT_OVER;
      }
    }
    if (player.hunger > 60 && player.warmth > 40 && player.health > 0 && player.health < PLAYER.maxHealth) {
      player.health = Math.min(PLAYER.maxHealth, player.health + 2 * dt);
    }
    return 0;
  }

  function collide(dt) {
    // Trees, rocks and shelters block movement; bushes and fires do not.
    const solids = [];
    for (const r of resources) {
      if (r.amount <= 0 || r.kind === KIND_BUSH) continue;
      solids.push({ x: r.x, y: r.y, radius: r.kind === KIND_TREE ? 16 : 20 });
    }
    for (const s of structures) {
      if (s.kind === 'shelter') solids.push({ x: s.x, y: s.y, radius: 44 });
      if (s.kind === 'spikes') solids.push({ x: s.x, y: s.y, radius: 22 });
    }
    for (const o of solids) {
      const dx = player.x - o.x;
      const dy = player.y - o.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const min = o.radius + PLAYER.radius - 4;
      if (d > 0 && d < min) {
        player.x = o.x + (dx / d) * min;
        player.y = o.y + (dy / d) * min;
      }
    }
    player.x = Math.max(PLAYER.radius, Math.min(WORLD.width - PLAYER.radius, player.x));
    player.y = Math.max(PLAYER.radius, Math.min(WORLD.height - PLAYER.radius, player.y));
  }

  /**
   * One fixed step. `cmd` is { mx, my, interactHeld, attack, buildToggle,
   * buildChoice, consume, craft } — fields may be omitted. Returns EVENT_* flags.
   */
  function step(dt, cmd = {}) {
    if (state.won || state.lost) return 0;
    let events = 0;
    state.time += dt;

    // --- clock ---
    const prevTod = state.tod;
    state.tod += dt / DAY_LENGTH;
    if (state.tod >= 1) {
      state.tod -= 1;
      state.day += 1;
      say(`Day ${state.day} dawns. ${state.day > DAYS_TO_WIN ? 'Build the signal pyre!' : `${DAYS_TO_WIN - state.day + 1} day(s) left to survive.`}`);
    }
    if (prevTod < 0.58 && state.tod >= 0.58) say('Night falls. The wolves are coming...');

    if (cmd.ambient) {
      // Title-screen backdrop: the clearing lives, but nothing can hurt the player.
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      return 0;
    }

    // --- movement ---
    const len = Math.hypot(cmd.mx || 0, cmd.my || 0);
    if (len > 0) {
      const nx = (cmd.mx || 0) / len;
      const ny = (cmd.my || 0) / len;
      player.x += nx * PLAYER.speed * dt;
      player.y += ny * PLAYER.speed * dt;
      player.faceX = nx;
      player.faceY = ny;
    }
    collide(dt);

    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.attackCd > 0) player.attackCd = Math.max(0, player.attackCd - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);

    // --- actions ---
    if (cmd.buildToggle) state.buildMenu = !state.buildMenu;
    if (typeof cmd.buildChoice === 'number') {
      const kinds = ['campfire', 'shelter', 'spikes', 'pyre'];
      const kind = kinds[cmd.buildChoice];
      if (kind) {
        events |= tryBuild(kind);
        state.buildMenu = false;
      }
    }
    if (typeof cmd.consume === 'number') events |= consumeSlot(cmd.consume);
    if (cmd.craft) events |= craft(cmd.craft);
    if (cmd.attack) events |= attack();
    if (cmd.interactHeld) events |= tryGather(dt);
    else {
      player.gatherTarget = null;
      player.gatherProgress = 0;
    }

    // --- needs, wolves, regrowth ---
    events |= stepNeeds(dt);
    if (state.lost) return events | EVENT_OVER;
    events |= stepWolves(dt);
    if (state.lost) return events | EVENT_OVER;

    for (const r of resources) {
      if (r.amount <= 0 && r.regrow > 0) {
        r.regrow -= dt;
        if (r.regrow <= 0) r.amount = r.maxAmount;
      }
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 40 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      messages[i].ttl -= dt;
      if (messages[i].ttl <= 0) messages.splice(i, 1);
    }
    // Campfire embers drift up while it burns.
    if (random() < 0.3) {
      const fire = structures.find((s) => s.kind === 'campfire' && s.lit);
      if (fire && particles.length < 200) {
        particles.push({ x: fire.x + (random() - 0.5) * 20, y: fire.y - 8, vx: (random() - 0.5) * 12, vy: -46 - random() * 30, life: 0.8, maxLife: 0.8, color: '#ff8c2e', size: 2 });
      }
    }
    return events;
  }

  // --- helpers for screenshots and tests (not part of live play) ---
  function setTime(day, tod) {
    state.day = day;
    state.tod = tod;
  }

  function give(item, n) {
    inventory[item] = (inventory[item] ?? 0) + n;
  }

  function placeStructure(kind, x, y) {
    structures.push({ kind, x, y, health: 100, lit: kind === 'campfire' || kind === 'pyre' });
    if (kind === 'pyre') state.pyreLit = true;
    return structures[structures.length - 1];
  }

  function spawnWolfAt(x, y) {
    wolves.push({ x, y, health: WOLF.maxHealth, attackCd: 0, target: 'player', dead: false, howl: 0 });
  }

  function teleport(x, y) {
    player.x = x;
    player.y = y;
  }

  reset();
  return {
    state, reset, step, isNight, isDusk,
    nearestResource, nearestLitFire, nearestShelter,
    setTime, give, placeStructure, spawnWolfAt, teleport,
  };
}

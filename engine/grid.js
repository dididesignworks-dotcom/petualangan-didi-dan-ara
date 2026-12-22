import { GRID_COLS, GRID_ROWS, terrainFor } from './terrain.js';

export { GRID_COLS, GRID_ROWS };

/** Koordinat papan, misalnya {x:5,y:3} -> "F4". */
export const cellName = ({ x, y }) => `${String.fromCharCode(65 + x)}${y + 1}`;

const idx = (x, y) => y * GRID_COLS + x;
const inside = (x, y) => x >= 0 && y >= 0 && x < GRID_COLS && y < GRID_ROWS;

/** Jarak dalam kotak; diagonal dihitung satu kotak seperti aturan dasar D&D 5e. */
export const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

const tile = (terrain, x, y) => (inside(x, y) ? terrain.rows[y][x] : '#');

function edgeOpen(terrain, a, b) {
  if (a.x !== b.x) return !terrain.walls.has(`v${Math.min(a.x, b.x)},${a.y}`);
  return !terrain.walls.has(`h${a.x},${Math.min(a.y, b.y)}`);
}

/** Bisakah melangkah satu kotak dari a ke b? `through(tile)` menentukan petak yang boleh dilalui. */
function stepOpen(terrain, a, b, through) {
  if (!inside(b.x, b.y) || !through(tile(terrain, b.x, b.y))) return false;
  if (a.x === b.x || a.y === b.y) return edgeOpen(terrain, a, b);
  // Diagonal: minimal satu dari dua jalur siku harus terbuka
  return [
    { x: b.x, y: a.y },
    { x: a.x, y: b.y },
  ].some((c) => through(tile(terrain, c.x, c.y)) && edgeOpen(terrain, a, c) && edgeOpen(terrain, c, b));
}

const walkable = (t) => t === '.';
const seeThrough = (t) => t !== '#';

export const isWalkable = (locationId, cell) => tile(terrainFor(locationId), cell.x, cell.y) === '.';

/**
 * Sebaran langkah dari `start`. `blocked` = kotak yang tidak boleh dilewati (musuh).
 * Mengembalikan Map "indeks kotak" -> { x, y, cost, prev }.
 */
export function flood(locationId, start, { maxCost = Infinity, blocked = [] } = {}) {
  const terrain = terrainFor(locationId);
  const wall = new Set(blocked.map((c) => idx(c.x, c.y)));
  const seen = new Map([[idx(start.x, start.y), { ...start, cost: 0, prev: null }]]);
  const queue = [seen.get(idx(start.x, start.y))];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.cost >= maxCost) continue;
    // Langkah lurus dicoba dulu supaya jalurnya tidak zig-zag
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const next = { x: cur.x + dx, y: cur.y + dy };
      const key = idx(next.x, next.y);
      if (!inside(next.x, next.y) || seen.has(key) || wall.has(key)) continue;
      if (!stepOpen(terrain, cur, next, walkable)) continue;
      const node = { ...next, cost: cur.cost + 1, prev: cur };
      seen.set(key, node);
      queue.push(node);
    }
  }
  return seen;
}

export function pathTo(reach, cell) {
  const path = [];
  for (let node = reach.get(idx(cell.x, cell.y)); node; node = node.prev) path.unshift({ x: node.x, y: node.y });
  return path;
}

export const nodeAt = (reach, cell) => reach.get(idx(cell.x, cell.y)) || null;

/** Garis pandang: langkahi garis lurus kotak demi kotak, berhenti bila terhalang dinding. */
export function hasSight(locationId, a, b) {
  const terrain = terrainFor(locationId);
  const steps = distance(a, b);
  let prev = a;
  for (let i = 1; i <= steps; i++) {
    const cell = { x: Math.round(a.x + ((b.x - a.x) * i) / steps), y: Math.round(a.y + ((b.y - a.y) * i) / steps) };
    if (!stepOpen(terrain, prev, cell, seeThrough)) return false;
    prev = cell;
  }
  return true;
}

/** Ubah titik peta (0..1) ke kotak terdekat yang bisa diinjak. */
export function cellFromPoint(locationId, point) {
  const want = {
    x: Math.min(GRID_COLS - 1, Math.max(0, Math.floor((point?.x ?? 0.5) * GRID_COLS))),
    y: Math.min(GRID_ROWS - 1, Math.max(0, Math.floor((point?.y ?? 0.5) * GRID_ROWS))),
  };
  let best = null;
  for (let y = 0; y < GRID_ROWS; y++) {
    for (let x = 0; x < GRID_COLS; x++) {
      if (!isWalkable(locationId, { x, y })) continue;
      const d = (x - want.x) ** 2 + (y - want.y) ** 2;
      if (!best || d < best.d) best = { x, y, d };
    }
  }
  return best ? { x: best.x, y: best.y } : want;
}

// ---------- Posisi petarung ----------

const isHostile = (foe) => foe.hp > 0 && !foe.calm;

/** Musuh aktif menghalangi jalan; rekan dan monster damai boleh dilewati tapi tidak ditempati. */
export function moveOptions(combat, key, maxCost) {
  const others = Object.entries(combat.pos).filter(([k]) => k !== key);
  const mover = combat.foes.find((f) => f.key === key);
  const isEnemy = (k) => {
    const foe = combat.foes.find((f) => f.key === k);
    // Yang pingsan boleh dilangkahi, supaya lorong sempit tidak buntu
    return mover ? !foe && !(combat.downed || []).includes(k) : Boolean(foe && isHostile(foe));
  };
  const reach = flood(combat.locationId, combat.pos[key], {
    maxCost,
    blocked: others.filter(([k]) => isEnemy(k)).map(([, c]) => c),
  });
  const taken = new Set(others.map(([, c]) => idx(c.x, c.y)));
  const cells = [...reach.values()].filter((n) => n.cost > 0 && !taken.has(idx(n.x, n.y)));
  return { reach, cells };
}

/** Musuh yang mendapat serangan kesempatan bila pemain menempuh `path`. */
export function provokedBy(combat, path) {
  if (combat.turn?.disengaged) return [];
  const hits = [];
  for (let i = 1; i < path.length; i++) {
    for (const foe of combat.foes) {
      const at = combat.pos[foe.key];
      if (!at || !isHostile(foe) || !foe.reaction || hits.some((h) => h.foe.key === foe.key)) continue;
      if (distance(path[i - 1], at) <= 1 && distance(path[i], at) > 1) hits.push({ foe, step: i });
    }
  }
  return hits;
}

/** Bisakah serangan dengan jangkauan `reach`/`range` mengenai target? */
export function rangeCheck(combat, fromKey, toKey, rule) {
  const a = combat.pos[fromKey];
  const b = combat.pos[toKey];
  if (!a || !b) return { ok: false, dist: 99, long: false, melee: false, reason: 'jauh' };
  const dist = distance(a, b);
  const sight = hasSight(combat.locationId, a, b);
  const melee = dist <= (rule.reach || 0);
  const [near = 0, far = near] = rule.range || [];
  const ok = sight && (melee || dist <= far);
  return { ok, dist, melee, long: !melee && dist > near, reason: ok ? '' : sight ? 'jauh' : 'terhalang' };
}

/** Kotak yang bisa dituju skill perpindahan seketika: dalam jarak, terlihat, dan kosong. */
export function teleportCells(combat, key, limit = 6) {
  const from = combat.pos[key];
  const taken = new Set(Object.entries(combat.pos).filter(([k]) => k !== key).map(([, c]) => idx(c.x, c.y)));
  return [...flood(combat.locationId, from).values()]
    .filter((c) => c.cost > 0 && distance(from, c) <= limit && !taken.has(idx(c.x, c.y)) && hasSight(combat.locationId, from, c))
    .map(({ x, y }) => ({ x, y, cost: 0 }));
}

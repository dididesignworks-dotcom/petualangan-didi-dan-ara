import { GRID_COLS, GRID_ROWS, terrainFor } from './terrain.js';

export { GRID_COLS, GRID_ROWS };

/** Koordinat papan, misalnya {x:5,y:3} -> "F4". */
export const cellName = ({ x, y }) => `${String.fromCharCode(65 + x)}${y + 1}`;

const idx = (x, y) => y * GRID_COLS + x;
const inside = (x, y) => x >= 0 && y >= 0 && x < GRID_COLS && y < GRID_ROWS;

/** Jarak dalam kotak; diagonal dihitung satu kotak seperti aturan papan D&D. */
export const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

const tile = (terrain, x, y) => (inside(x, y) ? terrain.rows[y][x] : '#');
const walkable = (t) => t === '.' || t === ':' || t === '%';
const stepCost = (t) => (t === ':' || t === '%' ? 2 : 1);

export const isWalkable = (locationId, cell) => walkable(tile(terrainFor(locationId), cell.x, cell.y));
export const isRough = (locationId, cell) => stepCost(tile(terrainFor(locationId), cell.x, cell.y)) > 1;
/** Semak lebat menutupi siapa pun di dalamnya. */
export const isThicket = (locationId, cell) => tile(terrainFor(locationId), cell.x, cell.y) === '%';

function edgeOpen(terrain, a, b) {
  if (a.x !== b.x) return !terrain.walls.has(`v${Math.min(a.x, b.x)},${a.y}`);
  return !terrain.walls.has(`h${a.x},${Math.min(a.y, b.y)}`);
}

/** Bisakah melangkah satu kotak dari a ke b? Langkah diagonal tidak boleh memotong sudut dinding. */
function stepOpen(terrain, a, b) {
  if (!walkable(tile(terrain, b.x, b.y))) return false;
  if (a.x === b.x || a.y === b.y) return edgeOpen(terrain, a, b);
  return [
    { x: b.x, y: a.y },
    { x: a.x, y: b.y },
  ].every((c) => tile(terrain, c.x, c.y) !== '#' && edgeOpen(terrain, a, c) && edgeOpen(terrain, c, b));
}

/**
 * Sebaran langkah termurah dari `start`. `blocked` = kotak yang tidak boleh dilewati (musuh).
 * Mengembalikan Map "indeks kotak" -> { x, y, cost, prev }, urut dari yang terdekat.
 */
export function flood(locationId, start, { maxCost = Infinity, blocked = [] } = {}) {
  const terrain = terrainFor(locationId);
  const shut = new Set(blocked.map((c) => idx(c.x, c.y)));
  const best = new Map();
  const queue = [{ x: start.x, y: start.y, cost: 0, prev: null }];
  while (queue.length > 0) {
    let at = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].cost < queue[at].cost) at = i;
    const [cur] = queue.splice(at, 1);
    const key = idx(cur.x, cur.y);
    if (best.has(key)) continue;
    best.set(key, cur);
    // Langkah lurus dicoba dulu supaya jalurnya tidak zig-zag
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const next = { x: cur.x + dx, y: cur.y + dy };
      if (!inside(next.x, next.y) || best.has(idx(next.x, next.y)) || shut.has(idx(next.x, next.y))) continue;
      if (!stepOpen(terrain, cur, next)) continue;
      const cost = cur.cost + stepCost(tile(terrain, next.x, next.y));
      if (cost <= maxCost) queue.push({ ...next, cost, prev: cur });
    }
  }
  return best;
}

export function pathTo(reach, cell) {
  const path = [];
  for (let node = reach.get(idx(cell.x, cell.y)); node; node = node.prev) path.unshift({ x: node.x, y: node.y });
  return path;
}

export const nodeAt = (reach, cell) => reach.get(idx(cell.x, cell.y)) || null;

// ---------- Pandangan & perlindungan ----------

/** Apakah garis lurus dari titik (x0,y0) ke (x1,y1) terpotong dinding? Satuan: kotak. */
function lineBlocked(terrain, x0, y0, x1, y1) {
  const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 16);
  let prev = { x: Math.floor(x0), y: Math.floor(y0) };
  for (let i = 1; i <= steps; i++) {
    const cell = { x: Math.floor(x0 + ((x1 - x0) * i) / steps), y: Math.floor(y0 + ((y1 - y0) * i) / steps) };
    if (cell.x === prev.x && cell.y === prev.y) continue;
    if (tile(terrain, cell.x, cell.y) === '#') return true;
    if (cell.x !== prev.x && cell.y !== prev.y) {
      // Lewat tepat di sudut: tertutup hanya bila kedua sisinya tertutup
      const open = [{ x: cell.x, y: prev.y }, { x: prev.x, y: cell.y }].some(
        (c) => tile(terrain, c.x, c.y) !== '#' && edgeOpen(terrain, prev, c) && edgeOpen(terrain, c, cell)
      );
      if (!open) return true;
    } else if (!edgeOpen(terrain, prev, cell)) return true;
    prev = cell;
  }
  return false;
}

const AIM_POINTS = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]];

/** Berapa dari lima titik kotak `b` yang tertutup dinding bila dilihat dari tengah kotak `a`. */
function hiddenPoints(locationId, a, b) {
  const terrain = terrainFor(locationId);
  return AIM_POINTS.filter(([px, py]) => lineBlocked(terrain, a.x + 0.5, a.y + 0.5, b.x + px, b.y + py)).length;
}

export const hasSight = (locationId, a, b) => hiddenPoints(locationId, a, b) < AIM_POINTS.length;

/** Kotak yang dilalui garis tengah dari a ke b, tanpa ujung-ujungnya. */
function cellsBetween(a, b) {
  const steps = distance(a, b);
  return Array.from({ length: Math.max(0, steps - 1) }, (_, i) => ({
    x: Math.round(a.x + ((b.x - a.x) * (i + 1)) / steps),
    y: Math.round(a.y + ((b.y - a.y) * (i + 1)) / steps),
  }));
}

/**
 * Perlindungan target di `b` terhadap serangan dari `a`:
 * 0 = tidak ada, 2 = separuh, 5 = tiga perempat, Infinity = tertutup total.
 */
export function coverFrom(locationId, a, b, bystanders = []) {
  const shut = hiddenPoints(locationId, a, b);
  if (shut === AIM_POINTS.length) return Infinity;
  if (shut >= 3) return 5;
  const terrain = terrainFor(locationId);
  const between = cellsBetween(a, b);
  const screened = between.some((c) => tile(terrain, c.x, c.y) === 'o' || bystanders.some((o) => o.x === c.x && o.y === c.y));
  return shut > 0 || screened ? 2 : 0;
}

/** Perlindungan antara dua petarung; siapa pun yang berdiri di antaranya ikut menghalangi. */
export function coverBetween(combat, fromKey, toKey, at = {}) {
  const pos = { ...combat.pos, ...at };
  const a = pos[fromKey];
  const b = pos[toKey];
  if (!a || !b) return 0;
  const downed = combat.downed || [];
  const others = Object.entries(pos).filter(([k]) => k !== fromKey && k !== toKey && !downed.includes(k)).map(([, c]) => c);
  return coverFrom(combat.locationId, a, b, others);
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
  // Yang takut tidak bisa mendekati sumber rasa takutnya
  const dread = combat.pos[combat.conditions?.[key]?.takut?.by];
  const limit = dread ? distance(combat.pos[key], dread) : 0;
  const cells = [...reach.values()].filter((n) => n.cost > 0 && !taken.has(idx(n.x, n.y)) && (!dread || distance(n, dread) >= limit));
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
  if (!a || !b) return { ok: false, dist: 99, long: false, melee: false, cover: 0, reason: 'jauh' };
  const dist = distance(a, b);
  const cover = coverBetween(combat, fromKey, toKey);
  const sight = cover !== Infinity;
  const melee = dist <= (rule.reach || 0);
  const [near = 0, far = near] = rule.range || [];
  const ok = sight && (melee || dist <= far);
  return { ok, dist, melee, long: !melee && dist > near, cover: sight ? cover : 0, reason: ok ? '' : sight ? 'jauh' : 'terhalang' };
}

/** Kotak yang bisa dituju skill perpindahan seketika: dalam jarak, terlihat, dan kosong. */
export function teleportCells(combat, key, limit = 6) {
  const from = combat.pos[key];
  const taken = new Set(Object.entries(combat.pos).filter(([k]) => k !== key).map(([, c]) => idx(c.x, c.y)));
  return [...flood(combat.locationId, from).values()]
    .filter((c) => c.cost > 0 && distance(from, c) <= limit && !taken.has(idx(c.x, c.y)) && hasSight(combat.locationId, from, c))
    .map(({ x, y }) => ({ x, y, cost: 0 }));
}

/** Boleh bersembunyi? Semua musuh aktif harus terhalang tiga perempat ke atas, atau karakternya di semak lebat. */
export function canHide(combat, key, cell = combat.pos[key]) {
  if (isThicket(combat.locationId, cell)) return true;
  return combat.foes.filter((f) => isHostile(f) && combat.pos[f.key]).every((f) => coverBetween(combat, f.key, key, { [key]: cell }) >= 5);
}

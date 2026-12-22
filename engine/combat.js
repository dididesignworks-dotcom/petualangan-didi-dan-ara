import { monsterProfile } from './bestiary.js';
import { randomDie, rollDice } from './dice.js';
import { cellFromPoint, cellName, distance, flood, hasSight, moveOptions, nodeAt, pathTo, provokedBy, rangeCheck, teleportCells } from './grid.js';
import { formatDice, parseDice, signed, statMod } from './notation.js';
import { describeDice } from './rollRequest.js';
import {
  attackBonus,
  attackSkills,
  classifySkill,
  extractDice,
  hasCunningAction,
  healNotation,
  isMagic,
  itemHeal,
  itemIsBonus,
  passiveSkill,
  saveBonus,
  skillRule,
  speedCells,
} from './skills.js';

/**
 * Mesin pertarungan turn-based di atas papan kotak. Semua fungsi mengubah objek `state`:
 *   { room, chars: {K1, K2}, messages: [], fx: [], now, die }
 * lalu server menyimpan hasilnya dalam satu transaksi Firestore.
 *
 * Fase: initiative -> turn <-> roll -> ... -> victory | defeat | peace
 *       "gm"   = aksi bebas sedang dinarasikan GM
 *       "save" = skill monster menunggu dadu bertahan pemain
 * Tiap giliran pemain punya jatah: 1 aksi, 1 aksi bonus, dan gerak sejauh kecepatannya.
 */

const DOWNED = 'Pingsan/Kelelahan';
const REVIVE_DC = 10;
const STAT_NAME = { str: 'Kuat', dex: 'Lincah', con: 'Tahan', int: 'Pintar', wis: 'Bijak', cha: 'Pesona' };

export class CombatError extends Error {
  constructor(message) {
    super(message);
    this.status = 409;
  }
}

const otherSlot = (slot) => (slot === 'K1' ? 'K2' : 'K1');
const isDown = (char) => !char || Number(char.hp) <= 0;
const d20 = (mod) => (mod === 0 ? '1d20' : `1d20${signed(mod)}`);

// ---------- Utilitas state ----------

function say(state, text, tone = 'info') {
  state.messages.push({
    sender: 'SYSTEM',
    senderUid: 'combat',
    senderName: 'Pertarungan',
    type: 'combat',
    tone,
    text,
  });
}

function sayRoll(state, slot, request, roll, outcome, extra = {}) {
  state.messages.push({
    sender: slot,
    senderUid: 'combat',
    senderName: state.chars[slot]?.name || slot,
    type: 'roll',
    text: request.check,
    sentToGm: true,
    roll: {
      requestId: request.id,
      check: request.check,
      notation: roll.notation,
      dice: roll.dice,
      kept: roll.kept,
      mod: roll.mod,
      total: roll.total,
      mode: roll.mode,
      visibility: 'public',
      outcome,
      isCrit: roll.isCrit,
      isFumble: roll.isFumble,
      ...extra,
    },
  });
}

function pushFx(state, key, kind, amount, crit = false) {
  state.fx.push({ id: `fx-${state.now}-${state.fx.length}`, key, kind, amount, crit });
}

const foeByKey = (combat, key) => combat.foes.find((f) => f.key === key);
export const hostileFoes = (combat) => combat.foes.filter((f) => f.hp > 0 && !f.calm);
const consciousSlots = (state) => ['K1', 'K2'].filter((s) => state.chars[s] && !isDown(state.chars[s]));
const hostileBeside = (combat, key) =>
  hostileFoes(combat).some((f) => combat.pos[f.key] && distance(combat.pos[key], combat.pos[f.key]) <= 1);

function requestId(state) {
  state.seq = (state.seq || 0) + 1;
  return `cbt-${state.now}-${state.seq}`;
}

function focusFoe(state, foe) {
  state.room.activeEncounter = {
    kind: 'monster',
    id: foe.monsterId,
    foeKey: foe.key,
    name: foe.name,
    subtitle: '',
    imageAssetId: foe.imageAssetId || '',
    statusEffect: 'normal',
  };
}

/** Salin HP & sikap musuh ke daftar monster dunia supaya peta & GM tahu keadaan terakhirnya. */
function syncMonsters(state) {
  const { combat } = state.room;
  state.room.monsters = (state.room.monsters || []).map((m) => {
    const group = combat.foes.filter((f) => f.monsterId === m.id);
    if (group.length === 0) return m;
    const alive = group.filter((f) => f.hp > 0);
    const calm = alive.length > 0 && alive.every((f) => f.calm);
    const hp = group.length === 1 ? group[0].hp : alive.length === 0 ? 0 : m.hpMax;
    return { ...m, hp, revealed: true, attitude: calm ? alive[0].calm : 'musuh' };
  });
}

function setRequest(state, slot, request) {
  state.room.pendingRollRequest = makeRequest(state, slot, request);
  state.room.combat.phase = 'roll';
}

function makeRequest(state, slot, request) {
  return {
    id: requestId(state),
    player: slot,
    dc: null,
    mode: 'normal',
    purpose: '',
    action: '',
    riders: [],
    ...request,
    prompt: request.prompt || `Lempar ${describeDice(request.notation)} untuk ${request.check}.`,
  };
}

function spendUse(state, slot, skillId, amount = 1) {
  const char = state.chars[slot];
  char.skills = (char.skills || []).map((sk) =>
    sk.id === skillId && sk.uses > 0 ? { ...sk, uses: Math.max(0, sk.uses - amount) } : sk
  );
}

function markDowned(state) {
  if (state.room.combat) state.room.combat.downed = ['K1', 'K2'].filter((s) => state.chars[s] && isDown(state.chars[s]));
}

function healChar(state, slot, amount) {
  const char = state.chars[slot];
  const before = Number(char.hp) || 0;
  char.hp = Math.min(Number(char.hpMax) || before, before + Math.max(0, amount));
  if (before <= 0 && char.hp > 0) char.status = 'Siaga';
  markDowned(state);
  const gained = char.hp - before;
  pushFx(state, slot, 'heal', gained);
  return gained;
}

function hurtChar(state, slot, amount, crit = false) {
  const char = state.chars[slot];
  char.hp = Math.max(0, (Number(char.hp) || 0) - amount);
  pushFx(state, slot, 'damage', amount, crit);
  markDowned(state);
  if (char.hp > 0) return;
  char.status = DOWNED;
  say(state, `${char.name} pingsan! Rekannya bisa membangunkannya.`, 'down');
}

/** Dua sumber yang berlawanan saling menghapus, seperti aturan Advantage D&D. */
const rollMode = (adv, dis) => (adv && !dis ? 'adv' : dis && !adv ? 'dis' : 'normal');

/** Kritis menggandakan jumlah dadu, bukan bonus tetapnya. */
function critDice(notation, crit) {
  const parsed = parseDice(notation) || parseDice('1d4');
  return formatDice(parsed.terms.map((t) => ({ ...t, count: crit ? t.count * 2 : t.count })), parsed.mod);
}

// ---------- Mulai pertarungan & inisiatif ----------

/** Tempatkan pemain di titik party, musuh beberapa kotak di depannya. */
function placeEveryone(state, foes) {
  const { room } = state;
  const loc = (room.locations || []).find((l) => l.id === room.partyLocationId);
  const spot = (loc?.spots || []).find((s) => s.name === room.partySpotName) || loc?.spots?.[0];
  const start = cellFromPoint(room.partyLocationId, spot);
  const cells = [...flood(room.partyLocationId, start).values()];
  const pos = {};
  const free = (c) => !Object.values(pos).some((p) => p.x === c.x && p.y === c.y);
  const players = ['K1', 'K2'].filter((s) => state.chars[s]);
  players.forEach((slot) => {
    const c = cells.find(free) || start;
    pos[slot] = { x: c.x, y: c.y };
  });
  for (const foe of foes) {
    const lair = foe.lair ? cellFromPoint(room.partyLocationId, foe.lair) : null;
    const open = cells.filter((c) => free(c) && players.every((s) => distance(c, pos[s]) >= 2));
    const ideal = open.filter((c) => c.cost >= 4 && c.cost <= 6 && hasSight(room.partyLocationId, start, c));
    const pool = ideal.length > 0 ? ideal : open.length > 0 ? open.slice(-12) : cells.filter(free);
    const pick = lair
      ? pool.reduce((a, b) => (distance(b, lair) < distance(a, lair) ? b : a), pool[0])
      : pool[state.die(pool.length) - 1];
    pos[foe.key] = pick ? { x: pick.x, y: pick.y } : { ...start };
  }
  return pos;
}

/** foes: [{ monster, count }] */
export function startCombat(state, foes, { shieldedIds = [] } = {}) {
  const list = [];
  for (const { monster, count } of foes) {
    const profile = monsterProfile(monster);
    const total = Math.max(1, Math.min(4, count || 1));
    for (let i = 0; i < total && list.length < 6; i++) {
      const hpMax = Math.max(1, Number(monster.hpMax) || 10);
      const hp = total === 1 ? Math.min(hpMax, Number(monster.hp) || hpMax) : hpMax;
      list.push({
        key: `m${list.length + 1}`,
        monsterId: monster.id,
        name: total > 1 ? `${monster.name} ${i + 1}` : monster.name,
        imageAssetId: monster.imageAssetId || '',
        hp,
        hpMax,
        ac: Number(monster.ac) || 12,
        speed: profile.speed,
        skills: profile.skills.map(({ desc: _desc, ...sk }) => sk),
        initMod: profile.initMod,
        shielded: shieldedIds.includes(monster.id),
        reaction: true,
        calm: null,
        refused: 0,
        cooldowns: {},
        lair: monster.spot || null,
      });
    }
  }
  if (list.length === 0) return false;

  const players = ['K1', 'K2'].filter((s) => state.chars[s]);
  const initiativeRequests = {};
  const order = players.map((slot) => {
    const char = state.chars[slot];
    const mod = statMod(char.stats?.dex);
    if (isDown(char)) {
      return { key: slot, kind: 'player', name: char.name, mod, init: rollDice(d20(mod), 'normal', state.die).total };
    }
    initiativeRequests[slot] = {
      id: `init-${state.now}-${slot}`,
      kind: 'initiative',
      player: slot,
      check: 'Inisiatif (Lincah)',
      notation: d20(mod),
      dc: null,
      mode: 'normal',
      purpose: 'menentukan urutan giliran',
      action: '',
      riders: [],
      prompt: 'Lempar D20 untuk menentukan urutan giliran bertarung.',
    };
    return { key: slot, kind: 'player', name: char.name, mod, init: null };
  });
  for (const foe of list) {
    order.push({
      key: foe.key,
      kind: 'foe',
      name: foe.name,
      mod: foe.initMod,
      init: rollDice(d20(foe.initMod), 'normal', state.die).total,
    });
  }

  const pos = placeEveryone(state, list);
  state.room.combat = {
    id: `combat-${state.now}`,
    locationId: state.room.partyLocationId || '',
    round: 0,
    phase: 'initiative',
    turnIndex: -1,
    foes: list.map(({ lair: _lair, ...foe }) => foe),
    pos,
    downed: players.filter((s) => isDown(state.chars[s])),
    order,
    initiativeRequests,
    saveRequests: {},
    effects: { dodge: [], help: [], shaken: [], rooted: [], vex: {}, sap: {}, slow: {} },
    turn: null,
    pending: null,
    pendingSave: null,
  };
  state.room.pendingRollRequest = null;
  syncMonsters(state);
  focusFoe(state, state.room.combat.foes[0]);
  say(state, `Pertarungan dimulai! Lawan: ${list.map((f) => f.name).join(', ')}. Lempar inisiatif!`, 'start');
  if (Object.keys(initiativeRequests).length === 0) beginRounds(state);
  return true;
}

function beginRounds(state) {
  const { combat } = state.room;
  combat.order.sort(
    (a, b) => b.init - a.init || b.mod - a.mod || (a.kind === b.kind ? 0 : a.kind === 'player' ? -1 : 1)
  );
  combat.initiativeRequests = {};
  combat.round = 1;
  combat.turnIndex = -1;
  say(state, `Urutan giliran: ${combat.order.map((o) => `${o.name} (${o.init})`).join(' → ')}`, 'order');
  nextTurn(state);
}

// ---------- Alur giliran ----------

/** Pertarungan selesai? Panggil setelah HP atau sikap siapa pun berubah. */
function checkEnd(state) {
  const { combat } = state.room;
  if (hostileFoes(combat).length === 0) {
    // Musuh terakhir ditumbangkan = menang, walau ada monster lain yang sudah berdamai
    finish(state, !state.finalBlow && combat.foes.some((f) => f.calm) ? 'peace' : 'victory');
    return true;
  }
  if (consciousSlots(state).length === 0) {
    finish(state, 'defeat');
    return true;
  }
  return false;
}

function nextTurn(state) {
  const { room } = state;
  const { combat } = room;
  combat.pending = null;
  combat.turn = null;
  room.pendingRollRequest = null;

  for (let guard = 0; guard < 80; guard++) {
    if (checkEnd(state)) return;

    combat.turnIndex += 1;
    if (combat.turnIndex >= combat.order.length) {
      combat.turnIndex = 0;
      combat.round += 1;
    }
    const entry = combat.order[combat.turnIndex];

    if (entry.kind === 'foe') {
      const foe = foeByKey(combat, entry.key);
      if (foe.hp > 0 && !foe.calm && foeTurn(state, foe) === 'wait') return;
      continue;
    }

    const slot = entry.key;
    // Efek "sampai awal giliranmu berikutnya" berakhir di sini
    combat.effects.dodge = combat.effects.dodge.filter((s) => s !== slot);
    for (const effect of ['sap', 'slow']) {
      for (const [key, by] of Object.entries(combat.effects[effect])) if (by === slot) delete combat.effects[effect][key];
    }
    if (isDown(state.chars[slot])) {
      say(state, `${entry.name} masih pingsan, gilirannya terlewat.`, 'down');
      continue;
    }
    const rooted = combat.effects.rooted.includes(slot);
    combat.effects.rooted = combat.effects.rooted.filter((s) => s !== slot);
    const speed = rooted ? 0 : speedCells(state.chars[slot]);
    combat.phase = 'turn';
    combat.turn = { slot, action: true, bonus: true, move: speed, speed, rooted, disengaged: false, offhand: false, light: false, sneak: false };
    room.activeTurn = slot;
    if (rooted) say(state, `${entry.name} masih terjerat dan tidak bisa bergerak di giliran ini.`, 'hurt');
    return;
  }
}

function finish(state, result) {
  const { combat } = state.room;
  combat.phase = result;
  combat.pending = null;
  combat.pendingSave = null;
  combat.saveRequests = {};
  combat.turn = null;
  state.room.pendingRollRequest = null;
  syncMonsters(state);
  for (const slot of ['K1', 'K2']) {
    const char = state.chars[slot];
    if (char && isDown(char)) {
      char.hp = 1;
      char.status = 'Siaga';
    }
  }
  if (result === 'victory') say(state, 'Semua musuh tumbang. Pertarungan selesai!', 'win');
  else if (result === 'peace') say(state, 'Senjata diturunkan. Pertarungan berakhir damai!', 'win');
  else say(state, 'Kalian berdua tumbang…', 'down');
  state.ended = result;
}

// ---------- Giliran monster ----------

function foeTurn(state, foe) {
  const { combat } = state.room;
  foe.reaction = true;
  for (const id of Object.keys(foe.cooldowns)) {
    foe.cooldowns[id] -= 1;
    if (foe.cooldowns[id] <= 0) delete foe.cooldowns[id];
  }
  focusFoe(state, foe);
  const speed = Math.max(0, foe.speed - (combat.effects.slow[foe.key] ? 2 : 0));
  const targets = consciousSlots(state);
  const here = combat.pos[foe.key];
  const engaged = targets.filter((s) => distance(here, combat.pos[s]) <= 1);

  // Monster tidak meninggalkan pemain di sebelahnya, jadi tidak memancing serangan kesempatan
  const { reach, cells } = moveOptions(combat, foe.key, speed);
  const stands = [{ ...here, cost: 0 }, ...cells]
    .filter((c) => engaged.every((s) => distance(c, combat.pos[s]) <= 1))
    .sort((a, b) => a.cost - b.cost);
  const canHit = (cell, slot, skill) => {
    const d = distance(cell, combat.pos[slot]);
    const limit = skill.radius || skill.range?.[1] || skill.range || skill.reach || 1;
    return d <= limit && hasSight(combat.locationId, cell, combat.pos[slot]);
  };

  const [basic, ...specials] = foe.skills;
  const ready = specials.filter((sk) => !foe.cooldowns[sk.id]);
  const plans = [];
  if (ready.length > 0 && state.die(100) <= 60) plans.push(ready[state.die(ready.length) - 1]);
  plans.push(basic, ...ready.filter((sk) => sk.type === 'attack' && sk !== plans[0]));

  for (const skill of plans) {
    let best = null;
    for (const cell of stands) {
      const hits = targets.filter((s) => canHit(cell, s, skill));
      if (hits.length > (best?.hits.length || 0) && (!best || skill.radius)) best = { cell, hits };
    }
    if (!best) continue;
    walk(state, foe, reach, best.cell);
    if (skill.cooldown) foe.cooldowns[skill.id] = skill.cooldown;
    if (skill.type === 'save') return foeSaveSkill(state, foe, skill, skill.radius ? best.hits : [best.hits[state.die(best.hits.length) - 1]]);
    foeAttack(state, foe, best.hits[state.die(best.hits.length) - 1], skill);
    return undefined;
  }

  // Belum terjangkau: berlari mendekat (gerak dua kali lipat, aksinya habis)
  const far = moveOptions(combat, foe.key, speed * 2);
  const goal = targets
    .flatMap((s) => [...flood(combat.locationId, combat.pos[s]).values()].map((n) => ({ ...n })))
    .reduce((map, n) => {
      const key = `${n.x},${n.y}`;
      if (!map.has(key) || map.get(key) > n.cost) map.set(key, n.cost);
      return map;
    }, new Map());
  const toGoal = (c) => goal.get(`${c.x},${c.y}`) ?? 99;
  const closest = far.cells.reduce((a, b) => (toGoal(b) < toGoal(a) || (toGoal(b) === toGoal(a) && b.cost < a.cost) ? b : a), { ...here, cost: 0 });
  if (closest.cost > 0) {
    combat.pos[foe.key] = { x: closest.x, y: closest.y };
    say(state, `${foe.name} berlari mendekat ke ${cellName(closest)}.`, 'move');
  } else {
    say(state, `${foe.name} mengintai dari ${cellName(here)}.`, 'move');
  }
  return undefined;
}

function walk(state, foe, reach, cell) {
  if (!nodeAt(reach, cell) || cell.cost === 0) return;
  state.room.combat.pos[foe.key] = { x: cell.x, y: cell.y };
  say(state, `${foe.name} bergerak ke ${cellName(cell)}.`, 'move');
}

function foeAttack(state, foe, slot, skill, label = 'memakai') {
  const { combat } = state.room;
  const char = state.chars[slot];
  const shooting = !skill.reach && distance(combat.pos[foe.key], combat.pos[slot]) <= 1;
  const hampered = combat.effects.dodge.includes(slot) || Boolean(combat.effects.sap[foe.key]) || shooting;
  delete combat.effects.sap[foe.key];

  const roll = rollDice(d20(skill.hit), hampered ? 'dis' : 'normal', state.die);
  const ac = Number(char.ac) || 10;
  const hit = roll.isCrit || (!roll.isFumble && roll.total >= ac);
  const tally = `${roll.total} vs AC ${ac}${roll.mode === 'dis' ? ', Disadvantage' : ''}`;
  if (!hit) {
    pushFx(state, slot, 'miss', 0);
    say(state, `${foe.name} ${label} ${skill.name} ke ${char.name} (${tally}): meleset!`, 'miss');
    return;
  }
  const dmg = Math.max(1, rollDice(critDice(skill.damage, roll.isCrit), 'normal', state.die).total);
  say(state, `${foe.name} ${label} ${skill.name} ke ${char.name} (${tally}): kena! -${dmg} HP${roll.isCrit ? ' (KRITIS)' : ''}`, 'hurt');
  hurtChar(state, slot, dmg, roll.isCrit);
}

/** Skill yang harus ditahan: pemain sendiri yang melempar dadu bertahannya. */
function foeSaveSkill(state, foe, skill, slots) {
  const { combat } = state.room;
  const dmg = skill.damage ? Math.max(1, rollDice(skill.damage, 'normal', state.die).total) : 0;
  combat.phase = 'save';
  combat.pendingSave = { foeKey: foe.key, skill, damage: dmg };
  combat.saveRequests = {};
  for (const slot of slots) {
    combat.saveRequests[slot] = makeRequest(state, slot, {
      kind: 'save',
      check: `Bertahan (${STAT_NAME[skill.stat]})`,
      notation: d20(saveBonus(state.chars[slot], skill.stat)),
      dc: skill.dc,
      purpose: `menahan ${skill.name} dari ${foe.name}`,
    });
  }
  say(state, `${foe.name} memakai ${skill.name}! ${slots.map((s) => state.chars[s].name).join(' & ')} harus bertahan.`, 'hurt');
  return 'wait';
}

function resolveSave(state, slot, request) {
  const { combat } = state.room;
  const { skill, damage } = combat.pendingSave;
  const roll = rollDice(request.notation, request.mode, state.die);
  const success = roll.isCrit || (!roll.isFumble && roll.total >= request.dc);
  const taken = success ? (skill.half ? Math.floor(damage / 2) : 0) : damage;
  const char = state.chars[slot];
  sayRoll(state, slot, request, roll, success ? 'Bertahan!' : 'Gagal', taken > 0 ? { damage: taken } : {});

  const notes = [];
  if (taken > 0) notes.push(`-${taken} HP`);
  if (!success && skill.effect) {
    const list = combat.effects[skill.effect];
    if (!list.includes(slot)) list.push(slot);
    notes.push(skill.effect === 'rooted' ? 'terjerat (tidak bisa bergerak giliran berikutnya)' : 'goyah (serangan berikutnya Disadvantage)');
  }
  say(state, `${char.name} ${success ? 'berhasil menahan' : 'gagal menahan'} ${skill.name}${notes.length ? `: ${notes.join(', ')}` : ''}.`, success ? 'info' : 'hurt');
  if (taken > 0) hurtChar(state, slot, taken);
  else pushFx(state, slot, success ? 'block' : 'hex', 0);

  const { [slot]: _done, ...rest } = combat.saveRequests;
  combat.saveRequests = rest;
  if (Object.keys(rest).length === 0) {
    combat.pendingSave = null;
    nextTurn(state);
  }
  return {
    ...roll,
    outcome: success ? 'Bertahan!' : 'Gagal',
    note: success ? (taken > 0 ? 'Damage hanya setengah.' : 'Kamu lolos tanpa efek.') : 'Efeknya mengenaimu.',
  };
}

// ---------- Aksi pemain ----------

export function currentPlayer(combat) {
  const entry = combat?.order?.[combat.turnIndex];
  return entry?.kind === 'player' ? entry.key : null;
}

function requireTurn(state, slot) {
  const { combat } = state.room;
  if (!combat) throw new CombatError('Tidak ada pertarungan yang sedang berjalan.');
  if (state.room.pendingRollRequest) throw new CombatError('Selesaikan dulu lemparan dadu yang diminta.');
  if (combat.phase !== 'turn' && combat.phase !== 'gm') throw new CombatError('Belum waktunya memilih aksi.');
  if (currentPlayer(combat) !== slot || !combat.turn) throw new CombatError('Sekarang bukan giliran karakter ini.');
  return combat;
}

/** Pakai jatah aksi atau aksi bonus giliran ini. */
function spend(state, cost) {
  const { turn } = state.room.combat;
  if (cost === 'bonus') {
    if (!turn.bonus) throw new CombatError('Aksi bonus giliran ini sudah terpakai.');
    turn.bonus = false;
  } else {
    if (!turn.action) throw new CombatError('Aksi giliran ini sudah terpakai.');
    turn.action = false;
  }
}

function backToTurn(state) {
  if (checkEnd(state)) return;
  const { combat } = state.room;
  combat.phase = 'turn';
  combat.pending = null;
  state.room.pendingRollRequest = null;
}

function requireRange(combat, slot, key, rule, name) {
  const check = rangeCheck(combat, slot, key, rule);
  if (check.ok) return check;
  throw new CombatError(
    check.reason === 'terhalang'
      ? `${name} terhalang rintangan.`
      : `${name} terlalu jauh (${check.dist} kotak). Bergerak mendekat dulu.`
  );
}

export function takeAction(state, slot, action = {}) {
  const combat = requireTurn(state, slot);
  const char = state.chars[slot];
  const mate = otherSlot(slot);
  const cunning = action.bonus && hasCunningAction(char) ? 'bonus' : 'action';

  switch (action.type) {
    case 'move':
      return moveTo(state, slot, { x: Number(action.x), y: Number(action.y) });

    case 'attack': {
      const skill = attackSkills(char).find((sk) => sk.id === action.skillId);
      if (!skill) throw new CombatError('Skill serangan tidak ditemukan.');
      if (skill.uses === 0) throw new CombatError(`${skill.name} sudah habis dipakai.`);
      const rule = skillRule(skill);
      const foe = pickFoe(combat, action.targetKey);
      const range = requireRange(combat, slot, foe.key, rule, foe.name);
      spend(state, 'action');
      if (skill.uses > 0) spendUse(state, slot, skill.id);
      combat.turn.light = Boolean(rule.light);
      return beginAttack(state, slot, foe, skill, range, skill.damage);
    }

    case 'offhand': {
      const skill = (char.skills || []).find((sk) => skillRule(sk).mastery === 'nick');
      if (!skill || !combat.turn.offhand) throw new CombatError('Tusukan tangan kiri belum tersedia.');
      const foe = pickFoe(combat, action.targetKey);
      const range = requireRange(combat, slot, foe.key, skillRule(skill), foe.name);
      combat.turn.offhand = false;
      // Serangan tangan kiri tidak menambahkan bonus stat ke damage
      return beginAttack(state, slot, foe, { ...skill, name: `${skill.name} (tangan kiri)` }, range, extractDice(skill.damage).replace(/[+-]\d+$/, ''));
    }

    case 'heal': {
      const skill = (char.skills || []).find((sk) => sk.id === action.skillId && classifySkill(sk) === 'heal');
      if (!skill) throw new CombatError('Skill pemulihan tidak ditemukan.');
      if (skill.uses === 0) throw new CombatError(`${skill.name} sudah habis dipakai.`);
      const rule = skillRule(skill);
      const target = rule.selfOnly ? slot : action.targetKey === mate ? mate : slot;
      return startHeal(state, slot, target, {
        label: skill.name,
        notation: healNotation(skill),
        pool: skill.uses,
        skillId: skill.id,
        cost: rule.cost,
        rule,
      });
    }

    case 'item': {
      const item = (state.room.items || []).find((it) => it.id === action.itemId);
      const heal = itemHeal(item);
      if (!item || !heal || Number(item.qty) <= 0) throw new CombatError('Item itu tidak bisa dipakai sekarang.');
      return startHeal(state, slot, action.targetKey === mate ? mate : slot, {
        label: item.name,
        notation: heal === 'full' ? null : heal,
        full: heal === 'full',
        itemId: item.id,
        cost: itemIsBonus(item) ? 'bonus' : 'action',
        rule: { reach: 1 },
      });
    }

    case 'teleport': {
      const skill = (char.skills || []).find((sk) => sk.id === action.skillId && classifySkill(sk) === 'teleport');
      if (!skill) throw new CombatError('Skill perpindahan tidak ditemukan.');
      if (skill.uses === 0) throw new CombatError(`${skill.name} sudah habis dipakai.`);
      const cell = { x: Number(action.x), y: Number(action.y) };
      if (!teleportCells(combat, slot, skillRule(skill).range?.[0]).some((c) => c.x === cell.x && c.y === cell.y)) {
        throw new CombatError('Kotak itu tidak bisa dituju.');
      }
      spend(state, skillRule(skill).cost);
      if (skill.uses > 0) spendUse(state, slot, skill.id);
      combat.pos[slot] = cell;
      say(state, `${char.name} memakai ${skill.name} dan muncul di ${cellName(cell)}!`, 'move');
      return backToTurn(state);
    }

    case 'dash':
      spend(state, cunning);
      combat.turn.move += combat.turn.speed;
      say(state, `${char.name} berlari: jatah gerak bertambah ${combat.turn.speed} kotak.`, 'move');
      return backToTurn(state);

    case 'disengage':
      spend(state, cunning);
      combat.turn.disengaged = true;
      say(state, `${char.name} mundur dengan aman: geraknya tidak memancing serangan kesempatan.`, 'move');
      return backToTurn(state);

    case 'dodge':
      spend(state, 'action');
      combat.effects.dodge = [...new Set([...combat.effects.dodge, slot])];
      say(state, `${char.name} bertahan: serangan ke arahnya Disadvantage sampai giliran berikutnya.`, 'info');
      return backToTurn(state);

    case 'help':
      if (isDown(state.chars[mate])) throw new CombatError('Rekanmu sedang pingsan. Bangunkan dulu.');
      if (!hostileBeside(combat, slot)) throw new CombatError('Kamu harus berada di sebelah musuh untuk membuka celah.');
      spend(state, 'action');
      combat.effects.help = [...new Set([...combat.effects.help, mate])];
      say(state, `${char.name} membuka celah: serangan ${state.chars[mate].name} berikutnya Advantage!`, 'info');
      return backToTurn(state);

    case 'revive':
      if (!isDown(state.chars[mate])) throw new CombatError('Rekanmu tidak pingsan.');
      requireRange(combat, slot, mate, { reach: 1 }, state.chars[mate].name);
      spend(state, 'action');
      combat.pending = { kind: 'revive', target: mate };
      return setRequest(state, slot, {
        kind: 'revive',
        check: 'Bijak (Pertolongan)',
        notation: d20(statMod(char.stats?.wis)),
        dc: REVIVE_DC,
        purpose: `membangunkan ${state.chars[mate].name}`,
      });

    case 'end':
      say(state, `${char.name} mengakhiri giliran.`, 'info');
      return nextTurn(state);

    default:
      throw new CombatError('Aksi tidak dikenal.');
  }
}

function pickFoe(combat, key) {
  const foe = foeByKey(combat, key) || hostileFoes(combat)[0];
  if (!foe || foe.hp <= 0) throw new CombatError('Target itu sudah tumbang.');
  if (foe.calm) throw new CombatError(`${foe.name} sudah tidak bermusuhan.`);
  return foe;
}

function moveTo(state, slot, cell) {
  const { combat } = state.room;
  const { turn } = combat;
  if (turn.rooted) throw new CombatError('Kamu terjerat dan tidak bisa bergerak di giliran ini.');
  const { reach, cells } = moveOptions(combat, slot, turn.move);
  if (!cells.some((c) => c.x === cell.x && c.y === cell.y)) throw new CombatError('Kotak itu di luar jangkauan gerakmu.');
  const path = pathTo(reach, cell);
  const char = state.chars[slot];

  // Meninggalkan musuh di sebelah tanpa Mundur Aman memancing serangan kesempatan
  let stop = path.length - 1;
  for (const { foe, step } of provokedBy(combat, path)) {
    if (isDown(char)) break;
    foe.reaction = false;
    foeAttack(state, foe, slot, foe.skills[0], 'mendapat kesempatan dan memakai');
    if (isDown(char)) stop = step - 1;
  }
  const end = path[stop];
  combat.pos[slot] = end;
  turn.move -= stop;
  if (stop > 0) say(state, `${char.name} bergerak ke ${cellName(end)} (${stop} kotak).`, 'move');
  if (checkEnd(state)) return undefined;
  if (isDown(char)) return nextTurn(state);
  return backToTurn(state);
}

function beginAttack(state, slot, foe, skill, range, damage) {
  const { combat } = state.room;
  const char = state.chars[slot];
  const adv = combat.effects.vex[slot] === foe.key || combat.effects.help.includes(slot);
  const shootingClose = !range.melee && hostileBeside(combat, slot);
  const dis = combat.effects.shaken.includes(slot) || range.long || shootingClose;
  combat.effects.help = combat.effects.help.filter((s) => s !== slot);
  combat.effects.shaken = combat.effects.shaken.filter((s) => s !== slot);
  if (combat.effects.vex[slot] === foe.key) delete combat.effects.vex[slot];
  focusFoe(state, foe);
  const mode = rollMode(adv, dis);
  combat.pending = { kind: 'attack', skill, damage, targetKey: foe.key, mode, dis, melee: range.melee, crit: false };
  if (skillRule(skill).autoHit) return requestDamage(state, slot);
  const why = dis ? (range.long ? ' (jarak jauh)' : shootingClose ? ' (musuh terlalu dekat)' : ' (goyah)') : '';
  return setRequest(state, slot, {
    kind: 'attack',
    check: `Serang · ${skill.name}`,
    notation: d20(attackBonus(char, skill)),
    mode,
    purpose: `menyerang ${foe.name}${why}`,
  });
}

function startHeal(state, slot, target, opts) {
  const { combat } = state.room;
  const char = state.chars[slot];
  const patient = state.chars[target];
  const missing = (Number(patient.hpMax) || 0) - (Number(patient.hp) || 0);
  if (missing <= 0) throw new CombatError(`HP ${patient.name} masih penuh.`);
  if (target !== slot) requireRange(combat, slot, target, opts.rule, patient.name);
  spend(state, opts.cost);
  if (opts.itemId) useItem(state, opts.itemId);

  if (opts.notation) {
    if (opts.skillId) spendUse(state, slot, opts.skillId);
    combat.pending = { kind: 'heal', target, label: opts.label };
    return setRequest(state, slot, {
      kind: 'heal',
      check: opts.label,
      notation: opts.notation,
      purpose: `memulihkan HP ${patient.name}`,
    });
  }
  // Tanpa dadu: kolam HP (Sentuhan Penyembuh) atau pulih penuh
  const amount = opts.full ? missing : Math.min(missing, opts.pool > 0 ? opts.pool : missing);
  if (opts.skillId) spendUse(state, slot, opts.skillId, amount);
  const gained = healChar(state, target, amount);
  say(state, `${char.name} memakai ${opts.label}: ${patient.name} pulih +${gained} HP.`, 'heal');
  return backToTurn(state);
}

function useItem(state, itemId) {
  state.room.items = (state.room.items || [])
    .map((it) => (it.id === itemId ? { ...it, qty: Number(it.qty) - 1 } : it))
    .filter((it) => it.id !== itemId || it.qty > 0);
}

// ---------- Hasil lemparan dadu ----------

function riderOptions(state, slot, pending) {
  const { turn } = state.room.combat;
  return (state.chars[slot].skills || [])
    .filter((sk) => classifySkill(sk) === 'rider' && sk.uses !== 0)
    .map((sk) => ({ sk, rule: skillRule(sk) }))
    .filter(({ rule }) => (rule.cost !== 'bonus' || turn.bonus) && (!rule.meleeOnly || pending.melee))
    .map(({ sk, rule }) => ({ id: sk.id, name: sk.name, notation: extractDice(sk.damage), uses: sk.uses, cost: rule.cost }));
}

function requestDamage(state, slot) {
  const { combat } = state.room;
  const { pending, turn } = combat;
  const char = state.chars[slot];
  const foe = foeByKey(combat, pending.targetKey);
  const base = parseDice(extractDice(pending.damage) || '1d4');
  const terms = [...base.terms];

  // Serangan Diam-Diam: Advantage, atau rekan siaga berada di sebelah target; batal bila Disadvantage
  const sneak = passiveSkill(char, 'sneak');
  const mate = otherSlot(slot);
  const mateBeside = !isDown(state.chars[mate]) && distance(combat.pos[mate], combat.pos[foe.key]) <= 1;
  const sneaky =
    sneak && !turn.sneak && skillRule(pending.skill).finesse && pending.mode !== 'dis' && (pending.mode === 'adv' || mateBeside);
  if (sneaky) {
    turn.sneak = true;
    terms.push(...parseDice(extractDice(sneak.damage)).terms);
  }

  return setRequest(state, slot, {
    kind: 'damage',
    check: `Damage · ${pending.skill.name}`,
    notation: critDice(formatDice(terms, base.mod), pending.crit),
    purpose: `melukai ${foe.name}${sneaky ? ` (termasuk ${sneak.name})` : ''}`,
    riders: riderOptions(state, slot, pending),
  });
}

/** Permintaan dadu yang wajib diselesaikan oleh `slot`, bila ada. */
export function requestFor(room, slot) {
  if (room?.pendingRollRequest?.player === slot) return room.pendingRollRequest;
  return room?.combat?.initiativeRequests?.[slot] || room?.combat?.saveRequests?.[slot] || null;
}

export function resolveCombatRoll(state, slot, request, { riderIds = [] } = {}) {
  const { combat } = state.room;
  if (!combat) throw new CombatError('Pertarungan sudah selesai.');
  const char = state.chars[slot];

  if (request.kind === 'initiative') {
    const roll = rollDice(request.notation, 'normal', state.die);
    combat.order = combat.order.map((o) => (o.key === slot ? { ...o, init: roll.total } : o));
    const { [slot]: _done, ...rest } = combat.initiativeRequests;
    combat.initiativeRequests = rest;
    const plain = { ...roll, isCrit: false, isFumble: false };
    sayRoll(state, slot, request, plain, `Inisiatif ${roll.total}`);
    if (Object.keys(rest).length === 0) beginRounds(state);
    return { ...plain, outcome: `Inisiatif ${roll.total}`, note: 'Makin tinggi, makin dulu giliranmu.' };
  }
  if (request.kind === 'save') return resolveSave(state, slot, request);

  const { pending } = combat;
  if (!pending) throw new CombatError('Lemparan ini sudah tidak berlaku.');

  if (request.kind === 'attack') {
    const foe = foeByKey(combat, pending.targetKey);
    const roll = rollDice(request.notation, request.mode, state.die);
    const hit = roll.isCrit || (!roll.isFumble && roll.total >= foe.ac);
    const outcome = roll.isCrit ? 'KRITIS!' : hit ? 'Kena!' : 'Meleset';
    sayRoll(state, slot, request, roll, outcome);
    if (hit) {
      pending.crit = roll.isCrit;
      requestDamage(state, slot);
      return { ...roll, outcome, note: roll.isCrit ? 'Natural 20! Dadu damage digandakan.' : `Seranganmu mengenai ${foe.name}. Lempar damage!` };
    }
    pushFx(state, foe.key, 'miss', 0);
    offerOffhand(state, slot, pending);
    backToTurn(state);
    return { ...roll, outcome, note: `${foe.name} berhasil menghindar.` };
  }

  if (request.kind === 'damage') return resolveDamage(state, slot, request, riderIds);

  if (request.kind === 'heal') {
    const roll = rollDice(request.notation, 'normal', state.die);
    const gained = healChar(state, pending.target, roll.total);
    const name = state.chars[pending.target].name;
    sayRoll(state, slot, request, roll, `+${gained} HP`);
    say(state, `${char.name} memakai ${pending.label}: ${name} pulih +${gained} HP.`, 'heal');
    backToTurn(state);
    return { ...roll, outcome: `+${gained} HP`, note: `${name} terasa lebih segar.` };
  }

  if (request.kind === 'revive') {
    const roll = rollDice(request.notation, request.mode, state.die);
    const success = roll.isCrit || (!roll.isFumble && roll.total >= REVIVE_DC);
    const name = state.chars[pending.target].name;
    sayRoll(state, slot, request, roll, success ? 'Berhasil' : 'Gagal');
    if (success) {
      healChar(state, pending.target, 1);
      say(state, `${char.name} membangunkan ${name}!`, 'heal');
    } else {
      say(state, `${name} belum sadar juga.`, 'miss');
    }
    backToTurn(state);
    return { ...roll, outcome: success ? 'Berhasil' : 'Gagal', note: success ? `${name} sadar kembali!` : 'Coba lagi di giliran berikutnya.' };
  }

  throw new CombatError('Jenis lemparan tidak dikenal.');
}

/** Setelah menyerang dengan senjata ringan, tangan kiri boleh menusuk sekali tanpa memakai aksi bonus. */
function offerOffhand(state, slot) {
  const { turn } = state.room.combat;
  if (!turn.light) return;
  turn.light = false;
  turn.offhand = (state.chars[slot].skills || []).some((sk) => skillRule(sk).mastery === 'nick' && sk.uses !== 0);
}

function resolveDamage(state, slot, request, riderIds) {
  const { combat } = state.room;
  const { pending } = combat;
  const char = state.chars[slot];
  const foe = foeByKey(combat, pending.targetKey);

  const chosen = (request.riders || []).filter((r) => riderIds.includes(r.id)).slice(0, 3);
  const paid = chosen.filter((r) => {
    if (r.cost !== 'bonus') return true;
    if (!combat.turn.bonus) return false;
    combat.turn.bonus = false;
    return true;
  });
  const base = parseDice(request.notation);
  const extra = paid.flatMap((r) => parseDice(critDice(r.notation, pending.crit)).terms);
  const notation = formatDice([...base.terms, ...extra], base.mod);
  paid.forEach((r) => spendUse(state, slot, r.id));

  let roll = rollDice(notation, 'normal', state.die);
  if (passiveSkill(char, 'savage') && !isMagic(pending.skill)) {
    const second = rollDice(notation, 'normal', state.die);
    if (second.total > roll.total) roll = second;
  }

  const raw = Math.max(1, roll.total);
  const dmg = foe.shielded ? Math.max(1, Math.floor(raw / 2)) : raw;
  foe.hp = Math.max(0, foe.hp - dmg);
  syncMonsters(state);
  pushFx(state, foe.key, 'damage', dmg, pending.crit);
  sayRoll(state, slot, request, roll, `-${dmg} HP`, { damage: dmg });

  const { mastery } = skillRule(pending.skill);
  if (foe.hp > 0) {
    if (mastery === 'sap') combat.effects.sap[foe.key] = slot;
    if (mastery === 'vex') combat.effects.vex[slot] = foe.key;
    if (mastery === 'slow') combat.effects.slow[foe.key] = slot;
  }
  focusFoe(state, foe);

  const with_ = paid.length ? ` + ${paid.map((r) => r.name).join(' + ')}` : '';
  const shieldNote = foe.shielded ? ' Perisai Kabut menahan separuh serangan!' : '';
  say(state, `${char.name} mengenai ${foe.name} dengan ${pending.skill.name}${with_}: -${dmg} HP${pending.crit ? ' (KRITIS)' : ''}.${shieldNote}`, 'hit');
  if (foe.hp === 0) {
    delete combat.pos[foe.key];
    say(state, `${foe.name} tumbang!`, 'win');
    state.finalBlow = { slot, skill: pending.skill.name, foe: foe.name };
  }
  offerOffhand(state, slot);
  backToTurn(state);
  return { ...roll, outcome: `-${dmg} HP`, note: foe.hp === 0 ? `${foe.name} tumbang!` : `${foe.name} terluka!`, damage: dmg };
}

// ---------- Aksi bebas & bujukan yang dinilai GM ----------

export function beginFreeAction(state, slot) {
  const combat = requireTurn(state, slot);
  if (!combat.turn.action) throw new CombatError('Aksi giliran ini sudah terpakai.');
  combat.phase = 'gm';
}

/** Monster yang dituju ucapan pemain: disebut namanya, dipilih di layar, atau yang terdekat. */
export function talkTarget(combat, slot, text, targetKey) {
  const foes = hostileFoes(combat);
  const t = String(text || '').toLowerCase();
  return (
    foes.find((f) => t.includes(f.name.toLowerCase())) ||
    foes.find((f) => f.key === targetKey) ||
    [...foes].sort((a, b) => distance(combat.pos[slot], combat.pos[a.key]) - distance(combat.pos[slot], combat.pos[b.key]))[0] ||
    null
  );
}

const CALM_TEXT = {
  damai: (n) => `${n} menurunkan kewaspadaannya dan berhenti menyerang.`,
  kawan: (n) => `${n} kini menganggap kalian kawan!`,
  kabur: (n) => `${n} mundur dan menghilang dari medan tarung.`,
};

/** Monster berhenti bermusuhan: 'damai', 'kawan', atau 'kabur'. */
export function pacify(state, foeKey, attitude) {
  const { combat } = state.room;
  const foe = foeByKey(combat, foeKey);
  if (!foe || foe.hp <= 0 || foe.calm) return false;
  foe.calm = attitude;
  if (attitude === 'kabur') delete combat.pos[foe.key];
  syncMonsters(state);
  say(state, CALM_TEXT[attitude](foe.name), 'win');
  checkEnd(state);
  return true;
}

export function refusePersuasion(state, foeKey) {
  const foe = foeByKey(state.room.combat, foeKey);
  if (!foe) return;
  foe.refused = (foe.refused || 0) + 1;
  say(state, `${foe.name} belum terbujuk.`, 'miss');
}

/** Aksi bebas lain yang berhasil memberi keuntungan nyata, bukan sekadar narasi. */
export function rewardFreeAction(state, slot) {
  const { combat } = state.room;
  const foe = talkTarget(combat, slot, '', state.room.activeEncounter?.foeKey);
  const mate = otherSlot(slot);
  if (foe) combat.effects.sap[foe.key] = slot;
  if (!isDown(state.chars[mate])) combat.effects.help = [...new Set([...combat.effects.help, mate])];
  say(
    state,
    `Aksi ${state.chars[slot].name} berhasil!${foe ? ` Serangan ${foe.name} berikutnya Disadvantage.` : ''}${
      isDown(state.chars[mate]) ? '' : ` Serangan ${state.chars[mate].name} berikutnya Advantage.`
    }`,
    'info'
  );
}

/** Kembali ke giliran pemain. Aksi hanya terpakai bila ada dadu yang dilempar; sekadar bicara gratis. */
export function endFreeAction(state, { usedAction = false } = {}) {
  const { combat } = state.room;
  if (combat?.phase !== 'gm' || state.room.pendingRollRequest) return;
  if (usedAction && combat.turn) combat.turn.action = false;
  backToTurn(state);
}

export function newState(room, chars, die = randomDie, now = Date.now()) {
  return {
    room: structuredClone(room),
    chars: structuredClone(chars),
    messages: [],
    fx: [],
    now,
    die,
    ended: null,
    finalBlow: null,
  };
}

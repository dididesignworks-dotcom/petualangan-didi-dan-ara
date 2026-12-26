import { monsterProfile } from './bestiary.js';
import { randomDie, rollDice } from './dice.js';
import {
  canHide, cellFromPoint, cellName, coverBetween, distance, flood, hasSight, isThicket, moveOptions, nodeAt, pathTo, provokedBy, rangeCheck, teleportCells,
} from './grid.js';
import { formatDice, parseDice, signed, statMod } from './notation.js';
import { persuasionCheck } from './persuasion.js';
import { describeDice } from './rollRequest.js';
import { ALL_SLOTS } from './slots.js';
import { applyDamageType, checkBonus, CONDITIONS, hasTrait, skillById, STAT_NAME, WEAPON_TYPES } from './rules.js';
import {
  attackBonus,
  attackMod,
  attackSkills,
  bareDice,
  classifySkill,
  extractDice,
  hasCunningAction,
  hasExtraAttack,
  healNotation,
  isMagic,
  itemHeal,
  itemIsBonus,
  itemTempHp,
  passiveSkill,
  saveBonus,
  skillDc,
  skillRule,
  speedCells,
  spendSkill,
} from './skills.js';

/**
 * Mesin pertarungan turn-based di atas papan kotak, mengikuti SRD 5.2. Semua fungsi mengubah objek `state`:
 *   { room, chars: {K1, K2}, messages: [], fx: [], now, die }
 * lalu server menyimpan hasilnya dalam satu transaksi Firestore.
 *
 * Fase: initiative -> turn <-> roll -> ... -> victory | defeat | peace
 *       "gm"    = aksi bebas sedang dinarasikan GM
 *       "save"  = skill monster menunggu dadu bertahan pemain
 *       "react" = pemain ditanya apakah memakai reaksinya; giliran monster berhenti sejenak (combat.script)
 * Tiap giliran pemain punya 1 aksi, 1 aksi bonus, dan gerak sejauh kecepatannya; reaksi pulih di awal gilirannya.
 */

const DOWNED = 'Pingsan/Kelelahan';
const FIRST_AID_DC = 10;
const HIDE_DC = 15;

export class CombatError extends Error {
  constructor(message) {
    super(message);
    this.status = 409;
  }
}

/** Rekan satu tim (sampai 3 pemain). */
const allies = (state, slot) => ALL_SLOTS.filter((s) => s !== slot && state.chars[s]);
/**
 * Rekan yang dituju: targetKey bila itu rekan yang sah; selain itu rekan pertama yang cocok
 * (rekan pingsan bila downed = true, rekan siaga bila tidak).
 */
function pickMate(state, slot, targetKey = '', downed = false) {
  const list = allies(state, slot);
  if (list.includes(targetKey)) return targetKey;
  return list.find((s) => isDown(state.chars[s]) === downed) || list[0] || '';
}
const isDown = (char) => !char || Number(char.hp) <= 0;
const d20 = (mod) => (mod === 0 ? '1d20' : `1d20${signed(mod)}`);
const unique = (list) => [...new Set(list)];
const without = (list, item) => list.filter((x) => x !== item);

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
const consciousSlots = (state) => ALL_SLOTS.filter((s) => state.chars[s] && !isDown(state.chars[s]));
const hostileBeside = (combat, key) =>
  hostileFoes(combat).some((f) => combat.pos[f.key] && distance(combat.pos[key], combat.pos[f.key]) <= 1);
const nameOf = (state, key) => state.chars[key]?.name || foeByKey(state.room.combat, key)?.name || key;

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
  char.skills = spendSkill(char.skills, skillId, amount);
}

/** Dua sumber yang berlawanan saling menghapus, seperti aturan Advantage D&D. */
const rollMode = (adv, dis) => (adv && !dis ? 'adv' : dis && !adv ? 'dis' : 'normal');

/** Kritis menggandakan jumlah dadu, bukan bonus tetapnya. */
function critDice(notation, crit) {
  const parsed = parseDice(notation) || parseDice('1d4');
  return formatDice(parsed.terms.map((t) => ({ ...t, count: crit ? t.count * 2 : t.count })), parsed.mod);
}

/** D20 milik pemain: Halfling melempar ulang angka 1. */
function playerD20(state, slot, request) {
  const lucky = hasTrait(state.chars[slot], 'beruntung');
  const die = (sides) => {
    const first = state.die(sides);
    return lucky && sides === 20 && first === 1 ? state.die(sides) : first;
  };
  return rollDice(request.notation, request.mode, die);
}

/** Inspirasi dari Bard: +1d6 dipakai otomatis saat lemparan D20 gagal tipis. */
function bardicBoost(state, slot, roll, target) {
  const { effects } = state.room.combat;
  if (!effects.inspired.includes(slot) || roll.total >= target || roll.total + 6 < target) return roll;
  effects.inspired = without(effects.inspired, slot);
  const bonus = state.die(6);
  say(state, `Inspirasi menambah +${bonus} ke lemparan ${state.chars[slot].name}!`, 'info');
  return { ...roll, total: roll.total + bonus, mod: roll.mod + bonus };
}

// ---------- Kondisi ----------

export const conditionsOf = (combat, key) => combat?.conditions?.[key] || {};
const has = (combat, key, id) => Boolean(conditionsOf(combat, key)[id]);

function addCondition(state, key, id, by = '') {
  const { combat } = state.room;
  combat.conditions[key] = { ...conditionsOf(combat, key), [id]: { by } };
}

function dropCondition(combat, key, id) {
  const { [id]: _gone, ...rest } = conditionsOf(combat, key);
  if (Object.keys(rest).length > 0) combat.conditions[key] = rest;
  else delete combat.conditions[key];
}

const TIMED = ['terjerat', 'takut', 'buta', 'keracunan'];

/** Kondisi dari skill berakhir di akhir giliran korbannya. */
function endTurnFor(combat, key) {
  TIMED.forEach((id) => has(combat, key, id) && dropCondition(combat, key, id));
}

/** Bangkit dari tiarap memakai setengah kecepatan. Mengembalikan sisa jatah gerak. */
function standUp(state, key, speed) {
  const { combat } = state.room;
  if (!has(combat, key, 'tiarap') || speed <= 0) return speed;
  dropCondition(combat, key, 'tiarap');
  say(state, `${nameOf(state, key)} bangkit berdiri (setengah jatah gerak).`, 'move');
  return speed - Math.floor(speed / 2);
}

const isHidden = (combat, key) => has(combat, key, 'tersembunyi');

/** Advantage & Disadvantage sebuah serangan, dengan alasannya supaya pemain belajar aturannya. */
function attackEdges(state, from, to, { melee = false, long = false, magic = false } = {}) {
  const { combat } = state.room;
  const { effects } = combat;
  const dist = distance(combat.pos[from], combat.pos[to]);
  const adv = [];
  const dis = [];
  if (isHidden(combat, from)) adv.push('kamu tersembunyi');
  if (has(combat, to, 'buta')) adv.push('target buta');
  if (has(combat, to, 'terjerat')) adv.push('target terjerat');
  if (has(combat, to, 'tiarap')) (dist <= 1 ? adv : dis).push('target tiarap');
  if (effects.vex[from] === to || effects.guide[to]) adv.push('target terkecoh');
  if (effects.help.includes(from)) adv.push('dibantu rekan');
  if (magic && effects.innate.includes(from)) adv.push('sihir bawaan');
  if (has(combat, from, 'tiarap')) dis.push('tiarap');
  if (has(combat, from, 'terjerat')) dis.push('terjerat');
  if (has(combat, from, 'buta')) dis.push('buta');
  if (has(combat, from, 'takut')) dis.push('takut');
  if (has(combat, from, 'keracunan')) dis.push('keracunan');
  if (effects.sap[from]) dis.push('goyah');
  if (effects.dodge.includes(to)) dis.push('target bertahan');
  if (isHidden(combat, to)) dis.push('target tersembunyi');
  else if (dist > 1 && isThicket(combat.locationId, combat.pos[to])) dis.push('target tertutup semak');
  if (long) dis.push('jarak jauh');
  if (!melee) {
    const pressed = state.chars[from]
      ? hostileBeside(combat, from)
      : consciousSlots(state).some((s) => distance(combat.pos[from], combat.pos[s]) <= 1);
    if (pressed) dis.push('musuh menempel');
  }
  return { mode: rollMode(adv.length > 0, dis.length > 0), adv, dis };
}

/** Efek sekali pakai yang habis begitu serangan dilempar. */
function spendEdges(combat, from, to) {
  const { effects } = combat;
  effects.help = without(effects.help, from);
  delete effects.sap[from];
  delete effects.guide[to];
  if (effects.vex[from] === to) delete effects.vex[from];
  dropCondition(combat, from, 'tersembunyi');
}

// ---------- HP pemain ----------

function markDowned(state) {
  if (state.room.combat) state.room.combat.downed = ALL_SLOTS.filter((s) => state.chars[s] && isDown(state.chars[s]));
}

const freshDeath = () => ({ ok: 0, fail: 0, stable: false, out: false });

function healChar(state, slot, amount) {
  const char = state.chars[slot];
  const before = Number(char.hp) || 0;
  char.hp = Math.min(Number(char.hpMax) || before, before + Math.max(0, amount));
  if (before <= 0 && char.hp > 0) {
    char.status = 'Siaga';
    if (state.room.combat?.death) state.room.combat.death[slot] = freshDeath();
  }
  markDowned(state);
  const gained = char.hp - before;
  pushFx(state, slot, 'heal', gained);
  return gained;
}

/** HP sementara tidak menumpuk: yang lebih besar yang dipakai. */
function giveTempHp(state, slot, amount) {
  const char = state.chars[slot];
  char.tempHp = Math.max(Number(char.tempHp) || 0, amount);
}

const playerDefense = (state, slot) => ({
  resist: [...(state.chars[slot].resist || []), ...(state.room.combat.effects.rage.includes(slot) ? WEAPON_TYPES : [])],
});

function failDeath(state, slot, count) {
  const { combat } = state.room;
  const death = combat.death[slot];
  death.stable = false;
  death.fail = Math.min(3, death.fail + count);
  if (death.fail >= 3 && !death.out) {
    death.out = true;
    say(state, `${state.chars[slot].name} tumbang dan tidak bisa bangun sampai pertarungan ini selesai.`, 'down');
  }
}

/** Mengembalikan damage yang benar-benar diterima setelah ketahanan dan HP sementara. */
function hurtChar(state, slot, amount, type, crit = false) {
  const { combat } = state.room;
  const char = state.chars[slot];
  const { amount: dmg, note } = applyDamageType(amount, type, playerDefense(state, slot));
  if (isDown(char)) {
    failDeath(state, slot, crit ? 2 : 1);
    return { dmg, note };
  }
  const buffer = Math.min(Number(char.tempHp) || 0, dmg);
  if (buffer > 0) char.tempHp -= buffer;
  const left = dmg - buffer;
  const overflow = left - char.hp;
  char.hp = Math.max(0, char.hp - left);
  pushFx(state, slot, 'damage', dmg, crit);

  const stubborn = passiveSkill(char, 'relentless');
  if (char.hp === 0 && stubborn?.uses > 0 && overflow < char.hpMax) {
    char.hp = 1;
    spendUse(state, slot, stubborn.id);
    say(state, `${char.name} menolak tumbang dan bertahan dengan 1 HP! (${stubborn.name})`, 'heal');
  }
  markDowned(state);
  if (char.hp > 0) return { dmg, note };

  char.status = DOWNED;
  combat.death[slot] = freshDeath();
  combat.conditions[slot] = { tiarap: { by: '' } };
  for (const effect of ['dodge', 'rage', 'innate', 'help']) combat.effects[effect] = without(combat.effects[effect], slot);
  delete combat.effects.ready[slot];
  delete combat.effects.ward[slot];
  say(state, `${char.name} pingsan! Pulihkan HP-nya, atau stabilkan sebelum tiga dadu penyelamatnya gagal.`, 'down');
  if (overflow >= char.hpMax) failDeath(state, slot, 3);
  return { dmg, note };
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
  const players = ALL_SLOTS.filter((s) => state.chars[s]);
  players.forEach((slot) => {
    const c = cells.find(free) || start;
    pos[slot] = { x: c.x, y: c.y };
  });
  for (const foe of foes) {
    const lair = foe.lair ? cellFromPoint(room.partyLocationId, foe.lair) : null;
    const open = cells.filter((c) => free(c) && players.every((s) => distance(c, pos[s]) >= 2));
    const ideal = open.filter((c) => c.cost >= 4 && c.cost <= 7 && hasSight(room.partyLocationId, start, c));
    const pool = ideal.length > 0 ? ideal : open.length > 0 ? open.slice(-12) : cells.filter(free);
    const pick = lair
      ? pool.reduce((a, b) => (distance(b, lair) < distance(a, lair) ? b : a), pool[0])
      : pool[state.die(pool.length) - 1];
    pos[foe.key] = pick ? { x: pick.x, y: pick.y } : { ...start };
  }
  return pos;
}

/**
 * foes: [{ monster, count }]. `surprised`: pihak yang tidak siap ('players' | 'foes'), inisiatifnya Disadvantage.
 */
export function startCombat(state, foes, { shieldedIds = [], surprised = null } = {}) {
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
        stats: profile.stats,
        resist: profile.resist,
        vulnerable: profile.vulnerable,
        immune: profile.immune,
        skills: profile.skills.map(({ desc: _desc, ...sk }) => sk),
        initMod: profile.initMod,
        flees: profile.flees,
        shielded: shieldedIds.includes(monster.id),
        reaction: true,
        calm: null,
        cooldowns: {},
        lair: monster.spot || null,
      });
    }
  }
  if (list.length === 0) return false;

  const players = ALL_SLOTS.filter((s) => state.chars[s]);
  const playerMode = surprised === 'players' ? 'dis' : 'normal';
  const initiativeRequests = {};
  const order = players.map((slot) => {
    const char = state.chars[slot];
    const mod = statMod(char.stats?.dex);
    if (isDown(char)) {
      return { key: slot, kind: 'player', name: char.name, mod, init: rollDice(d20(mod), playerMode, state.die).total };
    }
    initiativeRequests[slot] = {
      id: `init-${state.now}-${slot}`,
      kind: 'initiative',
      player: slot,
      check: 'Inisiatif (Lincah)',
      notation: d20(mod),
      dc: null,
      mode: playerMode,
      purpose: surprised === 'players' ? 'menentukan urutan giliran (kalian disergap)' : 'menentukan urutan giliran',
      action: '',
      riders: [],
      prompt: 'Lempar D20 untuk menentukan urutan giliran bertarung.',
    };
    return { key: slot, kind: 'player', name: char.name, mod, init: null };
  });
  // Monster sejenis memakai satu lemparan inisiatif bersama
  const groupInit = {};
  for (const foe of list) {
    groupInit[foe.monsterId] ??= rollDice(d20(foe.initMod), surprised === 'foes' ? 'dis' : 'normal', state.die).total;
    order.push({ key: foe.key, kind: 'foe', name: foe.name, mod: foe.initMod, init: groupInit[foe.monsterId] });
  }

  const pos = placeEveryone(state, list);
  state.room.combat = {
    id: `combat-${state.now}`,
    rules: 3,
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
    conditions: {},
    reactions: Object.fromEntries(players.map((s) => [s, true])),
    death: Object.fromEntries(players.map((s) => [s, freshDeath()])),
    effects: {
      dodge: [], help: [], assist: [], rage: [], innate: [], inspired: [],
      vex: {}, sap: {}, slow: {}, guide: {}, ready: {}, mark: {}, ward: {},
    },
    turn: null,
    pending: null,
    pendingSave: null,
    script: null,
    react: null,
  };
  state.room.pendingRollRequest = null;
  syncMonsters(state);
  focusFoe(state, state.room.combat.foes[0]);
  const ambush = surprised === 'players' ? ' Kalian disergap!' : surprised === 'foes' ? ' Musuh tidak siap!' : '';
  say(state, `Pertarungan dimulai!${ambush} Lawan: ${list.map((f) => f.name).join(', ')}. Lempar inisiatif!`, 'start');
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
  if (state.ended) return true;
  if (hostileFoes(combat).length === 0) {
    // Musuh terakhir ditumbangkan = menang, walau ada monster lain yang sudah berdamai
    const talked = combat.foes.some((f) => f.calm && f.calm !== 'lumpuh');
    finish(state, !state.finalBlow && talked ? 'peace' : 'victory');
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
  const leaving = combat.order[combat.turnIndex]?.key;
  if (leaving) endTurnFor(combat, leaving);
  combat.pending = null;
  combat.turn = null;
  combat.script = null;
  combat.react = null;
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
      if (foe.hp > 0 && !foe.calm) {
        if (foeTurn(state, foe) === 'wait') return;
        endTurnFor(combat, foe.key);
      }
      continue;
    }
    if (startPlayerTurn(state, entry.key)) return;
  }
}

/** Mengembalikan false bila gilirannya terlewat. */
function startPlayerTurn(state, slot) {
  const { room } = state;
  const { combat } = room;
  const { effects } = combat;
  const char = state.chars[slot];
  // Efek "sampai awal giliranmu berikutnya" berakhir di sini
  effects.dodge = without(effects.dodge, slot);
  delete effects.ready[slot];
  combat.reactions[slot] = true;
  for (const effect of ['sap', 'slow']) {
    for (const [key, by] of Object.entries(effects[effect])) if (by === slot) delete effects[effect][key];
  }

  if (isDown(char)) {
    const death = combat.death[slot];
    if (death.out || death.stable) {
      say(state, `${char.name} ${death.out ? 'masih tumbang' : 'stabil tapi masih pingsan'}, gilirannya terlewat.`, 'down');
      return false;
    }
    room.activeTurn = slot;
    combat.pending = { kind: 'death' };
    setRequest(state, slot, {
      kind: 'death',
      check: 'Dadu Penyelamat',
      notation: '1d20',
      dc: 10,
      purpose: `bertahan hidup (${death.ok} berhasil, ${death.fail} gagal)`,
    });
    return true;
  }

  const rooted = has(combat, slot, 'terjerat');
  const speed = rooted ? 0 : speedCells(char);
  combat.phase = 'turn';
  combat.turn = {
    slot, action: true, bonus: true, move: standUp(state, slot, speed), speed, rooted,
    disengaged: false, offhand: false, light: false, sneak: false, savage: false, cleave: false, extra: 0,
  };
  room.activeTurn = slot;
  if (rooted) say(state, `${char.name} terjerat dan tidak bisa bergerak di giliran ini.`, 'hurt');
  return true;
}

function finish(state, result) {
  const { combat } = state.room;
  Object.assign(combat, { phase: result, pending: null, pendingSave: null, saveRequests: {}, turn: null, script: null, react: null });
  state.room.pendingRollRequest = null;
  syncMonsters(state);
  for (const slot of ALL_SLOTS) {
    const char = state.chars[slot];
    if (char && isDown(char)) {
      char.hp = 1;
      char.status = 'Siaga';
    }
  }
  if (result === 'victory') say(state, 'Semua musuh tumbang. Pertarungan selesai!', 'win');
  else if (result === 'peace') {
    const fled = combat.foes.every((f) => f.hp <= 0 || f.calm === 'kabur');
    say(state, fled ? 'Musuh melarikan diri. Pertarungan selesai!' : 'Senjata diturunkan. Pertarungan berakhir damai!', 'win');
  }
  else say(state, 'Kalian berdua tumbang…', 'down');
  state.ended = result;
}

// ---------- HP musuh ----------

/** Terapkan damage ke musuh. parts: [{ amount, type }]. `spare`: pukulan terakhir hanya melumpuhkan. */
function hurtFoe(state, slot, foe, parts, { crit = false, spare = false, by = '' } = {}) {
  const { combat } = state.room;
  const notes = new Set();
  let dmg = 0;
  for (const part of parts) {
    const { amount, note } = applyDamageType(part.amount, part.type, foe);
    dmg += amount;
    if (note) notes.add(`${note} ${part.type}`);
  }
  if (foe.shielded) {
    dmg = Math.floor(dmg / 2);
    notes.add('Perisai Kabut menahan separuhnya');
  }
  foe.hp = Math.max(0, foe.hp - dmg);
  pushFx(state, foe.key, 'damage', dmg, crit);
  const down = foe.hp === 0;
  if (down) {
    if (spare) {
      foe.hp = 1;
      foe.calm = 'lumpuh';
    }
    delete combat.pos[foe.key];
    delete combat.conditions[foe.key];
    state.finalBlow = { slot, skill: by, foe: foe.name, monsterId: foe.monsterId, hpMax: foe.hpMax, spared: spare };
  }
  syncMonsters(state);
  return { dmg, down, note: notes.size > 0 ? ` (${[...notes].join(', ')})` : '' };
}

const fallText = (foe) => (foe.calm === 'lumpuh' ? `${foe.name} pingsan, tapi masih hidup.` : `${foe.name} tumbang!`);

// ---------- Giliran monster ----------

/** Rencanakan giliran monster, lalu jalankan. 'wait' = menunggu pemain (reaksi atau dadu bertahan). */
function foeTurn(state, foe) {
  const { combat } = state.room;
  foe.reaction = true;
  for (const id of Object.keys(foe.cooldowns)) {
    foe.cooldowns[id] -= 1;
    if (foe.cooldowns[id] <= 0) delete foe.cooldowns[id];
  }
  focusFoe(state, foe);
  const base = has(combat, foe.key, 'terjerat') ? 0 : Math.max(0, foe.speed - (combat.effects.slow[foe.key] ? 2 : 0));
  const speed = standUp(state, foe.key, base);

  if (speed > 0 && foe.flees && foe.hp <= foe.hpMax / 3 && (foe.fleeing || state.die(100) <= 50)) {
    const away = fleeCell(state, foe, speed * 2);
    if (away) {
      foe.fleeing = true;
      say(state, `${foe.name} ketakutan dan mencoba kabur!`, 'move');
      return startScript(state, foe, { to: away, flee: true });
    }
  }

  spotHidden(state, foe);
  const targets = consciousSlots(state).filter((s) => !isHidden(combat, s));
  if (targets.length === 0) return searchHidden(state, foe);

  const here = combat.pos[foe.key];
  const engaged = targets.filter((s) => distance(here, combat.pos[s]) <= 1);
  // Monster tidak meninggalkan pemain di sebelahnya, jadi tidak memancing serangan kesempatan
  const { cells } = moveOptions(combat, foe.key, speed);
  const stands = [{ ...here, cost: 0 }, ...cells]
    .filter((c) => engaged.every((s) => distance(c, combat.pos[s]) <= 1))
    .sort((a, b) => a.cost - b.cost);
  const canHit = (cell, slot, skill) => {
    const limit = skill.radius || skill.range?.[1] || skill.range || skill.reach || 1;
    return distance(cell, combat.pos[slot]) <= limit && hasSight(combat.locationId, cell, combat.pos[slot]);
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
    const slots = skill.radius ? best.hits : [best.hits[state.die(best.hits.length) - 1]];
    return startScript(state, foe, { to: best.cell.cost > 0 ? best.cell : null, act: { skillId: skill.id, slots } });
  }

  // Belum terjangkau: berlari mendekat (gerak dua kali lipat, aksinya habis)
  const goal = new Map();
  for (const s of targets) {
    for (const n of flood(combat.locationId, combat.pos[s]).values()) {
      const id = `${n.x},${n.y}`;
      goal.set(id, Math.min(goal.get(id) ?? 99, n.cost));
    }
  }
  const toGoal = (c) => goal.get(`${c.x},${c.y}`) ?? 99;
  const closest = moveOptions(combat, foe.key, speed * 2).cells.reduce(
    (a, b) => (toGoal(b) < toGoal(a) || (toGoal(b) === toGoal(a) && b.cost < a.cost) ? b : a),
    { ...here, cost: 0 }
  );
  if (closest.cost > 0) return startScript(state, foe, { to: closest, dash: true });
  say(state, `${foe.name} mengintai dari ${cellName(here)}.`, 'move');
  return undefined;
}

/** Kotak terjauh dari semua pemain yang masih bisa dicapai. */
function fleeCell(state, foe, reach) {
  const { combat } = state.room;
  const threat = (c) => Math.min(...consciousSlots(state).map((s) => distance(c, combat.pos[s])));
  const here = combat.pos[foe.key];
  const best = moveOptions(combat, foe.key, reach).cells.reduce((a, b) => (threat(b) > threat(a) ? b : a), { ...here, cost: 0 });
  return best.cost > 0 ? best : null;
}

/** Yang bersembunyi ketahuan bila monster punya pandangan bebas ke arahnya. */
function spotHidden(state, foe) {
  const { combat } = state.room;
  for (const slot of consciousSlots(state).filter((s) => isHidden(combat, s))) {
    if (isThicket(combat.locationId, combat.pos[slot]) || coverBetween(combat, foe.key, slot) >= 5) continue;
    dropCondition(combat, slot, 'tersembunyi');
    say(state, `${foe.name} melihat ${state.chars[slot].name} di tempat terbuka!`, 'hurt');
  }
}

function searchHidden(state, foe) {
  const { combat } = state.room;
  const total = rollDice(d20(statMod(foe.stats?.wis)), 'normal', state.die).total;
  const found = consciousSlots(state).filter((s) => total >= (conditionsOf(combat, s).tersembunyi?.total ?? 0));
  found.forEach((s) => dropCondition(combat, s, 'tersembunyi'));
  say(
    state,
    found.length > 0
      ? `${foe.name} mencari-cari dan menemukan ${found.map((s) => state.chars[s].name).join(' & ')}!`
      : `${foe.name} mencari-cari, tapi tidak menemukan siapa pun.`,
    found.length > 0 ? 'hurt' : 'info'
  );
  return undefined;
}

/** Skill jarak dekat terbaik untuk memukul musuh yang pergi. */
function strikeSkill(char) {
  const dice = (sk) => (parseDice(extractDice(sk.damage))?.terms || []).reduce((sum, t) => sum + t.count * (t.sides + 1), 0);
  return attackSkills(char)
    .filter((sk) => sk.uses !== 0 && skillRule(sk).reach > 0)
    .sort((a, b) => dice(b) - dice(a))[0];
}

function startScript(state, foe, { to = null, act = null, flee = false, dash = false }) {
  const { combat } = state.room;
  const here = combat.pos[foe.key];
  const watch = to
    ? consciousSlots(state).filter(
        (s) => combat.reactions[s] && distance(here, combat.pos[s]) <= 1 && distance(to, combat.pos[s]) > 1 && strikeSkill(state.chars[s])
      )
    : [];
  combat.script = { foeKey: foe.key, to: to && { x: to.x, y: to.y }, act, flee, dash, watch, ready: [] };
  return runScript(state);
}

/** Jalankan sisa giliran monster: serangan kesempatan pemain -> gerak -> serangan Siaga -> aksi monster. */
function runScript(state) {
  const { combat } = state.room;
  const { script } = combat;
  const foe = foeByKey(combat, script.foeKey);
  const gone = () => !foe || foe.hp <= 0 || foe.calm;
  const stop = () => {
    combat.script = null;
    return undefined;
  };
  if (gone()) return stop();

  if (script.to) {
    while (script.watch.length > 0) {
      const slot = script.watch.shift();
      if (isDown(state.chars[slot]) || !combat.reactions[slot]) continue;
      combat.phase = 'react';
      combat.react = { slot, foeKey: foe.key, skillId: strikeSkill(state.chars[slot]).id };
      return 'wait';
    }
    combat.pos[foe.key] = script.to;
    script.to = null;
    const where = cellName(combat.pos[foe.key]);
    say(state, script.flee ? `${foe.name} lari ke ${where}.` : script.dash ? `${foe.name} berlari mendekat ke ${where}.` : `${foe.name} bergerak ke ${where}.`, 'move');
    if (script.flee) {
      const safe = consciousSlots(state).every(
        (s) => distance(combat.pos[foe.key], combat.pos[s]) >= 6 || !hasSight(combat.locationId, combat.pos[s], combat.pos[foe.key])
      );
      if (safe) pacify(state, foe.key, 'kabur');
      return stop();
    }
    script.ready = consciousSlots(state).filter((s) => combat.effects.ready[s] && combat.reactions[s]);
  }

  while (script.ready.length > 0) {
    const slot = script.ready.shift();
    const skill = attackSkills(state.chars[slot]).find((sk) => sk.id === combat.effects.ready[slot]);
    if (isDown(state.chars[slot]) || !skill) continue;
    const range = rangeCheck(combat, slot, foe.key, skillRule(skill));
    if (!range.ok) continue;
    delete combat.effects.ready[slot];
    say(state, `${state.chars[slot].name} sudah siaga dan langsung menyerang!`, 'info');
    reactionAttack(state, slot, foe, skill, range);
    return 'wait';
  }

  const { act } = script;
  script.act = null;
  if (act) {
    const skill = foe.skills.find((sk) => sk.id === act.skillId);
    const slots = act.slots.filter((s) => !isDown(state.chars[s]));
    if (skill.cooldown) foe.cooldowns[skill.id] = skill.cooldown;
    if (slots.length > 0 && skill.type === 'save') {
      combat.script = null;
      return foeSaveSkill(state, foe, skill, slots);
    }
    if (slots.length > 0) foeAttack(state, foe, slots[0], skill);
  }
  return stop();
}

function resumeScript(state) {
  if (state.ended || runScript(state) === 'wait') return;
  if (!checkEnd(state)) nextTurn(state);
}

function foeAttack(state, foe, slot, skill, label = 'memakai') {
  const { combat } = state.room;
  const char = state.chars[slot];
  const melee = Boolean(skill.reach);
  const { mode } = attackEdges(state, foe.key, slot, { melee });
  const cover = coverBetween(combat, foe.key, slot);
  spendEdges(combat, foe.key, slot);

  const roll = rollDice(d20(skill.hit), mode, state.die);
  const ac = (Number(char.ac) || 10) + (cover === Infinity ? 0 : cover);
  const hit = roll.isCrit || (!roll.isFumble && roll.total >= ac);
  const tally = `${roll.total} vs AC ${ac}${cover ? ', terlindung' : ''}${mode === 'dis' ? ', Disadvantage' : mode === 'adv' ? ', Advantage' : ''}`;
  if (!hit) {
    pushFx(state, slot, 'miss', 0);
    say(state, `${foe.name} ${label} ${skill.name} ke ${char.name} (${tally}): meleset!`, 'miss');
    return;
  }
  let rolled = Math.max(0, rollDice(critDice(skill.damage, roll.isCrit), 'normal', state.die).total);
  const dodge = passiveSkill(char, 'uncanny');
  if (dodge && rolled > 1 && combat.reactions[slot] && !isDown(char)) {
    // Refleks Kilat memakai reaksi: damage serangan ini jadi setengah
    combat.reactions[slot] = false;
    rolled = Math.floor(rolled / 2);
    say(state, `${char.name} berkelit dengan ${dodge.name}: damage jadi setengah.`, 'info');
  }
  const warded = melee && combat.effects.ward[slot] && Number(char.tempHp) > 0;
  const { dmg, note } = hurtChar(state, slot, rolled, skill.dtype, roll.isCrit);
  say(state, `${foe.name} ${label} ${skill.name} ke ${char.name} (${tally}): kena! -${dmg} HP${note ? ` (${note} ${skill.dtype})` : ''}${roll.isCrit ? ' (KRITIS)' : ''}`, 'hurt');
  if (warded) {
    const wardType = combat.effects.wardType?.[slot] || 'dingin';
    const back = hurtFoe(state, slot, foe, [{ amount: combat.effects.ward[slot], type: wardType }], { by: combat.effects.wardName?.[slot] || 'Zirah Agathys' });
    say(state, `${wardType === 'dingin' ? 'Zirah dingin' : 'Pelindungmu'} membalas: ${foe.name} -${back.dmg} HP${back.note}.${back.down ? ` ${fallText(foe)}` : ''}`, 'hit');
  }
}

/** Skill yang harus ditahan: pemain sendiri yang melempar dadu bertahannya. */
function foeSaveSkill(state, foe, skill, slots) {
  const { combat } = state.room;
  const dmg = skill.damage ? Math.max(1, rollDice(skill.damage, 'normal', state.die).total) : 0;
  combat.phase = 'save';
  combat.pendingSave = { foeKey: foe.key, skill, damage: dmg };
  combat.saveRequests = {};
  for (const slot of slots) {
    const char = state.chars[slot];
    const dodging = skill.stat === 'dex' && combat.effects.dodge.includes(slot) && !has(combat, slot, 'terjerat');
    const adv = dodging || (hasTrait(char, 'kecerdikan-gnome') && ['int', 'wis', 'cha'].includes(skill.stat)) || (hasTrait(char, 'pemberani') && skill.effect === 'takut');
    const dis = skill.stat === 'dex' && has(combat, slot, 'terjerat');
    const cover = skill.stat === 'dex' ? coverBetween(combat, foe.key, slot) : 0;
    const shelter = cover === Infinity ? 0 : cover;
    combat.saveRequests[slot] = makeRequest(state, slot, {
      kind: 'save',
      check: `Bertahan (${STAT_NAME[skill.stat]})`,
      notation: d20(saveBonus(char, skill.stat) + shelter),
      dc: skill.dc,
      mode: rollMode(adv, dis),
      purpose: `menahan ${skill.name} dari ${foe.name}${shelter ? ` (terlindung +${shelter})` : ''}`,
    });
  }
  say(state, `${foe.name} memakai ${skill.name}! ${slots.map((s) => state.chars[s].name).join(' & ')} harus bertahan.`, 'hurt');
  return 'wait';
}

function resolveSave(state, slot, request) {
  const { combat } = state.room;
  const { skill, damage, foeKey } = combat.pendingSave;
  const rolled = playerD20(state, slot, request);
  // Angka 20 dan 1 hanya otomatis untuk serangan, tidak untuk dadu bertahan
  const roll = { ...bardicBoost(state, slot, rolled, request.dc), isCrit: false, isFumble: false };
  const success = roll.total >= request.dc;
  const raw = success ? (skill.half ? Math.floor(damage / 2) : 0) : damage;
  const char = state.chars[slot];
  const { dmg: taken, note } = raw > 0 ? hurtChar(state, slot, raw, skill.dtype) : { dmg: 0, note: '' };
  sayRoll(state, slot, request, roll, success ? 'Bertahan!' : 'Gagal', taken > 0 ? { damage: taken } : {});

  const notes = [];
  if (raw > 0) notes.push(`-${taken} HP${note ? ` (${note} ${skill.dtype})` : ''}`);
  if (!success && CONDITIONS[skill.effect] && !isDown(char)) {
    addCondition(state, slot, skill.effect, foeKey);
    dropCondition(combat, slot, 'tersembunyi');
    notes.push(CONDITIONS[skill.effect].name.toLowerCase());
  }
  say(state, `${char.name} ${success ? 'berhasil menahan' : 'gagal menahan'} ${skill.name}${notes.length ? `: ${notes.join(', ')}` : ''}.`, success ? 'info' : 'hurt');
  if (taken === 0) pushFx(state, slot, success ? 'block' : 'hex', 0);

  const { [slot]: _done, ...rest } = combat.saveRequests;
  combat.saveRequests = rest;
  if (Object.keys(rest).length === 0) {
    combat.pendingSave = null;
    nextTurn(state);
  }
  return {
    ...roll,
    failed: !success,
    outcome: success ? 'Bertahan!' : 'Gagal',
    note: success ? (taken > 0 ? 'Damage hanya setengah.' : 'Kamu lolos tanpa efek.') : CONDITIONS[skill.effect]?.desc || 'Efeknya mengenaimu.',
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

/** Setelah satu langkah selesai: kembali ke giliran pemain, atau lanjutkan giliran monster yang tertunda. */
function proceed(state) {
  if (checkEnd(state)) return;
  const { combat } = state.room;
  combat.pending = null;
  state.room.pendingRollRequest = null;
  if (combat.turn?.reaction) {
    combat.turn = null;
    resumeScript(state);
    return;
  }
  combat.phase = 'turn';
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

function requireSkill(char, id, roles, message) {
  const skill = (char.skills || []).find((sk) => sk.id === id && roles.includes(classifySkill(sk)));
  if (!skill) throw new CombatError(message);
  if (skill.uses === 0) throw new CombatError(`${skill.name} sudah habis dipakai.`);
  return skill;
}

export function takeAction(state, slot, action = {}) {
  if (action.type === 'react') return respondReaction(state, slot, Boolean(action.accept));
  const combat = requireTurn(state, slot);
  const { effects, turn } = combat;
  const char = state.chars[slot];
  const mate = pickMate(state, slot, action.targetKey, action.type === 'stabilize');
  const cunning = action.bonus && hasCunningAction(char) ? 'bonus' : 'action';

  switch (action.type) {
    case 'move':
      return moveTo(state, slot, { x: Number(action.x), y: Number(action.y) });

    case 'attack': {
      const skill =
        attackSkills(char).find((sk) => sk.id === action.skillId) ||
        (char.skills || []).find((sk) => sk.id === action.skillId && classifySkill(sk) === 'attack');
      if (!skill) throw new CombatError('Skill serangan tidak ditemukan.');
      if (skill.uses === 0) throw new CombatError(`${skill.name} sudah habis dipakai.`);
      const rule = skillRule(skill);
      const foe = pickFoe(combat, action.targetKey);
      const range = requireRange(combat, slot, foe.key, rule, foe.name);
      if (rule.cost !== 'bonus' && !turn.action && turn.extra > 0) {
        // Serangan kedua dari Serangan Ekstra tidak memakai aksi lagi
        turn.extra -= 1;
      } else {
        spend(state, rule.cost);
        if (rule.cost !== 'bonus' && hasExtraAttack(char)) turn.extra = 1;
      }
      if (skill.uses > 0) spendUse(state, slot, skill.id);
      turn.light = Boolean(rule.light);
      return beginAttack(state, slot, foe, skill, range, skill.damage);
    }

    case 'offhand': {
      const skill = (char.skills || []).find((sk) => skillRule(sk).mastery === 'nick');
      if (!skill || !turn.offhand) throw new CombatError('Tusukan tangan kiri belum tersedia.');
      const foe = pickFoe(combat, action.targetKey);
      const range = requireRange(combat, slot, foe.key, skillRule(skill), foe.name);
      turn.offhand = false;
      // Serangan tangan kiri tidak menambahkan bonus stat ke damage
      return beginAttack(state, slot, foe, { ...skill, name: `${skill.name} (tangan kiri)` }, range, bareDice(skill.damage));
    }

    case 'cast':
      return castAtFoes(state, slot, requireSkill(char, action.skillId, ['save'], 'Skill itu tidak ditemukan.'), pickFoe(combat, action.targetKey));

    case 'buff':
      return useBuff(state, slot, requireSkill(char, action.skillId, ['rage', 'mark', 'inspire', 'innate', 'ward', 'adrenaline', 'surge'], 'Skill itu tidak ditemukan.'), action.targetKey);

    case 'heal': {
      const skill = requireSkill(char, action.skillId, ['heal'], 'Skill pemulihan tidak ditemukan.');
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
      const temp = itemTempHp(item);
      if (!item || (!heal && !temp) || Number(item.qty) <= 0) throw new CombatError('Item itu tidak bisa dipakai sekarang.');
      const target = action.targetKey === mate ? mate : slot;
      const cost = itemIsBonus(item, char) ? 'bonus' : 'action';
      if (!heal) {
        if (target !== slot) requireRange(combat, slot, target, { reach: 1 }, state.chars[target].name);
        spend(state, cost);
        useItem(state, item.id);
        giveTempHp(state, target, temp);
        say(state, `${char.name} memakai ${item.name}: ${state.chars[target].name} mendapat ${temp} HP sementara.`, 'heal');
        return proceed(state);
      }
      return startHeal(state, slot, target, {
        label: item.name,
        notation: heal === 'full' ? null : heal,
        full: heal === 'full',
        itemId: item.id,
        cost,
        rule: { reach: 1 },
      });
    }

    case 'teleport': {
      const skill = requireSkill(char, action.skillId, ['teleport'], 'Skill perpindahan tidak ditemukan.');
      const cell = { x: Number(action.x), y: Number(action.y) };
      if (!teleportCells(combat, slot, skillRule(skill).range?.[0]).some((c) => c.x === cell.x && c.y === cell.y)) {
        throw new CombatError('Kotak itu tidak bisa dituju.');
      }
      spend(state, skillRule(skill).cost);
      if (skill.uses > 0) spendUse(state, slot, skill.id);
      combat.pos[slot] = cell;
      say(state, `${char.name} memakai ${skill.name} dan muncul di ${cellName(cell)}!`, 'move');
      return proceed(state);
    }

    case 'dash':
      if (turn.rooted) throw new CombatError('Kamu terjerat dan tidak bisa bergerak di giliran ini.');
      spend(state, cunning);
      turn.move += turn.speed;
      say(state, `${char.name} berlari: jatah gerak bertambah ${turn.speed} kotak.`, 'move');
      return proceed(state);

    case 'disengage':
      spend(state, cunning);
      turn.disengaged = true;
      say(state, `${char.name} mundur dengan aman: geraknya tidak memancing serangan kesempatan.`, 'move');
      return proceed(state);

    case 'dodge':
      if (turn.rooted) throw new CombatError('Kamu terjerat, jadi tidak bisa bertahan dengan menghindar.');
      spend(state, 'action');
      effects.dodge = unique([...effects.dodge, slot]);
      say(state, `${char.name} bertahan: diserang dengan Disadvantage dan bertahan Lincah dengan Advantage sampai giliran berikutnya.`, 'info');
      return proceed(state);

    case 'help': {
      if (isDown(state.chars[mate])) throw new CombatError('Rekanmu sedang pingsan. Stabilkan atau pulihkan dulu.');
      spend(state, 'action');
      effects.assist = unique([...effects.assist, mate]);
      const beside = hostileBeside(combat, slot);
      if (beside) effects.help = unique([...effects.help, mate]);
      say(state, `${char.name} membantu: ${beside ? 'serangan atau bujukan' : 'bujukan'} ${state.chars[mate].name} berikutnya Advantage!`, 'info');
      return proceed(state);
    }

    case 'hide': {
      if (isHidden(combat, slot)) throw new CombatError('Kamu sudah tersembunyi.');
      if (!canHide(combat, slot)) throw new CombatError('Musuh masih melihatmu. Cari semak lebat atau berlindung di balik dinding dulu.');
      spend(state, cunning);
      const skill = skillById('menyelinap');
      combat.pending = { kind: 'hide' };
      return setRequest(state, slot, {
        kind: 'hide',
        check: 'Lincah (Menyelinap)',
        notation: d20(checkBonus(char, { skill, stat: 'dex' })),
        dc: HIDE_DC,
        mode: has(combat, slot, 'takut') || has(combat, slot, 'keracunan') || hasTrait(char, 'zirah-berat') ? 'dis' : 'normal',
        purpose: 'bersembunyi dari semua musuh',
      });
    }

    case 'ready': {
      const skill = attackSkills(char).find((sk) => sk.id === action.skillId);
      if (!skill || skill.uses === 0) throw new CombatError('Pilih serangan yang mau disiapkan.');
      if (!combat.reactions[slot]) throw new CombatError('Reaksimu sudah terpakai sampai giliran berikutnya.');
      spend(state, 'action');
      effects.ready[slot] = skill.id;
      say(state, `${char.name} siaga: ${skill.name} untuk musuh pertama yang bergerak masuk jangkauan.`, 'info');
      return proceed(state);
    }

    case 'stabilize': {
      const death = combat.death[mate];
      if (!isDown(state.chars[mate])) throw new CombatError('Rekanmu tidak pingsan.');
      if (death.out) throw new CombatError('Rekanmu baru bisa bangun setelah pertarungan selesai.');
      if (death.stable) throw new CombatError('Rekanmu sudah stabil. Pulihkan HP-nya supaya sadar.');
      requireRange(combat, slot, mate, { reach: 1 }, state.chars[mate].name);
      spend(state, 'action');
      combat.pending = { kind: 'stabilize', target: mate };
      return setRequest(state, slot, {
        kind: 'stabilize',
        check: 'Bijak (Pengobatan)',
        notation: d20(checkBonus(char, { skill: skillById('pengobatan'), stat: 'wis' })),
        dc: FIRST_AID_DC,
        purpose: `menstabilkan ${state.chars[mate].name}`,
      });
    }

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
    if (foe.skills[0].reach) foeAttack(state, foe, slot, foe.skills[0], 'mendapat kesempatan dan memakai');
    if (isDown(char)) stop = step - 1;
  }
  const end = path[stop];
  const cost = nodeAt(reach, end).cost;
  combat.pos[slot] = end;
  turn.move -= cost;
  if (stop > 0) say(state, `${char.name} bergerak ke ${cellName(end)} (${cost} jatah gerak).`, 'move');
  if (checkEnd(state)) return undefined;
  if (isDown(char)) return nextTurn(state);
  return proceed(state);
}

// ---------- Serangan pemain ----------

function beginAttack(state, slot, foe, skill, range, damage, { followUp = false } = {}) {
  const { combat } = state.room;
  const char = state.chars[slot];
  const { mode, adv, dis } = attackEdges(state, slot, foe.key, { melee: range.melee, long: range.long, magic: isMagic(skill) });
  spendEdges(combat, slot, foe.key);
  focusFoe(state, foe);
  combat.pending = { kind: 'attack', skill, damage, targetKey: foe.key, mode, melee: range.melee, cover: range.cover, crit: false, followUp };
  if (skillRule(skill).autoHit) return requestDamage(state, slot);
  const why = [
    adv.length > 0 && `Advantage: ${adv.join(', ')}`,
    dis.length > 0 && `Disadvantage: ${dis.join(', ')}`,
    range.cover > 0 && `target terlindung +${range.cover} AC`,
  ].filter(Boolean);
  return setRequest(state, slot, {
    kind: 'attack',
    check: `Serang · ${skill.name}`,
    notation: d20(attackBonus(char, skill)),
    mode,
    purpose: `menyerang ${foe.name}`,
    why: why.join(' · '),
  });
}

function reactionAttack(state, slot, foe, skill, range) {
  const { combat } = state.room;
  combat.reactions[slot] = false;
  combat.turn = {
    slot, reaction: true, action: false, bonus: false, move: 0, speed: 0, rooted: false,
    disengaged: false, offhand: false, light: false, sneak: false, savage: false, cleave: true,
  };
  if (skill.uses > 0) spendUse(state, slot, skill.id);
  return beginAttack(state, slot, foe, skill, range, skill.damage);
}

function respondReaction(state, slot, accept) {
  const { combat } = state.room;
  const { react } = combat || {};
  if (combat?.phase !== 'react' || react?.slot !== slot) throw new CombatError('Tidak ada reaksi yang bisa dipakai sekarang.');
  const foe = foeByKey(combat, react.foeKey);
  const skill = attackSkills(state.chars[slot]).find((sk) => sk.id === react.skillId);
  combat.react = null;
  if (!accept || !skill) {
    say(state, `${state.chars[slot].name} membiarkan ${foe.name} pergi.`, 'info');
    return resumeScript(state);
  }
  return reactionAttack(state, slot, foe, skill, rangeCheck(combat, slot, foe.key, skillRule(skill)));
}

function riderOptions(state, slot, pending) {
  const { turn } = state.room.combat;
  return (state.chars[slot].skills || [])
    .filter((sk) => classifySkill(sk) === 'rider' && sk.uses !== 0)
    .map((sk) => ({ sk, rule: skillRule(sk) }))
    .filter(({ rule }) => (rule.cost !== 'bonus' || turn.bonus) && (!rule.meleeOnly || pending.melee))
    .map(({ sk, rule }) => ({ id: sk.id, name: sk.name, notation: extractDice(sk.damage), uses: sk.uses, cost: rule.cost, type: rule.type }));
}

const mergeParts = (parts) => {
  const parsed = parts.map((p) => parseDice(p.notation));
  return formatDice(parsed.flatMap((p) => p.terms), parsed.reduce((sum, p) => sum + p.mod, 0));
};

function requestDamage(state, slot) {
  const { combat } = state.room;
  const { pending, turn, effects } = combat;
  const char = state.chars[slot];
  const foe = foeByKey(combat, pending.targetKey);
  const rule = skillRule(pending.skill);
  const base = parseDice(extractDice(pending.damage) || '1d4');
  const raging = effects.rage.includes(slot) && rule.stat === 'str' && pending.melee ? 2 : 0;
  const parts = [{ notation: formatDice(base.terms, base.mod + raging), type: rule.type }];
  const extras = raging ? ['Amarah +2'] : [];

  // Serangan Diam-Diam: Advantage, atau rekan siaga berada di sebelah target; batal bila Disadvantage
  const sneak = passiveSkill(char, 'sneak');
  const mateBeside = allies(state, slot).some((m) => !isDown(state.chars[m]) && distance(combat.pos[m], combat.pos[foe.key]) <= 1);
  if (sneak && !turn.sneak && rule.finesse && pending.mode !== 'dis' && (pending.mode === 'adv' || mateBeside)) {
    turn.sneak = true;
    parts.push({ notation: extractDice(sneak.damage), type: rule.type });
    extras.push(sneak.name);
  }
  const mark = effects.mark[slot];
  if (mark?.foe === foe.key) {
    parts.push({ notation: mark.dice, type: mark.type });
    extras.push(mark.name);
  }
  pending.parts = parts.map((p) => ({ ...p, notation: critDice(p.notation, pending.crit) }));

  return setRequest(state, slot, {
    kind: 'damage',
    check: `Damage · ${pending.skill.name}`,
    notation: mergeParts(pending.parts),
    purpose: `melukai ${foe.name}${extras.length ? ` (termasuk ${extras.join(' dan ')})` : ''}`,
    damageType: rule.type,
    riders: riderOptions(state, slot, pending),
    canSpare: Boolean(pending.melee),
  });
}

/** Mantra atau napas yang ditahan musuh. Musuh melempar dulu, lalu pemain melempar damage satu kali untuk semua. */
function castAtFoes(state, slot, skill, foe) {
  const { combat } = state.room;
  const char = state.chars[slot];
  const rule = skillRule(skill);
  requireRange(combat, slot, foe.key, rule, foe.name);
  spend(state, rule.cost);
  if (skill.uses > 0) spendUse(state, slot, skill.id);
  dropCondition(combat, slot, 'tersembunyi');
  focusFoe(state, foe);
  const targets = rule.area
    ? hostileFoes(combat).filter((f) => distance(combat.pos[f.key], combat.pos[foe.key]) <= 1 && rangeCheck(combat, slot, f.key, rule).ok)
    : [foe];
  const dc = skillDc(char, skill) + (combat.effects.innate.includes(slot) ? 1 : 0);
  const results = targets.map((f) => {
    const cover = rule.save === 'dex' && !rule.ignoresCover ? coverBetween(combat, slot, f.key) : 0;
    const mode = rule.save === 'dex' && has(combat, f.key, 'terjerat') ? 'dis' : 'normal';
    const total = rollDice(d20(statMod(f.stats?.[rule.save]) + (cover === Infinity ? 0 : cover)), mode, state.die).total;
    return { key: f.key, saved: total >= dc, total };
  });
  say(
    state,
    `${char.name} memakai ${skill.name} (target ${STAT_NAME[rule.save]} ${dc}): ${results.map((x) => `${nameOf(state, x.key)} ${x.saved ? `menahan (${x.total})` : `gagal menahan (${x.total})`}`).join(', ')}.`,
    'info'
  );
  if (!rule.half && results.every((x) => x.saved)) {
    results.forEach((x) => pushFx(state, x.key, 'block', 0));
    return proceed(state);
  }
  combat.pending = { kind: 'spell', skill, results, parts: [{ notation: extractDice(skill.damage) || '1d6', type: rule.type }] };
  return setRequest(state, slot, {
    kind: 'damage',
    check: `Damage · ${skill.name}`,
    notation: combat.pending.parts[0].notation,
    purpose: `melukai ${results.map((x) => nameOf(state, x.key)).join(' & ')}`,
    damageType: rule.type,
  });
}

/** Penguat diri atau rekan yang tidak butuh dadu. */
function useBuff(state, slot, skill, targetKey) {
  const { combat } = state.room;
  const { effects, turn } = combat;
  const char = state.chars[slot];
  const mate = pickMate(state, slot, targetKey);
  const rule = skillRule(skill);
  const { role } = rule;
  let text = '';

  if (role === 'mark') {
    const foe = pickFoe(combat, targetKey);
    requireRange(combat, slot, foe.key, rule, foe.name);
    // Tanda boleh dipindah gratis setelah target lamanya tumbang
    const old = effects.mark[slot];
    const moving = old && !hostileFoes(combat).some((f) => f.key === old.foe);
    spend(state, rule.cost);
    if (skill.uses > 0 && !moving) spendUse(state, slot, skill.id);
    effects.mark[slot] = { foe: foe.key, dice: extractDice(skill.damage) || '1d6', type: rule.type, name: skill.name };
    say(state, `${char.name} menandai ${foe.name}: tiap serangan yang kena menambah ${effects.mark[slot].dice} damage ${rule.type}.`, 'info');
    return proceed(state);
  }

  if (role === 'surge') {
    if (turn.action) throw new CombatError('Aksimu giliran ini masih ada.');
    if (skill.uses === 0) throw new CombatError(`${skill.name} sudah habis dipakai.`);
    spendUse(state, slot, skill.id);
    turn.action = true;
    say(state, `${char.name} memakai ${skill.name}: dapat satu aksi lagi!`, 'heal');
    return proceed(state);
  }

  if (role === 'inspire') {
    if (!state.chars[mate] || isDown(state.chars[mate])) throw new CombatError('Rekanmu sedang tidak bisa menerima inspirasi.');
    requireRange(combat, slot, mate, rule, state.chars[mate].name);
  }
  if (role === 'rage' && effects.rage.includes(slot)) throw new CombatError('Kamu sudah mengamuk.');
  if (role === 'innate' && effects.innate.includes(slot)) throw new CombatError('Sihir bawaanmu sudah aktif.');
  spend(state, rule.cost);
  if (skill.uses > 0) spendUse(state, slot, skill.id);

  if (role === 'rage') {
    effects.rage = [...effects.rage, slot];
    text = 'tahan damage tebas, tusuk, dan tumpul, serta +2 damage serangan Kuat jarak dekat';
  } else if (role === 'innate') {
    effects.innate = [...effects.innate, slot];
    text = 'serangan sihirnya Advantage dan mantranya lebih sulit ditahan';
  } else if (role === 'inspire') {
    effects.inspired = unique([...effects.inspired, mate]);
    text = `${state.chars[mate].name} mendapat +1d6 untuk lemparan D20 berikutnya yang nyaris gagal`;
  } else if (role === 'ward') {
    const amount = parseInt(String(skill.damage).match(/\d+/)?.[0] || '5', 10);
    giveTempHp(state, slot, amount);
    effects.ward[slot] = amount;
    effects.wardType = { ...(effects.wardType || {}), [slot]: rule.type || 'dingin' };
    effects.wardName = { ...(effects.wardName || {}), [slot]: skill.name };
    text = `${amount} HP sementara, dan yang memukulnya dari dekat terkena ${amount} damage ${rule.type || 'dingin'}`;
  } else if (role === 'adrenaline') {
    const amount = 2 + Math.floor((Math.max(1, Number(char.level) || 1) - 1) / 4);
    turn.move += turn.speed;
    giveTempHp(state, slot, amount);
    text = `gerak +${turn.speed} kotak dan ${amount} HP sementara`;
  }
  say(state, `${char.name} memakai ${skill.name}: ${text}.`, 'heal');
  return proceed(state);
}

function startHeal(state, slot, target, opts) {
  const { combat } = state.room;
  const char = state.chars[slot];
  const patient = state.chars[target];
  const missing = (Number(patient.hpMax) || 0) - (Number(patient.hp) || 0);
  if (missing <= 0) throw new CombatError(`HP ${patient.name} masih penuh.`);
  if (combat.death[target]?.out) throw new CombatError(`${patient.name} baru bisa bangun setelah pertarungan selesai.`);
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
  return proceed(state);
}

function useItem(state, itemId) {
  state.room.items = (state.room.items || [])
    .map((it) => (it.id === itemId ? { ...it, qty: Number(it.qty) - 1 } : it))
    .filter((it) => it.id !== itemId || it.qty > 0);
}

// ---------- Hasil lemparan dadu ----------

/** Permintaan dadu yang wajib diselesaikan oleh `slot`, bila ada. */
export function requestFor(room, slot) {
  if (room?.pendingRollRequest?.player === slot) return room.pendingRollRequest;
  return room?.combat?.initiativeRequests?.[slot] || room?.combat?.saveRequests?.[slot] || null;
}

const plain = (roll) => ({ ...roll, isCrit: false, isFumble: false });

/** Hasilnya memuat `failed` supaya server bisa menawarkan Inspirasi Heroik. */
export function resolveCombatRoll(state, slot, request, { riderIds = [], spare = false } = {}) {
  const { combat } = state.room;
  if (!combat) throw new CombatError('Pertarungan sudah selesai.');
  const char = state.chars[slot];

  if (request.kind === 'initiative') {
    const roll = plain(playerD20(state, slot, request));
    combat.order = combat.order.map((o) => (o.key === slot ? { ...o, init: roll.total } : o));
    const { [slot]: _done, ...rest } = combat.initiativeRequests;
    combat.initiativeRequests = rest;
    sayRoll(state, slot, request, roll, `Inisiatif ${roll.total}`);
    if (Object.keys(rest).length === 0) beginRounds(state);
    return { ...roll, outcome: `Inisiatif ${roll.total}`, note: 'Makin tinggi, makin dulu giliranmu.' };
  }
  if (request.kind === 'save') return resolveSave(state, slot, request);

  const { pending } = combat;
  if (!pending) throw new CombatError('Lemparan ini sudah tidak berlaku.');

  if (request.kind === 'attack') return resolveAttack(state, slot, request);
  if (request.kind === 'damage') return resolveDamage(state, slot, request, { riderIds, spare });
  if (request.kind === 'death') return resolveDeath(state, slot, request);

  if (request.kind === 'heal') {
    const roll = rollDice(request.notation, 'normal', state.die);
    const gained = healChar(state, pending.target, roll.total);
    const name = state.chars[pending.target].name;
    sayRoll(state, slot, request, roll, `+${gained} HP`);
    say(state, `${char.name} memakai ${pending.label}: ${name} pulih +${gained} HP.`, 'heal');
    proceed(state);
    return { ...roll, outcome: `+${gained} HP`, note: `${name} terasa lebih segar.` };
  }

  if (request.kind === 'hide' || request.kind === 'stabilize') {
    const roll = plain(bardicBoost(state, slot, playerD20(state, slot, request), request.dc));
    const success = roll.total >= request.dc;
    sayRoll(state, slot, request, roll, success ? 'Berhasil' : 'Gagal');
    let note;
    if (request.kind === 'hide') {
      if (success) combat.conditions[slot] = { ...conditionsOf(combat, slot), tersembunyi: { by: '', total: roll.total } };
      note = success ? 'Serangan berikutnya Advantage, dan musuh sulit mengenaimu.' : 'Musuh masih tahu posisimu.';
      say(state, success ? `${char.name} menghilang dari pandangan musuh.` : `${char.name} gagal bersembunyi.`, success ? 'info' : 'miss');
    } else {
      const name = state.chars[pending.target].name;
      if (success) combat.death[pending.target] = { ...freshDeath(), stable: true };
      note = success ? `${name} stabil. Pulihkan HP-nya supaya sadar.` : 'Coba lagi di giliran berikutnya.';
      say(state, success ? `${char.name} menstabilkan ${name}.` : `${name} belum stabil.`, success ? 'heal' : 'miss');
    }
    proceed(state);
    return { ...roll, failed: !success, outcome: success ? 'Berhasil' : 'Gagal', note };
  }

  throw new CombatError('Jenis lemparan tidak dikenal.');
}

function resolveAttack(state, slot, request) {
  const { combat } = state.room;
  const { pending } = combat;
  const char = state.chars[slot];
  const foe = foeByKey(combat, pending.targetKey);
  const ac = foe.ac + (pending.cover || 0);
  const first = playerD20(state, slot, request);
  const roll = first.isCrit || first.isFumble ? first : bardicBoost(state, slot, first, ac);
  const hit = roll.isCrit || (!roll.isFumble && roll.total >= ac);
  const outcome = roll.isCrit ? 'KRITIS!' : hit ? 'Kena!' : 'Meleset';
  sayRoll(state, slot, request, roll, outcome);
  if (hit) {
    pending.crit = roll.isCrit;
    requestDamage(state, slot);
    return { ...roll, outcome, note: roll.isCrit ? 'Angka 20! Dadu damage digandakan.' : `Seranganmu mengenai ${foe.name}. Lempar damage!` };
  }
  pushFx(state, foe.key, 'miss', 0);
  // Jelaskan di chat kenapa angka besar bisa meleset: perlindungan menambah AC target
  const shelter = pending.cover >= 5 ? 'tiga perempat (terhalang dinding)' : 'separuh (terhalang benda rendah atau petarung lain)';
  let note = pending.cover ? `${foe.name} terlindung ${shelter}: AC-nya +${pending.cover}.` : `${foe.name} berhasil menghindar.`;
  if (pending.cover) say(state, `${pending.skill.name} meleset: ${note} Cari posisi dengan garis tembak yang terbuka.`, 'miss');
  const rule = skillRule(pending.skill);
  const graze = rule.mastery === 'graze' ? Math.max(0, attackMod(char, pending.skill)) : 0;
  if (graze > 0) {
    const cut = hurtFoe(state, slot, foe, [{ amount: graze, type: rule.type }], { by: pending.skill.name });
    note = `Meleset, tapi tetap menggores -${cut.dmg} HP.`;
    say(state, `${pending.skill.name} tetap menggores ${foe.name}: -${cut.dmg} HP${cut.note}.${cut.down ? ` ${fallText(foe)}` : ''}`, 'hit');
  }
  offerOffhand(state, slot);
  proceed(state);
  return { ...roll, failed: true, outcome, note };
}

function resolveDeath(state, slot, request) {
  const { combat } = state.room;
  const char = state.chars[slot];
  const death = combat.death[slot];
  const roll = playerD20(state, slot, request);
  const face = roll.kept;
  let outcome;
  let note;
  if (face === 20) {
    outcome = 'Sadar kembali!';
    note = 'Angka 20! Kamu bangun dengan 1 HP dan boleh langsung beraksi.';
    healChar(state, slot, 1);
    sayRoll(state, slot, request, roll, outcome);
    say(state, `${char.name} membuka mata dan bangkit dengan 1 HP!`, 'heal');
    combat.pending = null;
    state.room.pendingRollRequest = null;
    startPlayerTurn(state, slot);
    return { ...roll, outcome, note };
  }
  const success = roll.total >= 10;
  if (success) death.ok += 1;
  outcome = success ? 'Berhasil' : 'Gagal';
  sayRoll(state, slot, request, plain(roll), outcome);
  if (success && death.ok >= 3) {
    combat.death[slot] = { ...freshDeath(), stable: true };
    note = 'Tiga kali berhasil: kamu stabil dan tidak perlu melempar lagi.';
    say(state, `${char.name} stabil, tapi masih pingsan.`, 'heal');
  } else if (!success) {
    failDeath(state, slot, face === 1 ? 2 : 1);
    note = death.out ? 'Tiga kali gagal: kamu tumbang sampai pertarungan selesai.' : face === 1 ? 'Angka 1 dihitung dua kegagalan.' : 'Bertahanlah!';
  }
  const now = combat.death[slot];
  if (!now.stable && !now.out) say(state, `Dadu penyelamat ${char.name}: ${now.ok} berhasil, ${now.fail} gagal.`, success ? 'info' : 'down');
  nextTurn(state);
  return { ...plain(roll), failed: !success, outcome, note: note || `${now.ok} dari 3 keberhasilan.` };
}

/** Setelah menyerang dengan senjata ringan, tangan kiri boleh menusuk sekali tanpa memakai aksi bonus. */
function offerOffhand(state, slot) {
  const { turn } = state.room.combat;
  if (!turn?.light) return;
  turn.light = false;
  turn.offhand = (state.chars[slot].skills || []).some((sk) => skillRule(sk).mastery === 'nick' && sk.uses !== 0);
}

function rollParts(state, slot, parts, weapon) {
  const { turn } = state.room.combat;
  const rolls = parts.map((p) => rollDice(p.notation, 'normal', state.die));
  // Serangan Buas: dadu senjata dilempar dua kali, ambil yang lebih baik, sekali tiap giliran
  if (weapon && turn && !turn.savage && passiveSkill(state.chars[slot], 'savage')) {
    turn.savage = true;
    const again = rollDice(parts[0].notation, 'normal', state.die);
    if (again.total > rolls[0].total) rolls[0] = again;
  }
  const sum = (pick) => rolls.reduce((total, x) => total + pick(x), 0);
  return {
    roll: {
      notation: mergeParts(parts), dice: rolls.flatMap((x) => x.dice), kept: sum((x) => x.kept), mod: sum((x) => x.mod),
      total: sum((x) => x.total), mode: 'normal', isCrit: false, isFumble: false,
    },
    amounts: rolls.map((x, i) => ({ amount: Math.max(0, x.total), type: parts[i].type })),
  };
}

function resolveDamage(state, slot, request, { riderIds, spare }) {
  const { combat } = state.room;
  const { pending } = combat;
  if (pending.kind === 'spell') return resolveSpellDamage(state, slot, request);
  const char = state.chars[slot];
  const foe = foeByKey(combat, pending.targetKey);
  const rule = skillRule(pending.skill);

  const chosen = (request.riders || []).filter((r) => riderIds.includes(r.id)).slice(0, 3);
  const paid = chosen.filter((r) => {
    if (r.cost !== 'bonus') return true;
    if (!combat.turn.bonus) return false;
    combat.turn.bonus = false;
    return true;
  });
  paid.forEach((r) => spendUse(state, slot, r.id));
  const parts = [...pending.parts, ...paid.map((r) => ({ notation: critDice(r.notation, pending.crit), type: r.type }))];
  const { roll, amounts } = rollParts(state, slot, parts, !isMagic(pending.skill));

  const at = combat.pos[foe.key];
  const { dmg, down, note } = hurtFoe(state, slot, foe, amounts, {
    crit: pending.crit,
    spare: spare && pending.melee,
    by: pending.skill.name,
  });
  sayRoll(state, slot, request, roll, `-${dmg} HP`, { damage: dmg });
  const { mastery } = rule;
  if (!down) {
    if (mastery === 'sap') combat.effects.sap[foe.key] = slot;
    if (mastery === 'vex') combat.effects.vex[slot] = foe.key;
    if (mastery === 'slow') combat.effects.slow[foe.key] = slot;
    if (mastery === 'guide') combat.effects.guide[foe.key] = slot;
  }
  focusFoe(state, foe);

  const with_ = paid.length ? ` + ${paid.map((r) => r.name).join(' + ')}` : '';
  say(state, `${char.name} mengenai ${foe.name} dengan ${pending.skill.name}${with_}: -${dmg} HP${pending.crit ? ' (KRITIS)' : ''}${note}.`, 'hit');
  if (down) say(state, fallText(foe), 'win');

  const result = { ...roll, outcome: `-${dmg} HP`, note: down ? fallText(foe) : `${foe.name} terluka!${note}`, damage: dmg };
  // Kapak besar: ayunannya boleh menyambar satu musuh lain di dekat target, tanpa bonus stat
  if (mastery === 'cleave' && !combat.turn.cleave && pending.melee && !checkEnd(state)) {
    const second = hostileFoes(combat).find(
      (f) => f.key !== foe.key && distance(combat.pos[f.key], at) <= 1 && rangeCheck(combat, slot, f.key, { reach: rule.reach }).ok
    );
    if (second) {
      combat.turn.cleave = true;
      say(state, `Ayunan ${pending.skill.name} menyambar ${second.name} juga!`, 'info');
      beginAttack(state, slot, second, pending.skill, rangeCheck(combat, slot, second.key, { reach: rule.reach }), bareDice(pending.skill.damage), { followUp: true });
      return result;
    }
  }
  offerOffhand(state, slot);
  proceed(state);
  return result;
}

function resolveSpellDamage(state, slot, request) {
  const { combat } = state.room;
  const { skill, results, parts } = combat.pending;
  const rule = skillRule(skill);
  const { roll } = rollParts(state, slot, parts, false);
  const lines = [];
  let most = 0;
  for (const { key, saved } of results) {
    const foe = foeByKey(combat, key);
    const amount = saved ? (rule.half ? Math.floor(roll.total / 2) : 0) : roll.total;
    if (saved && !rule.half) {
      pushFx(state, key, 'block', 0);
      continue;
    }
    const { dmg, down, note } = hurtFoe(state, slot, foe, [{ amount, type: rule.type }], { by: skill.name });
    if (!saved && !down && rule.effect === 'sap') combat.effects.sap[key] = slot;
    most = Math.max(most, dmg);
    lines.push(`${foe.name} -${dmg} HP${note}${down ? ' dan tumbang' : ''}`);
  }
  sayRoll(state, slot, request, roll, `-${most} HP`, { damage: most });
  say(state, `${skill.name}: ${lines.join(', ')}.`, 'hit');
  proceed(state);
  return { ...roll, outcome: `-${most} HP`, note: `${lines.join(', ')}.`, damage: most };
}

// ---------- Aksi bebas & bujukan ----------

/** `talk` = hanya berbicara, yang selalu gratis di giliran sendiri. */
export function beginFreeAction(state, slot, { talk = false } = {}) {
  const combat = requireTurn(state, slot);
  if (!talk && !combat.turn.action) throw new CombatError('Aksi giliran ini sudah terpakai.');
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

/** Aksi Pengaruhi: dadunya langsung diminta sistem, GM hanya menceritakan hasilnya. */
export function beginPersuasion(state, slot, foe, goal, text) {
  const { combat } = state.room;
  const { effects } = combat;
  if (isGuardian(state, foe)) throw new CombatError(`${foe.name} adalah penjaga: tidak bisa dibujuk atau diajak bernegosiasi.`);
  const assisted = effects.assist.includes(slot) || effects.help.includes(slot);
  const plan = persuasionCheck(state.chars[slot], monsterProfile({ id: foe.monsterId, hpMax: foe.hpMax }), {
    goal,
    text,
    help: assisted,
    hampered: has(combat, slot, 'takut') || has(combat, slot, 'keracunan'),
  });
  effects.assist = without(effects.assist || [], slot);
  effects.help = without(effects.help, slot);
  const aim = { kawan: 'mengajak berkawan', damai: 'mengajak berdamai', kabur: 'mengusir' }[goal];
  state.room.pendingRollRequest = makeRequest(state, slot, {
    kind: 'check',
    check: plan.check,
    skillId: plan.skill.id,
    stat: plan.skill.stat,
    notation: plan.notation,
    dc: plan.dc,
    mode: plan.mode,
    purpose: `${aim} ${foe.name}`,
    why: assisted ? 'Dibantu rekan, jadi permusuhannya tidak lagi memberatkan' : 'Disadvantage: monsternya bermusuhan',
    action: String(text || '').slice(0, 400),
    persuade: { foeKey: foe.key, goal },
  });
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
  if (foe) say(state, `${foe.name} belum terbujuk.`, 'miss');
}

/** Aksi bebas lain yang berhasil memberi keuntungan nyata, bukan sekadar narasi. */
export function rewardFreeAction(state, slot) {
  const { combat } = state.room;
  const foe = talkTarget(combat, slot, '', state.room.activeEncounter?.foeKey);
  const mate = pickMate(state, slot);
  const mateUp = Boolean(mate) && !isDown(state.chars[mate]);
  if (foe) combat.effects.sap[foe.key] = slot;
  if (mateUp) combat.effects.help = unique([...combat.effects.help, mate]);
  say(
    state,
    `Aksi ${state.chars[slot].name} berhasil!${foe ? ` Serangan ${foe.name} berikutnya Disadvantage.` : ''}${
      mateUp ? ` Serangan ${state.chars[mate].name} berikutnya Advantage.` : ''
    }`,
    'info'
  );
}

/** Kembali ke giliran pemain. Aksi hanya terpakai bila ada dadu yang dilempar; sekadar bicara gratis. */
export function endFreeAction(state, { usedAction = false } = {}) {
  const { combat } = state.room;
  if (combat?.phase !== 'gm' || state.room.pendingRollRequest) return;
  if (usedAction && combat.turn) combat.turn.action = false;
  proceed(state);
}

/** Penjaga (dari profil atau data monster di room) tidak bisa dibujuk. */
export function isGuardian(state, foe) {
  const monster = (state.room.monsters || []).find((m) => m.id === foe?.monsterId);
  return monsterProfile({ ...(monster || {}), id: foe?.monsterId, hpMax: foe?.hpMax }).guardian;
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

import { randomDie, rollDice } from './dice.js';
import { formatDice, parseDice, signed, statMod } from './notation.js';
import { describeDice } from './rollRequest.js';
import {
  attackBonus,
  attackSkills,
  classifySkill,
  extractDice,
  healNotation,
  isMagic,
  isMelee,
  isRanged,
  isSneakAttack,
  itemHeal,
  skillText,
} from './skills.js';

/**
 * Mesin pertarungan turn-based. Semua fungsi mengubah objek `state`:
 *   { room, chars: {K1, K2}, messages: [], fx: [], now, die }
 * lalu server menyimpan hasilnya dalam satu transaksi Firestore.
 *
 * Fase: initiative -> turn <-> roll -> ... -> victory | defeat
 *       (fase "gm" dipakai saat aksi bebas sedang dinarasikan GM)
 */

const DOWNED = 'Pingsan/Kelelahan';
const REVIVE_DC = 10;

export class CombatError extends Error {
  constructor(message) {
    super(message);
    this.status = 409;
  }
}

const otherSlot = (slot) => (slot === 'K1' ? 'K2' : 'K1');
const isDown = (char) => !char || Number(char.hp) <= 0;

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
const livingFoes = (combat) => combat.foes.filter((f) => f.hp > 0);
const consciousSlots = (state) => ['K1', 'K2'].filter((s) => state.chars[s] && !isDown(state.chars[s]));

function requestId(state) {
  state.seq = (state.seq || 0) + 1;
  return `cbt-${state.now}-${state.seq}`;
}

function focusFoe(state, foe, statusEffect = 'normal') {
  state.room.activeEncounter = {
    kind: 'monster',
    id: foe.monsterId,
    foeKey: foe.key,
    name: foe.name,
    subtitle: '',
    imageAssetId: foe.imageAssetId || '',
    statusEffect,
  };
}

/** Salin HP musuh ke daftar monster dunia supaya peta & GM tahu siapa yang sudah kalah. */
function syncMonsters(state) {
  const { combat } = state.room;
  state.room.monsters = (state.room.monsters || []).map((m) => {
    const group = combat.foes.filter((f) => f.monsterId === m.id);
    if (group.length === 0) return m;
    if (group.length === 1) return { ...m, hp: group[0].hp, revealed: true };
    const allDead = group.every((f) => f.hp <= 0);
    return { ...m, hp: allDead ? 0 : m.hpMax, revealed: true };
  });
}

function setRequest(state, slot, request) {
  state.room.pendingRollRequest = {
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
  state.room.combat.phase = 'roll';
}

function spendUse(state, slot, skillId, amount = 1) {
  const char = state.chars[slot];
  char.skills = (char.skills || []).map((sk) =>
    sk.id === skillId && sk.uses > 0 ? { ...sk, uses: Math.max(0, sk.uses - amount) } : sk
  );
}

function healChar(state, slot, amount) {
  const char = state.chars[slot];
  const before = Number(char.hp) || 0;
  char.hp = Math.min(Number(char.hpMax) || before, before + Math.max(0, amount));
  if (before <= 0 && char.hp > 0) char.status = 'Siaga';
  const gained = char.hp - before;
  pushFx(state, slot, 'heal', gained);
  return gained;
}

// ---------- Mulai pertarungan & inisiatif ----------

export function foeInitiativeMod(monster) {
  if (Number.isFinite(monster?.initMod)) return monster.initMod;
  // monster lama belum punya nilai Lincah: perkirakan dari bonus serangannya
  const hit = parseDice(monster?.attack)?.mod ?? 2;
  return Math.max(-1, Math.min(4, hit - 2));
}

/** foes: [{ monster, count }] */
export function startCombat(state, foes, { shieldedIds = [] } = {}) {
  const list = [];
  for (const { monster, count } of foes) {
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
        attack: String(monster.attack || '1d20+3'),
        damage: String(monster.damage || '1d6'),
        initMod: foeInitiativeMod(monster),
        shielded: shieldedIds.includes(monster.id),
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
      const roll = rollDice(`1d20${signed(mod)}`, 'normal', state.die);
      return { key: slot, kind: 'player', name: char.name, mod, init: roll.total };
    }
    const notation = mod === 0 ? '1d20' : `1d20${signed(mod)}`;
    initiativeRequests[slot] = {
      id: `init-${state.now}-${slot}`,
      kind: 'initiative',
      player: slot,
      check: 'Inisiatif (Lincah)',
      notation,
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
    const roll = rollDice(`1d20${signed(foe.initMod)}`, 'normal', state.die);
    order.push({ key: foe.key, kind: 'foe', name: foe.name, mod: foe.initMod, init: roll.total });
  }

  state.room.combat = {
    id: `combat-${state.now}`,
    round: 0,
    phase: 'initiative',
    turnIndex: -1,
    foes: list,
    order,
    initiativeRequests,
    effects: { dodge: [], help: [], vex: {}, sap: {} },
    bonusUsed: false,
    pending: null,
  };
  state.room.pendingRollRequest = null;
  syncMonsters(state);
  focusFoe(state, list[0]);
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

function nextTurn(state) {
  const { room } = state;
  const { combat } = room;
  combat.pending = null;
  room.pendingRollRequest = null;

  for (let guard = 0; guard < 60; guard++) {
    if (livingFoes(combat).length === 0) return finish(state, 'victory');
    if (consciousSlots(state).length === 0) return finish(state, 'defeat');

    combat.turnIndex += 1;
    if (combat.turnIndex >= combat.order.length) {
      combat.turnIndex = 0;
      combat.round += 1;
    }
    const entry = combat.order[combat.turnIndex];

    if (entry.kind === 'foe') {
      const foe = foeByKey(combat, entry.key);
      if (foe.hp > 0) foeAttack(state, foe);
      continue;
    }

    const slot = entry.key;
    // Efek "sampai awal giliranmu berikutnya" berakhir di sini
    combat.effects.dodge = combat.effects.dodge.filter((s) => s !== slot);
    for (const [key, by] of Object.entries(combat.effects.sap)) {
      if (by === slot) delete combat.effects.sap[key];
    }
    if (isDown(state.chars[slot])) {
      say(state, `${entry.name} masih pingsan, gilirannya terlewat.`, 'down');
      continue;
    }
    combat.phase = 'turn';
    combat.bonusUsed = false;
    room.activeTurn = slot;
    return undefined;
  }
  return undefined;
}

function finish(state, result) {
  const { combat } = state.room;
  combat.phase = result;
  combat.pending = null;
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
  else say(state, 'Kalian berdua tumbang…', 'down');
  state.ended = result;
}

function foeAttack(state, foe) {
  const { combat } = state.room;
  const targets = consciousSlots(state);
  if (targets.length === 0) return;
  const slot = targets[state.die(targets.length) - 1];
  const char = state.chars[slot];
  const hampered = combat.effects.dodge.includes(slot) || Boolean(combat.effects.sap[foe.key]);
  delete combat.effects.sap[foe.key];

  const roll = rollDice(foe.attack, hampered ? 'dis' : 'normal', state.die);
  const ac = Number(char.ac) || 10;
  const hit = roll.isCrit || (!roll.isFumble && roll.total >= ac);
  focusFoe(state, foe);
  const tally = `${roll.total} vs AC ${ac}${roll.mode === 'dis' ? ', Disadvantage' : ''}`;
  if (!hit) {
    pushFx(state, slot, 'miss', 0);
    say(state, `${foe.name} menyerang ${char.name} (${tally}): meleset!`, 'miss');
    return;
  }
  const dmg = Math.max(1, rollDice(critDice(foe.damage, roll.isCrit), 'normal', state.die).total);
  char.hp = Math.max(0, (Number(char.hp) || 0) - dmg);
  pushFx(state, slot, 'damage', dmg, roll.isCrit);
  say(state, `${foe.name} menyerang ${char.name} (${tally}): kena! -${dmg} HP${roll.isCrit ? ' (KRITIS)' : ''}`, 'hurt');
  if (char.hp === 0) {
    char.status = DOWNED;
    say(state, `${char.name} pingsan! Rekannya bisa membangunkannya.`, 'down');
  }
}

/** Kritis menggandakan jumlah dadu, bukan bonus tetapnya. */
function critDice(notation, crit) {
  const parsed = parseDice(notation) || parseDice('1d4');
  return formatDice(parsed.terms.map((t) => ({ ...t, count: crit ? t.count * 2 : t.count })), parsed.mod);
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
  if (currentPlayer(combat) !== slot) throw new CombatError('Sekarang bukan giliran karakter ini.');
  return combat;
}

/** Aksi bonus tidak menghabiskan giliran, tapi hanya boleh sekali per giliran. */
function spendAction(state, isBonus) {
  const { combat } = state.room;
  if (!isBonus) return true;
  if (combat.bonusUsed) throw new CombatError('Aksi bonus giliran ini sudah terpakai.');
  combat.bonusUsed = true;
  return false;
}

function afterAction(state, endsTurn) {
  if (endsTurn) return nextTurn(state);
  state.room.combat.phase = 'turn';
  state.room.combat.pending = null;
  state.room.pendingRollRequest = null;
  return undefined;
}

export function takeAction(state, slot, action = {}) {
  const combat = requireTurn(state, slot);
  const char = state.chars[slot];
  const mate = otherSlot(slot);

  switch (action.type) {
    case 'attack': {
      const skill = attackSkills(char).find((sk) => sk.id === action.skillId);
      if (!skill) throw new CombatError('Skill serangan tidak ditemukan.');
      if (skill.uses === 0) throw new CombatError(`${skill.name} sudah habis dipakai.`);
      const foe = foeByKey(combat, action.targetKey) || livingFoes(combat)[0];
      if (!foe || foe.hp <= 0) throw new CombatError('Target itu sudah tumbang.');
      const adv = combat.effects.vex[slot] === foe.key || combat.effects.help.includes(slot);
      combat.effects.help = combat.effects.help.filter((s) => s !== slot);
      if (combat.effects.vex[slot] === foe.key) delete combat.effects.vex[slot];
      if (skill.uses > 0) spendUse(state, slot, skill.id);
      focusFoe(state, foe);
      const mode = adv ? 'adv' : 'normal';
      combat.pending = { kind: 'attack', skill, targetKey: foe.key, mode, crit: false };
      if (/pasti kena/i.test(skillText(skill))) return requestDamage(state, slot);
      const bonus = attackBonus(char, skill);
      return setRequest(state, slot, {
        kind: 'attack',
        check: `Serang · ${skill.name}`,
        notation: bonus === 0 ? '1d20' : `1d20${signed(bonus)}`,
        mode,
        purpose: `menyerang ${foe.name}`,
      });
    }

    case 'heal': {
      const skill = (char.skills || []).find((sk) => sk.id === action.skillId && classifySkill(sk) === 'heal');
      if (!skill) throw new CombatError('Skill pemulihan tidak ditemukan.');
      if (skill.uses === 0) throw new CombatError(`${skill.name} sudah habis dipakai.`);
      const target = /diri/i.test(skill.range || '') ? slot : action.targetKey === mate ? mate : slot;
      return startHeal(state, slot, target, {
        label: skill.name,
        notation: healNotation(skill),
        pool: skill.uses,
        skillId: skill.id,
        isBonus: /bonus action|aksi bonus/i.test(skillText(skill)),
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
        isBonus: /aksi bonus/i.test(item.effect || ''),
      });
    }

    case 'dodge':
      combat.effects.dodge = [...new Set([...combat.effects.dodge, slot])];
      say(state, `${char.name} bertahan: serangan ke arahnya Disadvantage sampai giliran berikutnya.`, 'info');
      return nextTurn(state);

    case 'help':
      if (isDown(state.chars[mate])) throw new CombatError('Rekanmu sedang pingsan. Bangunkan dulu.');
      combat.effects.help = [...new Set([...combat.effects.help, mate])];
      say(state, `${char.name} membuka celah: serangan ${state.chars[mate].name} berikutnya Advantage!`, 'info');
      return nextTurn(state);

    case 'revive':
      if (!isDown(state.chars[mate])) throw new CombatError('Rekanmu tidak pingsan.');
      combat.pending = { kind: 'revive', target: mate };
      return setRequest(state, slot, {
        kind: 'revive',
        check: 'Bijak (Pertolongan)',
        notation: statMod(char.stats?.wis) === 0 ? '1d20' : `1d20${signed(statMod(char.stats?.wis))}`,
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

function startHeal(state, slot, target, opts) {
  const char = state.chars[slot];
  const patient = state.chars[target];
  const missing = (Number(patient.hpMax) || 0) - (Number(patient.hp) || 0);
  if (missing <= 0) throw new CombatError(`HP ${patient.name} masih penuh.`);
  const endsTurn = spendAction(state, opts.isBonus);
  if (opts.itemId) useItem(state, opts.itemId);

  if (opts.notation) {
    if (opts.skillId) spendUse(state, slot, opts.skillId);
    state.room.combat.pending = { kind: 'heal', target, endsTurn, label: opts.label };
    return setRequest(state, slot, {
      kind: 'heal',
      check: opts.label,
      notation: opts.notation,
      purpose: `memulihkan HP ${patient.name}`,
    });
  }
  // Tanpa dadu: kolam HP (Lay on Hands) atau pulih penuh
  const amount = opts.full ? missing : Math.min(missing, opts.pool > 0 ? opts.pool : missing);
  if (opts.skillId) spendUse(state, slot, opts.skillId, amount);
  const gained = healChar(state, target, amount);
  say(state, `${char.name} memakai ${opts.label}: ${patient.name} pulih +${gained} HP.`, 'heal');
  return afterAction(state, endsTurn);
}

function useItem(state, itemId) {
  state.room.items = (state.room.items || [])
    .map((it) => (it.id === itemId ? { ...it, qty: Number(it.qty) - 1 } : it))
    .filter((it) => it.id !== itemId || it.qty > 0);
}

// ---------- Hasil lemparan dadu ----------

function riderOptions(char, skill) {
  return (char.skills || [])
    .filter((sk) => classifySkill(sk) === 'rider' && !isSneakAttack(sk) && sk.uses !== 0)
    .filter((sk) => !/melee/i.test(sk.range || '') || isMelee(skill))
    .map((sk) => ({ id: sk.id, name: sk.name, notation: extractDice(sk.damage), uses: sk.uses }));
}

function requestDamage(state, slot) {
  const { combat } = state.room;
  const { pending } = combat;
  const char = state.chars[slot];
  const foe = foeByKey(combat, pending.targetKey);
  const base = parseDice(extractDice(pending.skill.damage) || '1d4');
  const terms = [...base.terms];

  const sneak = (char.skills || []).find(isSneakAttack);
  const mateReady = !isDown(state.chars[otherSlot(slot)]);
  const finesse = isRanged(pending.skill) || /finesse|dagger|belati/i.test(skillText(pending.skill));
  const sneakDice = sneak && finesse && (pending.mode === 'adv' || mateReady) ? extractDice(sneak.damage) : null;
  if (sneakDice) terms.push(...parseDice(sneakDice).terms);

  const notation = critDice(formatDice(terms, base.mod), pending.crit);
  return setRequest(state, slot, {
    kind: 'damage',
    check: `Damage · ${pending.skill.name}`,
    notation,
    purpose: `melukai ${foe.name}${sneakDice ? ' (termasuk Sneak Attack)' : ''}`,
    riders: riderOptions(char, pending.skill),
  });
}

/** Permintaan dadu yang wajib diselesaikan oleh `slot`, bila ada. */
export function requestFor(room, slot) {
  if (room?.pendingRollRequest?.player === slot) return room.pendingRollRequest;
  return room?.combat?.initiativeRequests?.[slot] || null;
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
    nextTurn(state);
    return { ...roll, outcome, note: `${foe.name} berhasil menghindar.` };
  }

  if (request.kind === 'damage') return resolveDamage(state, slot, request, riderIds);

  if (request.kind === 'heal') {
    const roll = rollDice(request.notation, 'normal', state.die);
    const gained = healChar(state, pending.target, roll.total);
    const name = state.chars[pending.target].name;
    sayRoll(state, slot, request, roll, `+${gained} HP`);
    say(state, `${char.name} memakai ${pending.label}: ${name} pulih +${gained} HP.`, 'heal');
    afterAction(state, pending.endsTurn);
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
    nextTurn(state);
    return { ...roll, outcome: success ? 'Berhasil' : 'Gagal', note: success ? `${name} sadar kembali!` : 'Coba lagi di giliran berikutnya.' };
  }

  throw new CombatError('Jenis lemparan tidak dikenal.');
}

function resolveDamage(state, slot, request, riderIds) {
  const { combat } = state.room;
  const { pending } = combat;
  const char = state.chars[slot];
  const foe = foeByKey(combat, pending.targetKey);

  const chosen = (request.riders || []).filter((r) => riderIds.includes(r.id));
  const base = parseDice(request.notation);
  const extra = chosen.flatMap((r) => parseDice(critDice(r.notation, pending.crit)).terms);
  const notation = formatDice([...base.terms, ...extra], base.mod);
  chosen.forEach((r) => spendUse(state, slot, r.id));

  let roll = rollDice(notation, 'normal', state.die);
  const savage = (char.skills || []).some((sk) => /savage attacker/i.test(sk.name)) && !isMagic(pending.skill);
  if (savage) {
    const second = rollDice(notation, 'normal', state.die);
    if (second.total > roll.total) roll = second;
  }

  const raw = Math.max(1, roll.total);
  const dmg = foe.shielded ? Math.max(1, Math.floor(raw / 2)) : raw;
  foe.hp = Math.max(0, foe.hp - dmg);
  syncMonsters(state);
  pushFx(state, foe.key, 'damage', dmg, pending.crit);
  sayRoll(state, slot, request, roll, `-${dmg} HP`, { damage: dmg });

  const skillMarks = `${pending.skill.name} ${pending.skill.info}`;
  if (foe.hp > 0) {
    if (/\bsap\b/i.test(skillMarks)) combat.effects.sap[foe.key] = slot;
    if (/\bvex\b/i.test(skillMarks)) combat.effects.vex[slot] = foe.key;
  }
  focusFoe(state, foe, foe.hp > 0 ? 'stagger' : 'normal');

  const with_ = chosen.length ? ` + ${chosen.map((r) => r.name).join(' + ')}` : '';
  const shieldNote = foe.shielded ? ' Perisai Kabut menahan separuh serangan!' : '';
  say(state, `${char.name} mengenai ${foe.name} dengan ${pending.skill.name}${with_}: -${dmg} HP${pending.crit ? ' (KRITIS)' : ''}.${shieldNote}`, 'hit');
  if (foe.hp === 0) {
    say(state, `${foe.name} tumbang!`, 'win');
    state.finalBlow = { slot, skill: pending.skill.name, foe: foe.name };
  }
  nextTurn(state);
  return { ...roll, outcome: `-${dmg} HP`, note: foe.hp === 0 ? `${foe.name} tumbang!` : `${foe.name} terluka!`, damage: dmg };
}

// ---------- Aksi bebas yang dinilai GM ----------

export function beginFreeAction(state, slot) {
  requireTurn(state, slot);
  state.room.combat.phase = 'gm';
}

/** Aksi bebas yang berhasil memberi keuntungan nyata, bukan sekadar narasi. */
export function rewardFreeAction(state, slot) {
  const { combat } = state.room;
  const foe = foeByKey(combat, state.room.activeEncounter?.foeKey) || livingFoes(combat)[0];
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

export function endFreeAction(state) {
  if (state.room.combat?.phase === 'gm' && !state.room.pendingRollRequest) nextTurn(state);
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

import { CombatError, newState, pacify, refusePersuasion, requestFor, resolveCombatRoll, rewardFreeAction } from './combat.js';
import { rollDice } from './dice.js';
import { hasTrait } from './rules.js';

// Satu pintu untuk semua lemparan pemain: uji biasa, dadu pertarungan, dan Inspirasi Heroik.
// Hanya untuk server (memakai pengacak dari node:crypto).

const isD20 = (request) => /^1d20/.test(request.notation);

const BECAME = { kawan: 'kini menjadi kawan pemain', kabur: 'mundur dan pergi', damai: 'berdamai' };

/** Dadu yang memutar ulang angka tersimpan, lalu kembali acak. */
const replay = (faces, draw) => {
  const queue = [...faces];
  return (sides) => (queue.length > 0 ? queue.shift() : draw(sides));
};

/** Uji di luar serangan. Angka 20 dan 1 tidak otomatis berhasil atau gagal, sesuai aturan resmi. */
function resolveCheck(state, slot, request, uid) {
  const char = state.chars[slot];
  const lucky = hasTrait(char, 'beruntung') && isD20(request);
  const die = (sides) => {
    const first = state.die(sides);
    return lucky && first === 1 ? state.die(sides) : first;
  };
  const roll = rollDice(request.notation, request.mode, die);
  const dc = Number.isFinite(request.dc) ? request.dc : null;
  const success = dc === null || roll.total >= dc;
  // Angka 20/1 tetap dirayakan di layar, tetapi tidak menentukan hasil
  const isCrit = roll.isCrit && success;
  const isFumble = roll.isFumble && !success;
  const outcome = dc === null ? `Hasil ${roll.total}` : success ? 'Berhasil' : 'Gagal';
  const note = isCrit
    ? 'Angka 20, sempurna!'
    : roll.mode === 'adv'
      ? 'Advantage: dua dadu, ambil yang tertinggi.'
      : roll.mode === 'dis'
        ? 'Disadvantage: dua dadu, ambil yang terendah.'
        : success
          ? 'Berhasil dengan mulus.'
          : 'Belum berhasil kali ini.';
  const actorName = char?.name || slot;
  const { notation, dice, kept, mod, total, mode } = roll;
  state.messages.push({
    sender: slot,
    senderUid: uid,
    senderName: actorName,
    type: 'roll',
    text: note,
    sentToGm: true,
    roll: { requestId: request.id, check: request.check, notation, dice, kept, mod, total, mode, visibility: 'public', outcome, isCrit, isFumble },
  });
  state.room.pendingRollRequest = null;

  let effect = '';
  if (request.persuade?.monsterId) {
    // Dibujuk sebelum pertarungan dimulai: sikapnya langsung dicatat di dunia
    const { monsterId, goal } = request.persuade;
    const name = (state.room.monsters || []).find((m) => m.id === monsterId)?.name || 'Monster itu';
    if (success) state.room.monsters = state.room.monsters.map((m) => (m.id === monsterId ? { ...m, revealed: true, attitude: goal } : m));
    effect = success ? `${name} ${BECAME[goal]} dan TIDAK menyerang.` : `${name} belum terbujuk.`;
  } else if (state.room.combat && request.persuade) {
    const { foeKey, goal } = request.persuade;
    const name = state.room.combat.foes.find((f) => f.key === foeKey)?.name || 'Monster itu';
    if (success) {
      pacify(state, foeKey, goal);
      effect = `${name} ${BECAME[goal]} dan TIDAK menyerang lagi.`;
    } else {
      refusePersuasion(state, foeKey);
      effect = `${name} belum terbujuk dan tetap bermusuhan.`;
    }
  } else if (state.room.combat && success) rewardFreeAction(state, slot);

  return {
    roll: { ...roll, isCrit, isFumble, outcome, note },
    failed: !success,
    rollContext: {
      actorName, effect, check: request.check, purpose: request.purpose || request.check, action: request.action || '',
      notation, kept, mod, total, dc, success, outcome, note, isCrit, isFumble,
    },
  };
}

function resolve(state, slot, request, opts) {
  if (!request.kind || request.kind === 'check') return resolveCheck(state, slot, request, opts.uid);
  const { failed = false, ...roll } = resolveCombatRoll(state, slot, request, opts);
  return { roll, failed };
}

/**
 * Lempar dadu yang sedang diminta dari `slot`.
 * Bila D20-nya gagal dan pemain punya Inspirasi Heroik, hasilnya ditahan dulu (`held`) sampai
 * pemain memilih `decision`: 'reroll' (pakai inspirasi) atau 'accept'.
 */
export function playRequest(state, slot, { riderIds = [], spare = false, decision = '', uid = 'combat' } = {}) {
  const request = requestFor(state.room, slot);
  if (!request) throw new CombatError('GM belum meminta lemparan dadu dari karaktermu.');
  const char = state.chars[slot];
  const draw = state.die;
  const opts = { riderIds, spare, uid };

  if (request.held) {
    if (decision === 'reroll' && char.inspiration) {
      const faces = [...request.held.faces];
      faces[faces.indexOf(Math.min(...faces))] = draw(20);
      char.inspiration = false;
      state.messages.push({
        sender: 'SYSTEM', senderUid: 'combat', senderName: 'Inspirasi Heroik', type: 'combat', tone: 'info',
        text: `${char.name} memakai Inspirasi Heroik dan melempar ulang!`,
      });
      state.die = replay(faces, draw);
    } else if (decision === 'accept') state.die = replay(request.held.dice, draw);
    else throw new CombatError('Pilih dulu: lempar ulang atau terima hasilnya.');
    delete request.held;
    return resolve(state, slot, request, opts);
  }

  if (char?.inspiration && isD20(request)) {
    const dice = [];
    const trial = newState(state.room, state.chars, (sides) => {
      const value = draw(sides);
      dice.push(value);
      return value;
    }, state.now);
    const out = resolve(trial, slot, requestFor(trial.room, slot), opts);
    if (out.failed) {
      const { total, kept, outcome } = out.roll;
      request.held = { faces: out.roll.dice, dice, total, kept, outcome };
      return { roll: out.roll, held: true };
    }
    // Berhasil: ulangi dengan dadu yang sama di keadaan sungguhan
    state.die = replay(dice, draw);
  }
  return resolve(state, slot, request, opts);
}

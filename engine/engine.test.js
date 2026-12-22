import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLembahSenjaCharacters, buildLembahSenjaItems, buildLembahSenjaMonsters } from '../campaigns/lembahSenja.js';
import { newState, requestFor, resolveCombatRoll, startCombat, takeAction } from './combat.js';
import { rollDice } from './dice.js';
import { parseDice } from './notation.js';
import { parseRollRequestTag, stripRollProse } from './rollRequest.js';
import { attackBonus, attackSkills, classifySkill } from './skills.js';

const { k1Doc, k2Doc } = buildLembahSenjaCharacters('room', 'owner', 'now');
const chars = [k1Doc, k2Doc];

/** Dadu palsu: keluarkan angka sesuai urutan, lalu 1 bila habis. */
const fixedDie = (...values) => () => values.shift() ?? 1;

function setup(monsterIds, die, patch = {}) {
  const monsters = buildLembahSenjaMonsters();
  const room = { monsters, items: buildLembahSenjaItems(), combat: null, pendingRollRequest: null, quests: [], ...patch };
  const state = newState(room, { K1: k1Doc, K2: k2Doc }, die, 1000);
  startCombat(state, monsterIds.map(([id, count]) => ({ monster: monsters.find((m) => m.id === id), count })));
  return state;
}
const roll = (state, slot, opts) => resolveCombatRoll(state, slot, requestFor(state.room, slot), opts);
const texts = (state) => state.messages.map((m) => m.text).join('\n');

test('notasi dadu: gabungan, perkalian, dan masukan rusak', () => {
  assert.equal(parseDice('`1d20 + 3`').normalized, '1d20+3');
  assert.equal(parseDice('3×1d4').normalized, '3d4');
  assert.equal(parseDice('1d8+1d6+3').normalized, '1d8+1d6+3');
  assert.equal(parseDice('lempar saja'), null);
  assert.deepEqual(rollDice('1d8+1d6+3', 'normal', fixedDie(5, 2)).total, 10);
  assert.equal(rollDice('1d20+3', 'adv', fixedDie(4, 17)).kept, 17);
  assert.equal(rollDice('1d20+3', 'dis', fixedDie(4, 17)).kept, 4);
});

test('permintaan dadu GM menyimpan pemain, dadu, dan tujuan aslinya', () => {
  const req = parseRollRequestTag(
    'Teks. [MINTA_ROLL: K2 | Pintar (Investigasi) | 1d20+4 | 11 | normal | memeriksa jam saku tua]',
    { chars, actionText: 'Ara: aku periksa jam saku' }
  );
  assert.equal(req.player, 'K2');
  assert.equal(req.notation, '1d20+4');
  assert.equal(req.dc, 11);
  assert.equal(req.purpose, 'memeriksa jam saku tua');
  assert.match(req.action, /jam saku/);
});

test('permintaan dadu: format lama, D4 tanpa target, 2d20, notasi rusak, tanpa tag', () => {
  assert.equal(parseRollRequestTag('[MINTA_ROLL: K1 | Kuat | 1d20+5 | 12]', { chars }).purpose, 'Kuat');
  const d4 = parseRollRequestTag('[MINTA_ROLL: K1 | Jumlah Koin | 1d4 | - | normal | menghitung koin]', { chars });
  assert.equal(d4.notation, '1d4');
  assert.equal(d4.dc, null);
  const adv = parseRollRequestTag('[MINTA_ROLL: Ara | Lincah (Menyelinap) | 2d20+7 | 11 | adv | menyelinap]', { chars });
  assert.deepEqual([adv.player, adv.notation, adv.mode], ['K2', '1d20+7', 'adv']);
  assert.equal(parseRollRequestTag('[MINTA_ROLL: K1 | Kuat (Dobrak) | auto | 12]', { chars }).notation, '1d20+3');
  assert.equal(parseRollRequestTag('Kalian berjalan santai.', { chars }), null);
  assert.equal(stripRollProse('Pintu itu terkunci.\n🎲 **Uji Lincah** — Lempar `1d20+3`'), 'Pintu itu terkunci.');
});

test('klasifikasi skill kedua karakter', () => {
  const role = (c, id) => classifySkill(c.skills.find((s) => s.id === id));
  assert.equal(role(k1Doc, 'longsword-sap'), 'attack');
  assert.equal(role(k1Doc, 'divine-smite'), 'rider');
  assert.equal(role(k1Doc, 'api-penyembuh-infernal'), 'heal');
  assert.equal(role(k1Doc, 'lay-on-hands'), 'heal');
  assert.equal(role(k1Doc, 'clouds-jaunt'), 'utility');
  assert.deepEqual(attackSkills(k2Doc).map((s) => s.id), ['shortsword-vex', 'dagger-nick', 'shortbow-shadow']);
  assert.equal(attackBonus(k1Doc, k1Doc.skills[0]), 5);
});

test('urutan giliran mengikuti inisiatif d20 + Lincah', () => {
  // musuh 10+3=13, K1 12+0=12, K2 15+3=18
  const s = setup([['serigala-kabut', 1]], fixedDie(10, 12, 15));
  assert.equal(s.room.combat.phase, 'initiative');
  roll(s, 'K1');
  assert.equal(s.room.combat.phase, 'initiative');
  roll(s, 'K2');
  assert.deepEqual(s.room.combat.order.map((o) => [o.key, o.init]), [['K2', 18], ['m1', 13], ['K1', 12]]);
  assert.equal(s.room.activeTurn, 'K2');
  assert.throws(() => takeAction(s, 'K1', { type: 'dodge' }), /bukan giliran/);
});

test('serang: D20 dulu, baru damage, lalu HP monster benar-benar berkurang', () => {
  // m 5+3=8, K1 20 (20), K2 1+3=4 -> K1 duluan
  const s = setup([['serigala-kabut', 1]], fixedDie(5, 20, 1, 10, 4, 2, 1, 2));
  roll(s, 'K1');
  roll(s, 'K2');
  takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm1' });
  assert.equal(requestFor(s.room, 'K1').notation, '1d20+5');
  assert.equal(s.room.combat.foes[0].hp, 12, 'HP belum berubah sebelum dadu damage');
  assert.throws(() => takeAction(s, 'K1', { type: 'dodge' }), /lemparan dadu/);
  assert.equal(roll(s, 'K1').outcome, 'Kena!');
  const dmg = requestFor(s.room, 'K1');
  assert.equal(dmg.kind, 'damage');
  assert.deepEqual(dmg.riders.map((r) => r.id), ['divine-smite']);
  // Savage Attacker melempar dua kali (4 dan 2), ambil 4 -> 4+3 = 7
  roll(s, 'K1');
  assert.equal(s.room.combat.foes[0].hp, 5);
  assert.equal(s.room.monsters.find((m) => m.id === 'serigala-kabut').hp, 5);
  assert.deepEqual([s.fx[0].key, s.fx[0].kind, s.fx[0].amount], ['m1', 'damage', 7]);
  assert.match(texts(s), /Disadvantage/, 'Mastery SAP mengganggu serangan balasan');
});

test('meleset: tidak ada dadu damage dan giliran berpindah', () => {
  const s = setup([['golem-kerikil', 1]], fixedDie(1, 20, 10, 2));
  roll(s, 'K1');
  roll(s, 'K2');
  takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm1' });
  assert.equal(roll(s, 'K1').outcome, 'Meleset');
  assert.equal(s.room.pendingRollRequest, null);
  assert.equal(s.room.combat.foes[0].hp, 18);
  assert.equal(s.room.activeTurn, 'K2');
});

test('kritis menggandakan dadu, Divine Smite menambah dadu dan memakai jatah', () => {
  const s = setup([['golem-kerikil', 1]], fixedDie(1, 20, 10, 20, ...Array(12).fill(3)));
  roll(s, 'K1');
  roll(s, 'K2');
  takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm1' });
  assert.equal(roll(s, 'K1').outcome, 'KRITIS!');
  assert.equal(requestFor(s.room, 'K1').notation, '2d8+3');
  const out = roll(s, 'K1', { riderIds: ['divine-smite'] });
  assert.equal(out.notation, '6d8+3');
  assert.equal(out.damage, 21);
  assert.equal(s.chars.K1.skills.find((x) => x.id === 'divine-smite').uses, 1);
  assert.equal(s.ended, 'victory');
  assert.equal(s.room.combat.phase, 'victory');
  assert.equal(s.finalBlow.slot, 'K1');
  assert.equal(s.room.monsters.find((m) => m.id === 'golem-kerikil').hp, 0);
});

test('Sneak Attack ikut saat rekan siaga; Vex memberi Advantage di serangan berikutnya', () => {
  const s = setup([['golem-kerikil', 1]], fixedDie(1, 5, 20, 12, 1, 1, 2, 2));
  roll(s, 'K1');
  roll(s, 'K2');
  takeAction(s, 'K2', { type: 'attack', skillId: 'shortsword-vex', targetKey: 'm1' });
  roll(s, 'K2');
  assert.equal(requestFor(s.room, 'K2').notation, '2d6+3');
  roll(s, 'K2');
  assert.equal(s.room.combat.effects.vex.K2, 'm1');
  takeAction(s, 'K1', { type: 'end' });
  takeAction(s, 'K2', { type: 'attack', skillId: 'shortsword-vex', targetKey: 'm1' });
  assert.equal(requestFor(s.room, 'K2').mode, 'adv');
});

test('monster kembar punya HP masing-masing', () => {
  const s = setup([['percikan-bayangan', 2]], fixedDie(1, 1, 20, 10, 15, 8, 8));
  roll(s, 'K1');
  roll(s, 'K2');
  takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm2' });
  roll(s, 'K1');
  roll(s, 'K1');
  assert.deepEqual(s.room.combat.foes.map((f) => [f.name, f.hp]), [['Percikan Bayangan 1', 8], ['Percikan Bayangan 2', 0]]);
  assert.equal(s.ended, null);
  assert.equal(s.room.monsters.find((m) => m.id === 'percikan-bayangan').hp, 8);
});

test('pingsan, dibangunkan, dan kalah tanpa kematian', () => {
  const s = setup([['golem-kerikil', 1]], fixedDie(1, 20, 5));
  roll(s, 'K1');
  roll(s, 'K2');
  s.chars.K2.hp = 0;
  s.die = fixedDie(15);
  takeAction(s, 'K1', { type: 'revive' });
  assert.equal(requestFor(s.room, 'K1').dc, 10);
  assert.equal(roll(s, 'K1').outcome, 'Berhasil');
  assert.equal(s.chars.K2.hp, 1);

  s.chars.K1.hp = 1;
  s.die = fixedDie(...Array(40).fill(0).flatMap(() => [1, 19, 4]));
  takeAction(s, 'K2', { type: 'end' });
  assert.equal(s.chars.K1.status, 'Pingsan/Kelelahan');
  assert.equal(s.room.activeTurn, 'K2', 'giliran pemain yang pingsan dilewati');
  takeAction(s, 'K2', { type: 'end' });
  assert.equal(s.ended, 'defeat');
  assert.deepEqual([s.chars.K1.hp, s.chars.K2.hp], [1, 1]);
});

test('aksi bonus memulihkan HP tanpa menghabiskan giliran, hanya sekali', () => {
  const s = setup([['golem-kerikil', 1]], fixedDie(1, 20, 1));
  roll(s, 'K1');
  roll(s, 'K2');
  s.chars.K1.hp = 4;
  takeAction(s, 'K1', { type: 'heal', skillId: 'lay-on-hands', targetKey: 'K1' });
  assert.equal(s.chars.K1.hp, 9);
  assert.equal(s.room.activeTurn, 'K1');
  assert.throws(() => takeAction(s, 'K1', { type: 'item', itemId: 'ramuan-teh-melati', targetKey: 'K1' }), /Aksi bonus/);
});

test('pertarungan acak selalu berakhir dan HP tidak pernah minus', () => {
  for (let i = 0; i < 300; i++) {
    const s = setup([['serigala-kabut', 1], ['kumbang-kristal', 1 + (i % 2)]], undefined);
    let steps = 0;
    while (!s.ended && steps++ < 500) {
      const slot = ['K1', 'K2'].find((x) => requestFor(s.room, x));
      if (slot) roll(s, slot);
      else {
        const cur = s.room.combat.order[s.room.combat.turnIndex].key;
        const sk = attackSkills(s.chars[cur]).find((x) => x.uses !== 0);
        const foe = s.room.combat.foes.find((f) => f.hp > 0);
        takeAction(s, cur, { type: 'attack', skillId: sk.id, targetKey: foe.key });
      }
      assert.ok(s.room.combat.foes.every((f) => f.hp >= 0));
      assert.ok(s.chars.K1.hp >= 0 && s.chars.K2.hp >= 0);
    }
    assert.ok(s.ended, `pertarungan ${i} tidak selesai`);
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildLembahSenjaCharacters,
  buildLembahSenjaItems,
  buildLembahSenjaMonsters,
  buildLembahSenjaWorldPatch,
  STARTER_GEAR,
  upgradeRoomContent,
} from '../campaigns/lembahSenja.js';
import { monsterProfile } from './bestiary.js';
import {
  beginFreeAction, beginPersuasion, conditionsOf, endFreeAction, newState, pacify, requestFor, resolveCombatRoll, startCombat, takeAction,
} from './combat.js';
import { rollDice } from './dice.js';
import { canHide, cellName, coverFrom, distance, flood, hasSight, isWalkable, moveOptions, pathTo, rangeCheck, teleportCells } from './grid.js';
import { buildHero, CLASSES, isValidBase, pointsSpent, SPECIES, swapGear } from './heroes.js';
import { applyItemChanges, bagOf, gainItem, giveItem, parseItemChanges } from './items.js';
import { applyLevelUp, levelForXp, levelUpPlan, pendingLevel, XP_FOR_LEVEL, addXp } from './leveling.js';
import { parseDice } from './notation.js';
import { parseRollRequestTag, stripRollProse } from './rollRequest.js';
import { findRiskyAction, narratedRisk, riskyTag } from './riskyAction.js';
import { playRequest } from './rolls.js';
import { persuasionCheck, persuasionGoal } from './persuasion.js';
import { applyDamageType, checkBonus, matchCheck, passivePerception, saveBonus, SKILLS, snapDc } from './rules.js';
import { attackBonus, attackSkills, classifySkill, itemIsBonus, restSkills, skillDc, skillRule, speedCells } from './skills.js';
import { terrainFor } from './terrain.js';

const { k1Doc, k2Doc } = buildLembahSenjaCharacters('room', 'owner', 'now');
const chars = [k1Doc, k2Doc];

/** Dadu palsu: keluarkan angka sesuai urutan, lalu 1 bila habis. */
const fixedDie = (...values) => () => values.shift() ?? 1;
const world = buildLembahSenjaWorldPatch();
const cell = (name) => ({ x: name.charCodeAt(0) - 65, y: Number(name.slice(1)) - 1 });

/** Pertarungan di Ruang Gema (lantai terbuka) dengan posisi & urutan yang pasti: K1, K2, lalu musuh. */
function fight(monsterIds, { pos = {}, room = {}, k1 = k1Doc, k2 = k2Doc, opts } = {}) {
  const monsters = buildLembahSenjaMonsters();
  const base = { ...world, monsters, items: buildLembahSenjaItems(), partyLocationId: 'tambang-kristal', partySpotName: 'Ruang Gema', combat: null, ...room };
  const s = newState(base, { K1: k1, K2: k2 }, fixedDie(), 1000);
  startCombat(s, monsterIds.map(([id, count]) => ({ monster: monsters.find((m) => m.id === id), count })), opts);
  s.die = fixedDie(20, 15);
  roll(s, 'K1');
  roll(s, 'K2');
  for (const [key, name] of Object.entries({ K1: 'M5', K2: 'L4', m1: 'N5', ...pos })) if (s.room.combat.pos[key]) s.room.combat.pos[key] = cell(name);
  s.messages = [];
  s.fx = [];
  return s;
}
const roll = (state, slot, opts) => resolveCombatRoll(state, slot, requestFor(state.room, slot), opts);
const texts = (state) => state.messages.map((m) => m.text).join('\n');
const at = (s, key) => cellName(s.room.combat.pos[key]);
const attack = (s, slot, skillId, targetKey, dice) => {
  s.die = fixedDie(...dice);
  takeAction(s, slot, { type: 'attack', skillId, targetKey });
};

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
  assert.equal(req.dc, 10, 'dibulatkan ke skala resmi');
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
  // Bonus tulisan GM diabaikan: Persepsi K1 tidak terlatih, K2 terlatih
  assert.equal(parseRollRequestTag('[MINTA_ROLL: K1 | Bijak (Persepsi) | 1d20+9 | 25]', { chars }).notation, '1d20+1');
  assert.deepEqual(((q) => [q.notation, q.dc])(parseRollRequestTag('[MINTA_ROLL: K2 | Bijak (Persepsi) | 1d20 | 25]', { chars })), ['1d20+4', 20]);
  assert.equal(parseRollRequestTag('Kalian berjalan santai.', { chars }), null);
  assert.equal(stripRollProse('Pintu itu terkunci.\n🎲 **Uji Lincah** — Lempar `1d20+3`'), 'Pintu itu terkunci.');
});

test('skill: nama Indonesia, peran, jangkauan, dan kecepatan', () => {
  const find = (c, id) => c.skills.find((sk) => sk.id === id);
  assert.equal(find(k1Doc, 'longsword-sap').name, 'Tebasan Pedang Panjang');
  assert.deepEqual(
    ['longsword-sap', 'divine-smite', 'lay-on-hands', 'clouds-jaunt', 'savage-attacker'].map((id) => classifySkill(find(k1Doc, id))),
    ['attack', 'rider', 'heal', 'teleport', 'passive']
  );
  assert.deepEqual(attackSkills(k2Doc).map((sk) => sk.id), ['shortsword-vex', 'dagger-nick', 'shortbow-shadow']);
  assert.equal(attackBonus(k1Doc, k1Doc.skills[0]), 5);
  assert.deepEqual([speedCells(k1Doc), speedCells(k2Doc), speedCells({ speed: '9 m' })], [7, 6, 6]);
  const custom = skillRule({ id: 'x', name: 'Panah Api', category: 'SERANGAN', damage: '1d8', range: '18 m' });
  assert.deepEqual([custom.role, custom.reach, custom.range], ['attack', 0, [12, 12]]);
});

test('room lama: skill bawaan diganti, skill buatan pemain tidak disentuh', () => {
  const old = structuredClone(k1Doc);
  Object.assign(old.skills[0], { name: 'Longsword (Sap)', info: 'Hit +5' });
  Object.assign(old.skills[1], { name: 'Tombak Andalanku' });
  old.skills[3] = { ...old.skills[3], name: 'Divine Smite', uses: 1 };
  const out = upgradeRoomContent({ items: [], monsters: [{ id: 'golem-kerikil', imageAssetId: '' }] }, { K1: old });
  assert.equal(out.skills.K1[0].name, 'Tebasan Pedang Panjang');
  assert.equal(out.skills.K1[1].name, 'Tombak Andalanku');
  assert.deepEqual([out.skills.K1[3].name, out.skills.K1[3].uses], ['Hantaman Suci', 1]);
  assert.equal(out.monsters[0].imageAssetId, 'ls-monster-golem-kerikil');
});

test('semua peta 16×9 dan seluruh lantainya saling terhubung', () => {
  for (const loc of world.locations) {
    const { rows } = terrainFor(loc.id);
    assert.ok(rows.length === 9 && rows.every((r) => r.length === 16), loc.id);
    const floor = rows.flatMap((r, y) => [...r].map((t, x) => ({ t, x, y }))).filter((c) => isWalkable(loc.id, c));
    assert.equal(flood(loc.id, floor[0]).size, floor.length, `${loc.id} punya kotak terisolasi`);
  }
});

const foeOf = (s, key = 'm1') => s.room.combat.foes.find((f) => f.key === key);
const hero = (classId, speciesId = 'Manusia', slot = 'K1') => ({ ...k1Doc, ...buildHero({ classId, speciesId }), name: classId, slot });
const act = (s, slot, action, ...dice) => {
  s.die = fixedDie(...dice);
  takeAction(s, slot, action);
};

test('bonus uji, keahlian, dan skala tingkat sulit mengikuti aturan resmi', () => {
  assert.equal(SKILLS.length, 18);
  const bonus = (c, text) => checkBonus(c, matchCheck(text));
  assert.deepEqual([bonus(k1Doc, 'Kuat (Atletik)'), bonus(k1Doc, 'Pesona (Persuasi)'), bonus(k1Doc, 'Bijak')], [5, 4, 1]);
  assert.deepEqual([bonus(k2Doc, 'Lincah (Menyelinap)'), bonus(k2Doc, 'Bijak (Insight)'), bonus(k2Doc, 'Lincah (Membobol gembok)')], [7, 6, 5]);
  assert.deepEqual([saveBonus(k1Doc, 'cha'), saveBonus(k2Doc, 'dex'), passivePerception(k2Doc)], [4, 5, 14]);
  assert.deepEqual([3, 8, 11, 14, 17, 25, NaN].map(snapDc), [5, 10, 10, 15, 15, 20, 10]);
  assert.equal(matchCheck('Jumlah Koin'), null);
});

test('damage: tahan setengah, lemah dua kali, kebal nol', () => {
  const golem = { resist: ['tusuk'], vulnerable: ['guntur', 'tusuk'], immune: ['racun'] };
  assert.deepEqual(['tebas', 'guntur', 'racun'].map((t) => applyDamageType(7, t, golem).amount), [7, 14, 0]);
  assert.equal(applyDamageType(7, 'tusuk', golem).amount, 6, 'setengah dibulatkan ke bawah dulu, baru dua kali');
});

test('dinding, sudut, air, medan sulit, dan perlindungan', () => {
  assert.equal(hasSight('desa-pajar', cell('G5'), cell('J5')), true, 'air mancur tidak menutup pandangan');
  const around = pathTo(flood('desa-pajar', cell('G5')), cell('K5'));
  assert.ok(around.every((c) => isWalkable('desa-pajar', c)), 'harus memutari air mancur');
  assert.equal(hasSight('tambang-kristal', cell('G2'), cell('J2')), false);
  // K5 -> L4 memotong sudut K4 yang berupa dinding, jadi harus lewat L5
  assert.equal(pathTo(flood('tambang-kristal', cell('K5')), cell('L4')).length, 3);
  // J5 -> J4 puing: dua jatah gerak
  assert.equal(flood('tambang-kristal', cell('J5')).get(5 * 16 + 9).cost, 2);
  assert.equal(coverFrom('tambang-kristal', cell('L5'), cell('O5')), 0);
  assert.equal(coverFrom('tambang-kristal', cell('L5'), cell('O5'), [cell('N5')]), 2, 'orang di tengah garis = separuh');
  assert.equal(coverFrom('tambang-kristal', cell('I5'), cell('L4')), 5, 'terhalang tiga perempat');
  assert.equal(coverFrom('tambang-kristal', cell('G2'), cell('J2')), Infinity);
});

test('pertarungan dimulai: semua di lantai, musuh tidak menempel, monster sejenis satu inisiatif', () => {
  for (const loc of world.locations) {
    for (const spot of loc.spots) {
      const monsters = buildLembahSenjaMonsters();
      const s = newState({ ...world, monsters, partyLocationId: loc.id, partySpotName: spot.name }, { K1: k1Doc, K2: k2Doc });
      startCombat(s, [{ monster: monsters[1], count: 1 }, { monster: monsters[5], count: 3 }]);
      const cells = Object.entries(s.room.combat.pos);
      assert.equal(new Set(cells.map(([, c]) => cellName(c))).size, 6);
      assert.ok(cells.every(([, c]) => isWalkable(loc.id, c)), `${loc.id}/${spot.name}`);
      assert.ok(distance(s.room.combat.pos.K1, s.room.combat.pos.m1) >= 2);
      assert.equal(new Set(s.room.combat.order.filter((o) => ['m2', 'm3', 'm4'].includes(o.key)).map((o) => o.init)).size, 1);
    }
  }
});

test('disergap: inisiatif pihak yang tidak siap Disadvantage', () => {
  const monsters = buildLembahSenjaMonsters();
  const s = newState({ ...world, monsters }, { K1: k1Doc, K2: k2Doc }, fixedDie());
  startCombat(s, [{ monster: monsters[1], count: 1 }], { surprised: 'players' });
  assert.deepEqual(['K1', 'K2'].map((k) => requestFor(s.room, k).mode), ['dis', 'dis']);
  assert.match(texts(s), /disergap/);
});

test('gerak memakai jatah kotak, bisa dipecah, dan ditolak bila kejauhan', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K1: 'E5', m1: 'N5', K2: 'L5' } });
  assert.equal(s.room.combat.turn.move, 7);
  takeAction(s, 'K1', { type: 'move', ...cell('H5') });
  assert.deepEqual([at(s, 'K1'), s.room.combat.turn.move], ['H5', 4]);
  assert.throws(() => takeAction(s, 'K1', { type: 'move', ...cell('N4') }), /di luar jangkauan/);
  takeAction(s, 'K1', { type: 'dash' });
  assert.deepEqual([s.room.combat.turn.move, s.room.combat.turn.action], [11, false]);
  takeAction(s, 'K1', { type: 'move', ...cell('M5') });
  assert.throws(() => takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm1' }), /sudah terpakai/);
  assert.equal(s.room.activeTurn, 'K1', 'giliran baru selesai saat diakhiri');
});

test('meninggalkan musuh memancing serangan kesempatan; Mundur Aman tidak', () => {
  const s = fight([['golem-kerikil', 1]]);
  act(s, 'K1', { type: 'move', ...cell('M4') }, 19, 3);
  assert.equal(s.chars.K1.hp, 12, 'masih di sebelah musuh');
  takeAction(s, 'K1', { type: 'move', ...cell('L5') });
  assert.equal(s.chars.K1.hp, 8);
  assert.match(texts(s), /mendapat kesempatan/);
  const t = fight([['golem-kerikil', 1]]);
  takeAction(t, 'K1', { type: 'disengage' });
  takeAction(t, 'K1', { type: 'move', ...cell('L5') });
  assert.equal(t.chars.K1.hp, 12);
});

test('serang: D20, damage, HP berkurang; Serangan Buas hanya mengulang dadu senjata', () => {
  const s = fight([['golem-kerikil', 1]]);
  attack(s, 'K1', 'longsword-sap', 'm1', [10, 4, 2]);
  assert.equal(requestFor(s.room, 'K1').notation, '1d20+5');
  assert.throws(() => takeAction(s, 'K1', { type: 'dodge' }), /lemparan dadu/);
  assert.equal(roll(s, 'K1').outcome, 'Kena!');
  assert.deepEqual(requestFor(s.room, 'K1').riders.map((r) => [r.id, r.cost]), [['divine-smite', 'bonus']]);
  roll(s, 'K1'); // 4 vs 2, ambil 4 -> 7
  assert.equal(foeOf(s).hp, 11);
  assert.deepEqual([s.fx[0].key, s.fx[0].kind, s.fx[0].amount], ['m1', 'damage', 7]);
  assert.deepEqual([s.room.combat.phase, s.room.combat.turn.action, s.room.combat.turn.bonus], ['turn', false, true]);
  assert.throws(() => takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm1' }), /Aksi giliran ini/);
});

test('jarak serang: pedang butuh sebelah, busur jauh, terlalu dekat Disadvantage, perlindungan menambah AC', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K1: 'E5', K2: 'L4' } });
  assert.throws(() => takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm1' }), /terlalu jauh \(9 kotak\)/);
  takeAction(s, 'K1', { type: 'attack', skillId: 'javelin-slow', targetKey: 'm1' });
  assert.deepEqual([requestFor(s.room, 'K1').mode, /jarak jauh/.test(requestFor(s.room, 'K1').why)], ['dis', true]);
  const t = fight([['golem-kerikil', 1]], { pos: { K2: 'N4' } });
  takeAction(t, 'K1', { type: 'end' });
  takeAction(t, 'K2', { type: 'attack', skillId: 'shortbow-shadow', targetKey: 'm1' });
  assert.equal(requestFor(t.room, 'K2').mode, 'dis');
  // K1 berdiri di antara K2 dan golem (AC 11): butuh 13
  const u = fight([['golem-kerikil', 1]], { pos: { K1: 'M5', K2: 'L5', m1: 'O5' } });
  takeAction(u, 'K1', { type: 'end' });
  attack(u, 'K2', 'shortbow-shadow', 'm1', [7]);
  assert.match(requestFor(u.room, 'K2').why, /terlindung \+2/);
  assert.equal(roll(u, 'K2').outcome, 'Meleset');
});

test('kritis + Hantaman Suci memakai aksi bonus dan jatah skill', () => {
  const s = fight([['golem-kerikil', 1]]);
  attack(s, 'K1', 'longsword-sap', 'm1', [20, ...Array(12).fill(3)]);
  assert.equal(roll(s, 'K1').outcome, 'KRITIS!');
  assert.equal(requestFor(s.room, 'K1').notation, '2d8+3');
  const out = roll(s, 'K1', { riderIds: ['divine-smite'] });
  assert.deepEqual([out.notation, out.damage], ['6d8+3', 21]);
  assert.equal(s.chars.K1.skills.find((x) => x.id === 'divine-smite').uses, 1);
  assert.equal(s.ended, 'victory');
  assert.equal(s.room.monsters.find((m) => m.id === 'golem-kerikil').hp, 0);
});

test('melumpuhkan: musuh pingsan dengan 1 HP dan tidak menyerang lagi', () => {
  const s = fight([['golem-kerikil', 1]]);
  foeOf(s).hp = 3;
  attack(s, 'K1', 'longsword-sap', 'm1', [15, 8]);
  roll(s, 'K1');
  assert.equal(requestFor(s.room, 'K1').canSpare, true);
  roll(s, 'K1', { spare: true });
  const golem = s.room.monsters.find((m) => m.id === 'golem-kerikil');
  assert.deepEqual([s.ended, golem.hp, golem.attitude], ['victory', 1, 'lumpuh']);
});

test('Ara: Serangan Diam-Diam, Terkecoh, tusukan tangan kiri, dan golem tahan tusukan', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K2: 'N4' } });
  takeAction(s, 'K1', { type: 'end' });
  assert.throws(() => takeAction(s, 'K2', { type: 'offhand', targetKey: 'm1' }), /belum tersedia/);
  attack(s, 'K2', 'shortsword-vex', 'm1', [12, 3, 4]);
  roll(s, 'K2');
  assert.equal(requestFor(s.room, 'K2').notation, '2d6+3', 'rekan di sebelah target');
  assert.equal(roll(s, 'K2').damage, 5, '(3+3)/2 + 4/2');
  takeAction(s, 'K2', { type: 'offhand', targetKey: 'm1' });
  assert.equal(requestFor(s.room, 'K2').mode, 'adv', 'musuh terkecoh');
  s.die = fixedDie(15, 15, 4);
  roll(s, 'K2');
  assert.equal(requestFor(s.room, 'K2').notation, '1d4', 'tanpa bonus stat, Diam-Diam hanya sekali');
  roll(s, 'K2');
  assert.throws(() => takeAction(s, 'K2', { type: 'offhand', targetKey: 'm1' }), /belum tersedia/);
  assert.equal(s.room.combat.turn.bonus, true);
});

test('aksi bonus: Sentuhan Penyembuh butuh jarak, lalu Lompatan Awan ditolak', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K2: 'L7' } });
  s.chars.K2.hp = 2;
  assert.throws(() => takeAction(s, 'K1', { type: 'heal', skillId: 'lay-on-hands', targetKey: 'K2' }), /terlalu jauh/);
  s.room.combat.pos.K2 = cell('L4');
  takeAction(s, 'K1', { type: 'heal', skillId: 'lay-on-hands', targetKey: 'K2' });
  assert.deepEqual([s.chars.K2.hp, s.room.combat.turn.action, s.room.combat.turn.bonus], [7, true, false]);
  const goal = teleportCells(s.room.combat, 'K1', 6)[0];
  assert.throws(() => takeAction(s, 'K1', { type: 'teleport', skillId: 'clouds-jaunt', ...goal }), /Aksi bonus/);
});

test('Lompatan Awan memindahkan tanpa serangan kesempatan', () => {
  const s = fight([['golem-kerikil', 1]]);
  takeAction(s, 'K1', { type: 'teleport', skillId: 'clouds-jaunt', ...cell('L6') });
  assert.deepEqual([at(s, 'K1'), s.chars.K1.hp, s.room.combat.turn.move], ['L6', 12, 7]);
});

test('dadu bertahan: Bertahan memberi Advantage, gagal jadi tiarap, lalu bangkit setengah gerak', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K1: 'M5', K2: 'N4' } });
  takeAction(s, 'K1', { type: 'dodge' });
  takeAction(s, 'K1', { type: 'end' });
  act(s, 'K2', { type: 'end' }, 10, 1, 6); // pakai skill, pilih Hentakan Tanah, damage 6
  assert.equal(s.room.combat.phase, 'save');
  assert.deepEqual(['K1', 'K2'].map((k) => [requestFor(s.room, k).notation, requestFor(s.room, k).mode]), [['1d20', 'adv'], ['1d20+5', 'normal']]);
  s.die = fixedDie(2, 3);
  assert.equal(roll(s, 'K1').outcome, 'Gagal');
  assert.equal(s.room.combat.phase, 'save', 'menunggu pemain kedua');
  s.die = fixedDie(15);
  roll(s, 'K2');
  assert.deepEqual([s.chars.K1.hp, s.chars.K2.hp], [6, 6], 'gagal penuh, berhasil setengah');
  assert.deepEqual([s.room.combat.phase, s.room.activeTurn, s.room.combat.round], ['turn', 'K1', 2]);
  assert.equal(s.room.combat.turn.move, 4, 'bangkit memakai 3 dari 7 kotak');
  assert.equal(foeOf(s).cooldowns.hentak, 3);
});

test('angka 20 dan 1 hanya otomatis untuk serangan', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K1: 'M5', K2: 'L7' } });
  takeAction(s, 'K1', { type: 'end' });
  act(s, 'K2', { type: 'end' }, 10, 1, 6);
  s.room.combat.saveRequests.K1.dc = 25;
  s.die = fixedDie(20);
  assert.equal(roll(s, 'K1').outcome, 'Gagal');
});

test('kondisi: buta dan takut mengganggu serangan, lalu berakhir di akhir giliran korban', () => {
  const s = fight([['golem-kerikil', 1]]);
  s.room.combat.conditions = { K1: { takut: { by: 'm1' }, buta: { by: 'm1' } } };
  const { cells } = moveOptions(s.room.combat, 'K1', 7);
  assert.ok(cells.every((c) => distance(c, cell('N5')) >= 1));
  takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm1' });
  assert.match(requestFor(s.room, 'K1').why, /Disadvantage: buta, takut/);
  s.die = fixedDie(2, 2);
  roll(s, 'K1');
  takeAction(s, 'K1', { type: 'end' });
  assert.deepEqual(conditionsOf(s.room.combat, 'K1'), {});
});

test('sembunyi: butuh semak atau dinding, lalu serangan Advantage dan ketahuan setelahnya', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K1: 'M4', K2: 'L5' } });
  takeAction(s, 'K1', { type: 'end' });
  assert.equal(canHide(s.room.combat, 'K2'), false);
  assert.throws(() => takeAction(s, 'K2', { type: 'hide' }), /masih melihatmu/);
  s.room.combat.pos.K2 = cell('J3');
  takeAction(s, 'K2', { type: 'hide' });
  assert.deepEqual([requestFor(s.room, 'K2').notation, requestFor(s.room, 'K2').dc], ['1d20+7', 15]);
  s.die = fixedDie(12);
  assert.equal(roll(s, 'K2').outcome, 'Berhasil');
  assert.ok(conditionsOf(s.room.combat, 'K2').tersembunyi);
  s.room.combat.turn.action = true;
  s.room.combat.pos.K2 = cell('K5');
  takeAction(s, 'K2', { type: 'attack', skillId: 'shortbow-shadow', targetKey: 'm1' });
  assert.equal(requestFor(s.room, 'K2').mode, 'adv');
  assert.equal(conditionsOf(s.room.combat, 'K2').tersembunyi, undefined);
});

test('reaksi: hewan yang kabur bisa dipukul, sekali saja, atau dibiarkan', () => {
  for (const accept of [true, false]) {
    const s = fight([['serigala-kabut', 1]], { pos: { K1: 'M5', K2: 'J8', m1: 'N5' } });
    foeOf(s).hp = 3;
    takeAction(s, 'K1', { type: 'end' });
    act(s, 'K2', { type: 'end' }, 40); // <= 50: memilih kabur
    assert.deepEqual([s.room.combat.phase, s.room.combat.react.slot], ['react', 'K1']);
    assert.throws(() => takeAction(s, 'K2', { type: 'react', accept: true }), /Tidak ada reaksi/);
    act(s, 'K1', { type: 'react', accept }, 15, 6, 6);
    if (accept) {
      assert.equal(requestFor(s.room, 'K1').kind, 'attack');
      roll(s, 'K1');
      assert.deepEqual(requestFor(s.room, 'K1').riders, [], 'Hantaman Suci butuh aksi bonus di giliran sendiri');
      roll(s, 'K1');
      assert.equal(s.ended, 'victory');
    } else {
      assert.ok(s.ended === 'peace' || at(s, 'm1') !== 'N5');
    }
  }
});

test('Siaga: serangan otomatis saat musuh bergerak masuk jangkauan, lalu giliran monster berlanjut', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K1: 'L5', K2: 'K5', m1: 'O5' } });
  takeAction(s, 'K1', { type: 'ready', skillId: 'longsword-sap' });
  takeAction(s, 'K1', { type: 'end' });
  act(s, 'K2', { type: 'end' }, 99, 1);
  assert.equal(requestFor(s.room, 'K1').kind, 'attack');
  assert.equal(s.room.combat.reactions.K1, false);
  s.die = fixedDie(2, 19, 3); // meleset; lalu golem memukul balik
  roll(s, 'K1');
  assert.deepEqual([s.chars.K1.hp, s.room.combat.phase, s.room.activeTurn], [8, 'turn', 'K1']);
  assert.equal(s.room.combat.reactions.K1, true, 'pulih di awal giliran');
});

test('dadu penyelamat: gagal tiga kali tumbang sampai selesai, angka 20 langsung bangun', () => {
  const down = () => {
    const s = fight([['golem-kerikil', 1]], { pos: { K1: 'L5', K2: 'J8', m1: 'O5' } });
    s.chars.K2.hp = 0;
    s.room.combat.downed = ['K2'];
    s.room.combat.foes[0].speed = 0;
    takeAction(s, 'K1', { type: 'end' });
    return s;
  };
  const s = down();
  assert.deepEqual([requestFor(s.room, 'K2').kind, requestFor(s.room, 'K2').notation], ['death', '1d20']);
  s.die = fixedDie(1, 99);
  assert.equal(roll(s, 'K2').outcome, 'Gagal');
  assert.equal(s.room.combat.death.K2.fail, 2, 'angka 1 = dua kegagalan');
  act(s, 'K1', { type: 'end' }, 5, 99);
  roll(s, 'K2');
  assert.equal(s.room.combat.death.K2.out, true);
  s.room.combat.pos.K2 = cell('L4');
  assert.throws(() => takeAction(s, 'K1', { type: 'stabilize' }), /setelah pertarungan selesai/);
  assert.throws(() => takeAction(s, 'K1', { type: 'heal', skillId: 'lay-on-hands', targetKey: 'K2' }), /setelah pertarungan selesai/);
  pacify(s, 'm1', 'damai');
  assert.equal(s.chars.K2.hp, 1, 'bangun setelah pertarungan');

  const t = down();
  t.die = fixedDie(20);
  roll(t, 'K2');
  assert.deepEqual([t.chars.K2.hp, t.room.combat.phase, t.room.activeTurn], [1, 'turn', 'K2']);
});

test('menolong: stabil dulu, sadar setelah HP pulih', () => {
  const s = fight([['golem-kerikil', 1]]);
  s.chars.K2.hp = 0;
  act(s, 'K1', { type: 'stabilize' }, 9);
  assert.equal(requestFor(s.room, 'K1').notation, '1d20+1');
  roll(s, 'K1');
  assert.deepEqual([s.chars.K2.hp, s.room.combat.death.K2.stable], [0, true]);
  takeAction(s, 'K1', { type: 'heal', skillId: 'lay-on-hands', targetKey: 'K2' });
  assert.deepEqual([s.chars.K2.hp, s.room.combat.death.K2.stable], [5, false]);
});

test('kalah: keduanya sadar dengan 1 HP', () => {
  const s = fight([['golem-kerikil', 1]]);
  s.chars.K1.hp = 1;
  s.chars.K2.hp = 0;
  s.room.combat.death.K2.stable = true;
  s.die = (sides) => ({ 20: 19, 100: 99 })[sides] || 1;
  takeAction(s, 'K1', { type: 'end' });
  assert.equal(s.ended, 'defeat');
  assert.deepEqual([s.chars.K1.hp, s.chars.K2.hp], [1, 1]);
});

test('HP sementara terkuras lebih dulu, tidak menumpuk; tahan api dari spesies', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K2: 'J8' } });
  s.room.items = s.room.items.map((it) => (it.id === 'kue-bulan-madu' ? { ...it, equippedBy: 'K1' } : it));
  takeAction(s, 'K1', { type: 'item', itemId: 'kue-bulan-madu', targetKey: 'K1' });
  assert.equal(s.chars.K1.tempHp, 3);
  s.die = (sides) => ({ 20: 19, 100: 99, 1: 1 })[sides] || 4;
  takeAction(s, 'K1', { type: 'end' });
  takeAction(s, 'K2', { type: 'end' });
  assert.deepEqual([s.chars.K1.tempHp, s.chars.K1.hp], [0, 10], '4+1 damage: 3 dari HP sementara');
  foeOf(s).skills[0].dtype = 'api';
  takeAction(s, 'K1', { type: 'end' });
  takeAction(s, 'K2', { type: 'end' });
  assert.equal(s.chars.K1.hp, 8, 'K1 tahan api: 5 menjadi 2');
});

test('12 kelas dan 9 spesies: lembar level 1 lengkap dan semua skill dikenali', () => {
  assert.deepEqual([CLASSES.length, SPECIES.length], [12, 9]);
  for (const cls of CLASSES) {
    for (const sp of SPECIES) {
      const x = buildHero({ classId: cls.id, speciesId: sp.id });
      assert.ok(x.hpMax >= 6 && x.ac >= 11 && x.skills.length >= 3, `${cls.id}/${sp.id}`);
      assert.equal(new Set(x.skills.map((sk) => sk.id)).size, x.skills.length);
      assert.ok(x.skills.every((sk) => classifySkill(sk) !== 'utility'), `${cls.id}: ada skill tanpa aturan`);
      assert.ok(x.skills.every((sk) => sk.damage.length <= 24 && sk.info.length <= 120 && sk.description.length <= 300));
      assert.ok(x.skillProfs.length >= 4 && x.saveProfs.length === 2);
    }
  }
  assert.equal(buildHero({ classId: 'Fighter', speciesId: 'Dwarf' }).hpMax, 13);
  assert.equal(skillDc(hero('Wizard'), { id: 'gelombang-guntur' }), 13);
});

test('skill kelas baru: Amarah, sambaran kapak, goresan, tanda, mantra area, dan slot bersama', () => {
  let s = fight([['kumbang-kristal', 2]], { k1: hero('Barbarian'), pos: { m1: 'N5', m2: 'N6' } });
  takeAction(s, 'K1', { type: 'buff', skillId: 'amarah' });
  attack(s, 'K1', 'kapak-besar', 'm1', [15, 2, 15, 1]);
  roll(s, 'K1');
  assert.equal(requestFor(s.room, 'K1').notation, '1d12+5', 'Kuat +3 dan Amarah +2');
  roll(s, 'K1');
  assert.match(requestFor(s.room, 'K1').purpose, /Kumbang Kristal 2/);

  s = fight([['golem-kerikil', 1]], { k1: hero('Fighter') });
  attack(s, 'K1', 'pedang-besar', 'm1', [2]);
  assert.equal(roll(s, 'K1').outcome, 'Meleset');
  assert.equal(foeOf(s).hp, 15, 'tergores sebesar bonus Kuat');

  s = fight([['golem-kerikil', 1]], { k1: hero('Ranger'), pos: { K1: 'L5' } });
  takeAction(s, 'K1', { type: 'buff', skillId: 'tanda-pemburu', targetKey: 'm1' });
  attack(s, 'K1', 'busur-panjang', 'm1', [15, 5, 3]);
  roll(s, 'K1');
  assert.equal(roll(s, 'K1').damage, 7, 'panah (5+3)/2 karena tahan tusuk, tanda 3 penuh');

  s = fight([['kumbang-kristal', 2]], { k1: hero('Wizard'), pos: { K1: 'L5', m1: 'N5', m2: 'N6' } });
  act(s, 'K1', { type: 'cast', skillId: 'gelombang-guntur', targetKey: 'm1' }, 2, 19, 1, 2);
  assert.equal(roll(s, 'K1').damage, 6, 'kumbang lemah guntur');
  assert.deepEqual(s.room.combat.foes.map((f) => f.hpMax - f.hp), [6, 2]);
  assert.deepEqual(s.chars.K1.skills.filter((x) => x.usesMax === 2).map((x) => x.uses), [1, 1], 'slot mantra dipakai bersama');
  assert.equal(s.room.combat.turn.action, false);
});

test('Orc bertahan 1 HP, Halfling melempar ulang angka 1, Inspirasi Bard menolong', () => {
  let s = fight([['golem-kerikil', 1]], { k1: hero('Fighter', 'Orc') });
  s.chars.K1.hp = 1;
  s.die = (sides) => ({ 20: 19, 100: 99 })[sides] || 1;
  takeAction(s, 'K1', { type: 'end' });
  takeAction(s, 'K2', { type: 'end' });
  assert.deepEqual([s.chars.K1.hp, s.chars.K1.skills.find((x) => x.id === 'ketahanan-orc').uses], [1, 0]);

  s = fight([['golem-kerikil', 1]], { k1: hero('Fighter', 'Halfling') });
  attack(s, 'K1', 'pedang-besar', 'm1', [1, 15]);
  assert.equal(roll(s, 'K1').outcome, 'Kena!');

  s = fight([['golem-kerikil', 1]], { k1: hero('Bard'), pos: { K2: 'N4' } });
  takeAction(s, 'K1', { type: 'buff', skillId: 'inspirasi-bard' });
  takeAction(s, 'K1', { type: 'end' });
  attack(s, 'K2', 'shortsword-vex', 'm1', [4, 3]);
  assert.equal(roll(s, 'K2').outcome, 'Kena!', '4+5 = 9, ditambah 3 menjadi 12');
});

test('tiap monster punya stat, kecepatan, dan minimal dua skill', () => {
  for (const m of [...buildLembahSenjaMonsters(), { id: 'm-buatan', name: 'Naga Kabut', hpMax: 30, attack: '1d20+4', damage: '1d6+2' }]) {
    const p = monsterProfile(m);
    assert.equal(Object.keys(p.stats).length, 6);
    assert.ok(p.speed > 0 && p.skills.length >= 2 && p.persuasion.nature, m.name);
    assert.equal(p.skills[0].damage, m.damage);
    assert.ok(p.skills.every((sk) => sk.name && sk.desc && (sk.type === 'save' ? sk.dc : Number.isFinite(sk.hit))));
    assert.ok(p.skills.every((sk) => !sk.damage || sk.dtype), 'tiap damage punya jenis');
  }
});

test('membujuk mengikuti aksi Pengaruhi resmi: target 15, musuh Disadvantage, kawan Advantage', () => {
  assert.equal(persuasionGoal('Ayo berkawan, ikut kami ke desa'), 'kawan');
  assert.equal(persuasionGoal('Kami tidak ingin bertarung, mari berdamai'), 'damai');
  assert.equal(persuasionGoal('Aku gertak supaya dia kabur'), 'kabur');
  assert.equal(persuasionGoal('Aku melempar pasir ke matanya'), null);
  const golem = monsterProfile({ id: 'golem-kerikil' });
  const wolf = monsterProfile({ id: 'serigala-kabut' });
  const talk = persuasionCheck(k1Doc, golem, { goal: 'damai' });
  assert.deepEqual([talk.check, talk.notation, talk.dc, talk.mode], ['Pesona (Persuasi)', '1d20+4', 15, 'dis']);
  assert.equal(persuasionCheck(k2Doc, wolf, { goal: 'kawan' }).check, 'Bijak (Penanganan Hewan)');
  assert.equal(persuasionCheck(k1Doc, golem, { goal: 'kabur' }).check, 'Pesona (Intimidasi)');
  assert.equal(persuasionCheck(k1Doc, golem, { goal: 'damai', help: true }).mode, 'normal');
  assert.equal(persuasionCheck(k1Doc, golem, { goal: 'damai', attitude: 'kawan' }).mode, 'adv');

  const s = fight([['golem-kerikil', 1]]);
  takeAction(s, 'K1', { type: 'help' });
  takeAction(s, 'K1', { type: 'end' });
  beginFreeAction(s, 'K2');
  beginPersuasion(s, 'K2', foeOf(s), 'damai', 'Mari berdamai');
  assert.deepEqual([requestFor(s.room, 'K2').mode, requestFor(s.room, 'K2').persuade.foeKey], ['normal', 'm1']);
});

test('monster yang terbujuk berhenti menyerang; yang lain tetap bertarung sampai selesai', () => {
  const s = fight([['serigala-kabut', 1], ['kumbang-kristal', 1]], { pos: { m1: 'N5', m2: 'N6' } });
  beginFreeAction(s, 'K1');
  pacify(s, 'm1', 'kawan');
  assert.equal(s.ended, null);
  endFreeAction(s, { usedAction: true });
  assert.equal(s.room.combat.turn.action, false);
  assert.throws(() => takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm1' }), /tidak bermusuhan/);
  takeAction(s, 'K1', { type: 'end' });
  s.messages = [];
  act(s, 'K2', { type: 'end' }, 99);
  assert.doesNotMatch(texts(s), /Serigala/);
  pacify(s, 'm2', 'damai');
  assert.equal(s.ended, 'peace');
  assert.deepEqual(['serigala-kabut', 'kumbang-kristal'].map((id) => s.room.monsters.find((m) => m.id === id).attitude), ['kawan', 'damai']);
  assert.equal(s.room.monsters.find((m) => m.id === 'serigala-kabut').hp, 12);
});

test('sekadar bicara tidak memakai aksi', () => {
  const s = fight([['serigala-kabut', 1]]);
  beginFreeAction(s, 'K1');
  endFreeAction(s);
  assert.deepEqual([s.room.combat.phase, s.room.combat.turn.action], ['turn', true]);
});

test('tas: terpisah per karakter, temuan masuk, bisa diberikan, tidak bisa minus', () => {
  let items = buildLembahSenjaItems();
  const names = (slot) => bagOf(items, slot).map((it) => `${it.shortName}`);
  assert.ok(!names('K1').some((n) => names('K2').includes(n) && !/Koin|KE|KP/.test(n)));
  assert.equal(bagOf(items, 'K1').find((it) => it.id === 'koin-emas').qty, 5);
  assert.equal(items.filter((it) => !it.equippedBy).some((it) => bagOf(items, 'K2').includes(it)), false, 'yang belum ditemukan tidak tampil');

  const changes = parseItemChanges('Kamu membuka laci.\n[ITEM: K2 | +1 Lentera Penuntun]\n[ITEM: K1 | -2 KE]\n[ITEM: Ara | +1 Surat Usang]', 'K1');
  const out = applyItemChanges(items, changes);
  items = out.items;
  assert.equal(items.find((it) => it.id === 'lentera-penuntun').equippedBy, 'K2');
  assert.equal(items.find((it) => it.id === 'koin-emas').qty, 3);
  assert.equal(bagOf(items, 'K2').some((it) => it.name === 'Surat Usang'), true);
  assert.deepEqual(parseItemChanges('📦 *Perubahan: -1 KE (beli Ramuan Teh Melati), +1 Ramuan Teh Melati*', 'K2').map((c) => [c.slot, c.qty, c.name]), [
    ['K2', -1, 'KE'],
    ['K2', 1, 'Ramuan Teh Melati'],
  ]);

  items = giveItem(items, 'K1', 'ramuan-teh-melati', 1).items;
  assert.deepEqual(['K1', 'K2'].map((k) => bagOf(items, k).find((it) => /Ramuan Teh/.test(it.name))?.qty), [1, 1]);
  items = giveItem(items, 'K2', 'lentera-penuntun').items;
  assert.equal(items.find((it) => it.id === 'lentera-penuntun').equippedBy, 'K1');
  assert.throws(() => giveItem(items, 'K2', 'longsword-rongawi'), /tidak ada di tasmu/);
  assert.equal(applyItemChanges(items, [{ slot: 'K1', name: 'Koin Emas', qty: -99 }]).applied[0].qty, -3);
  assert.equal(gainItem(items, 'K1', 'Koin Emas', 4).items.find((it) => it.id === 'koin-emas')?.qty, 7);
});

test('room lama: koin bersama dibagi, lembar karakter dilengkapi', () => {
  const { skillProfs: _p, traits: _t, ...old } = k2Doc;
  const items = [{ id: 'koin-emas', name: 'Koin Emas (KE)', qty: 10, equippedBy: 'K1' }, { id: 'kue', name: 'Kue', qty: 1, equippedBy: '' }];
  const out = upgradeRoomContent({ items, monsters: [] }, { K1: k1Doc, K2: { ...old, inventoryIds: ['kue'] } });
  assert.deepEqual(out.items.map((it) => [it.id, it.equippedBy, it.qty]), [['koin-emas', 'K1', 5], ['koin-emas~K2', 'K2', 5], ['kue', 'K2', 1]]);
  assert.equal(out.sheets.K1, undefined);
  assert.equal(out.sheets.K2.expertise.length, 2);
});

test('pertarungan acak semua kelas di semua peta selalu berakhir dan posisinya selalu sah', () => {
  const tally = { victory: 0, defeat: 0, peace: 0 };
  for (let i = 0; i < 260; i++) {
    const loc = world.locations[i % world.locations.length];
    const monsters = buildLembahSenjaMonsters();
    const pair = i % 2 ? { K1: k1Doc, K2: k2Doc } : { K1: hero(CLASSES[i % 12].id, SPECIES[i % 9].id), K2: hero(CLASSES[(i + 5) % 12].id, SPECIES[(i + 4) % 9].id, 'K2') };
    const s = newState({ ...world, monsters, items: buildLembahSenjaItems(), partyLocationId: loc.id, partySpotName: loc.spots[i % 4].name }, pair);
    startCombat(s, [{ monster: monsters[i % 7], count: 1 + (i % 2) }]);
    let steps = 0;
    while (!s.ended && steps++ < 1500) {
      const { combat } = s.room;
      const slot = ['K1', 'K2'].find((x) => requestFor(s.room, x));
      if (slot) roll(s, slot, { riderIds: (requestFor(s.room, slot).riders || []).map((r) => r.id) });
      else if (combat.phase === 'react') takeAction(s, combat.react.slot, { type: 'react', accept: steps % 3 > 0 });
      else autoplay(s, steps);
      const spots = Object.values(s.room.combat.pos).map(cellName);
      assert.equal(new Set(spots).size, spots.length, 'dua petarung di kotak yang sama');
      assert.ok(Object.values(s.room.combat.pos).every((c) => isWalkable(loc.id, c)));
      assert.ok(s.room.combat.foes.every((f) => f.hp >= 0) && s.chars.K1.hp >= 0 && s.chars.K2.hp >= 0);
      assert.doesNotThrow(() => JSON.stringify(s.room.combat));
    }
    assert.ok(s.ended, `pertarungan ${i} di ${loc.id} tidak selesai: ${JSON.stringify(Object.entries(s.room.combat.pos).map(([k, c]) => k + cellName(c)))} ${s.messages.slice(-6).map((m) => m.text).join(' | ')}`);
    tally[s.ended]++;
  }
  assert.ok(tally.victory > tally.defeat * 2, `terlalu sulit: ${JSON.stringify(tally)}`);
  if (process.env.SHOW) console.log(tally);
});

/** Pemain otomatis sederhana: pakai yang bisa dipakai, mendekat, lalu akhiri giliran. */
function autoplay(s, steps) {
  const { combat } = s.room;
  const cur = combat.order[combat.turnIndex].key;
  const here = combat.pos[cur];
  const { turn } = combat;
  const foe = combat.foes.filter((f) => f.hp > 0 && !f.calm).sort((a, b) => distance(here, combat.pos[a.key]) - distance(here, combat.pos[b.key]))[0];
  const usable = s.chars[cur].skills.filter((x) => x.uses !== 0);
  const canReach = (sk) => rangeCheck(combat, cur, foe.key, skillRule(sk)).ok;
  const tryAct = (action) => {
    try {
      takeAction(s, cur, action);
      return true;
    } catch (err) {
      assert.equal(err.status, 409, err.stack);
      return false;
    }
  };
  if (turn.bonus && steps % 2) {
    const buff = usable.find((x) => ['rage', 'mark', 'innate', 'ward', 'inspire', 'adrenaline'].includes(classifySkill(x)));
    if (buff && tryAct({ type: 'buff', skillId: buff.id, targetKey: foe.key })) return;
  }
  if (turn.action) {
    const spell = steps % 3 === 0 && usable.find((x) => classifySkill(x) === 'save' && canReach(x));
    if (spell) return takeAction(s, cur, { type: 'cast', skillId: spell.id, targetKey: foe.key });
    const sk = attackSkills(s.chars[cur]).find((x) => x.uses !== 0 && canReach(x));
    if (sk) return takeAction(s, cur, { type: 'attack', skillId: sk.id, targetKey: foe.key });
  }
  if (turn.offhand && tryAct({ type: 'offhand', targetKey: foe.key })) return;
  const { reach, cells } = moveOptions(combat, cur, turn.move);
  const near = cells.sort((a, b) => distance(a, combat.pos[foe.key]) - distance(b, combat.pos[foe.key]))[0];
  if (turn.action && !turn.rooted && near && distance(near, combat.pos[foe.key]) < distance(here, combat.pos[foe.key])) {
    assert.ok(near.cost <= turn.move && pathTo(reach, near).length > 1);
    takeAction(s, cur, { type: 'move', x: near.x, y: near.y });
    return;
  }
  if (turn.action && tryAct({ type: ['hide', 'ready', 'dodge', 'help'][steps % 4], skillId: attackSkills(s.chars[cur])[0].id })) return;
  takeAction(s, cur, { type: 'end' });
}

test('Inspirasi Heroik: hasil gagal ditahan, bisa diterima atau dilempar ulang', () => {
  const inspired = { ...k1Doc, inspiration: true };
  const setup = () => {
    const s = fight([['golem-kerikil', 1]], { k1: inspired });
    attack(s, 'K1', 'longsword-sap', 'm1', [2, 9, 9]);
    const first = playRequest(s, 'K1');
    assert.equal(first.held, true);
    assert.equal(first.roll.outcome, 'Meleset');
    assert.deepEqual([s.messages.length, foeOf(s).hp, s.chars.K1.inspiration], [0, 18, true], 'belum ada yang berubah');
    assert.throws(() => playRequest(s, 'K1'), /Pilih dulu/);
    return s;
  };
  const accept = setup();
  assert.equal(playRequest(accept, 'K1', { decision: 'accept' }).roll.kept, 2);
  assert.equal(accept.chars.K1.inspiration, true);

  const again = setup();
  again.die = fixedDie(17);
  assert.equal(playRequest(again, 'K1', { decision: 'reroll' }).roll.outcome, 'Kena!');
  assert.deepEqual([again.chars.K1.inspiration, requestFor(again.room, 'K1').kind], [false, 'damage']);
});

test('uji biasa: angka 20 dan 1 tidak menentukan hasil; bujukan sebelum bertarung dicatat', () => {
  const room = { ...world, monsters: buildLembahSenjaMonsters(), items: [], combat: null };
  const ask = (extra) => ({ ...room, pendingRollRequest: { id: 'r', kind: 'check', player: 'K1', check: 'Kuat', notation: '1d20', mode: 'normal', purpose: 'x', ...extra } });
  const run = (extra, face) => {
    const s = newState(ask(extra), { K1: k1Doc, K2: k2Doc }, fixedDie(face));
    return { s, out: playRequest(s, 'K1') };
  };
  assert.equal(run({ dc: 25 }, 20).out.rollContext.success, false);
  assert.equal(run({ dc: 5, notation: '1d20+6' }, 1).out.rollContext.success, true);
  const calm = run({ dc: 15, persuade: { monsterId: 'serigala-kabut', goal: 'kawan' } }, 16).s;
  assert.equal(calm.room.monsters.find((m) => m.id === 'serigala-kabut').attitude, 'kawan');
});

test('karakter baru: pembagian poin, perlengkapan kelas, dan jatah skill setelah istirahat', () => {
  for (const c of CLASSES) assert.equal(pointsSpent(c.stats), 27, c.id);
  assert.equal(isValidBase({ str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 9 }), false);
  assert.equal(isValidBase({ str: 16, dex: 8, con: 8, int: 8, wis: 8, cha: 8 }), false);

  const start = gainItem(buildLembahSenjaItems(), 'K1', 'Lentera Penuntun').items;
  const items = swapGear(start, 'K1', STARTER_GEAR, 'Wizard');
  const bag = bagOf(items, 'K1').map((it) => it.name);
  assert.ok(!bag.some((n) => /Rongawi|Sukiharjo/.test(n)) && bag.includes('Lentera Penuntun'));
  assert.ok(items.some((it) => it.id === 'bekal-K1-1'));
  assert.deepEqual(bagOf(items, 'K2'), bagOf(start, 'K2'), 'tas rekan tidak tersentuh');
  assert.ok(!swapGear(items, 'K1', STARTER_GEAR, 'Bard').some((it) => /Tongkat|Buku/.test(it.name) && it.id.startsWith('bekal')));

  const spent = buildHero({ classId: 'Fighter', speciesId: 'Manusia' }).skills.map((x) => (x.usesMax > 0 ? { ...x, uses: 0 } : x));
  const second = (list) => list.find((x) => x.id === 'napas-kedua').uses;
  assert.deepEqual([second(restSkills(spent, false)), second(restSkills(spent, true))], [1, 2]);
});

test('aksi berisiko selalu mendapat dadu walau GM lupa', () => {
  const risk = (...turns) => findRiskyAction(turns.map(([sender, text]) => ({ sender, text })), chars);
  // Kejadian nyata: Didi mengalihkan Raka, Ara mengambil barang
  const raka = risk(
    ['K2', 'Ara dan didi masuk, didi berusaha untuk menyapa dan mengalihkan fokus raka sedangkan ara mengamati sekitar dan membawa apa saja setidaknya memberikan petunjuk'],
    ['K1', 'Didi masuk mendobrak pintuu sambil berteriak riang, "HAI RAKA, SOBAT LAMAKU" sambil mengeluarkan bau kentutnya dengan tujuan untuk mengalihkan perhatian raka.']
  );
  assert.deepEqual([raka.slot, raka.check, raka.mode], ['K2', 'Lincah (Tangan Ringan)', 'adv']);
  const req = parseRollRequestTag(riskyTag(raka), { chars });
  assert.equal(req.player, 'K2');
  assert.equal(req.dc, 10);
  assert.equal(req.mode, 'adv');

  assert.equal(risk(['K2', 'aku mengendap-ngendap ke belakang Raka']).check, 'Lincah (Menyelinap)');
  assert.equal(risk(['K1', 'Saat Ara mengalihkan Sari, aku mencopet kantongnya']).slot, 'K1');
  assert.equal(risk(['K1', 'Didi membobol gembok peti']).check, 'Lincah (Membobol gembok)');
  assert.equal(risk(['K2', 'Ara menilai apakah Raka berbohong']).check, 'Bijak (Membaca Niat)');
  assert.equal(risk(['K1', 'aku menawar harga ramuannya']).check, 'Pesona (Persuasi)');
});

test('aksi biasa tidak memunculkan dadu', () => {
  for (const text of [
    'kami berjalan ke Bengkel Jam Raka', 'aku menyapa Sari dan bertanya kabarnya', 'Ara melihat-lihat isi kedai',
    'aku mengambil ramuan dari tas dan meminumnya', 'aku curiga dengan kabut itu', 'kita masuk tanpa mencuri apa pun',
    'aku bilang "jangan mencuri ya"', 'aku menawarkan bantuan ke Pak Bagas', 'aku menyerang diam-diam dari belakang', 'kami membeli teh lalu istirahat',
  ]) assert.equal(findRiskyAction([{ sender: 'K1', text }], chars), null, text);
});

test('narasi GM yang meloloskan aksi diam-diam tanpa dadu terdeteksi', () => {
  const hit = narratedRisk('Raka kaget. Sementara Raka sibuk, Ara memiliki kesempatan emas untuk menyelinap tanpa suara ke sudut meja kerja.', chars);
  assert.equal(hit.slot, 'K2');
  assert.equal(narratedRisk('Kabut menyelinap di sela pintu. Ara tersenyum.', chars), null);
  assert.equal(narratedRisk('Ara dan Didi duduk di kedai. "Ada yang mencuri kristal!" kata Sari.', chars), null);
});

/** Naikkan karakter sampai `to` dengan pilihan pertama (atau pilihan yang diberikan per level). */
function levelTo(char, to, picks = {}) {
  let c = addXp(char, XP_FOR_LEVEL[to] - (Number(char.xp) || 0)).char;
  while (pendingLevel(c)) {
    const plan = levelUpPlan(c);
    const want = picks[plan.to] || {};
    const choiceId = want.choiceId || plan.choices[0].id;
    const extra = choiceId === 'asi-2' ? { stats: ['str'] } : choiceId === 'asi-11' ? { stats: ['str', 'con'] } : choiceId === 'keahlian-baru' ? { skillId: plan.profOptions[0].id } : choiceId === 'keahlian-ganda' ? { skillId: plan.expertiseOptions[0].id } : {};
    c = applyLevelUp(c, { choiceId, ...extra, ...want }).char;
  }
  return c;
}

test('EXP: ambang resmi, naik satu level per pilihan, tidak bisa lewat Lv 5', () => {
  assert.equal(levelForXp(299), 1);
  assert.equal(levelForXp(300), 2);
  assert.equal(levelForXp(6500), 5);
  assert.equal(levelForXp(99999), 5);
  const ready = addXp(k1Doc, 950).char;
  assert.equal(pendingLevel(ready), 2);
  assert.throws(() => applyLevelUp(ready, { choiceId: 'tidak-ada' }), /Pilih/);
  const lv2 = applyLevelUp(ready, { choiceId: 'gaya-bertahan' }).char;
  assert.equal(lv2.level, 2);
  assert.equal(lv2.ac, k1Doc.ac + 1);
  assert.equal(lv2.hpMax, k1Doc.hpMax + 8, 'Paladin: 6 + Tahan +2');
  assert.equal(pendingLevel(lv2), 3, 'EXP 950 sudah cukup untuk Lv 3');
  const maxed = levelTo(k1Doc, 5);
  assert.equal(maxed.level, 5);
  assert.equal(pendingLevel(addXp(maxed, 9999).char), null);
});

test('naik level Didi dan Ara: pilihan sendiri, bagian otomatis, dan Serangan Ekstra', () => {
  const didi = levelTo(k1Doc, 5, { 2: { choiceId: 'skill:hantaman-membara' }, 3: { choiceId: 'skill:tanda-penghakiman' }, 4: { choiceId: 'asi-2', stats: ['str'] } });
  assert.equal(didi.stats.str, 19);
  assert.ok(didi.skills.some((s) => s.id === 'hantaman-membara'));
  assert.ok(didi.skills.some((s) => s.id === 'tanda-penghakiman'));
  assert.ok(didi.traits.some((t) => t.id === 'serangan-ekstra'));
  assert.equal(didi.skills.find((s) => s.id === 'lay-on-hands').usesMax, 25);
  assert.equal(didi.skills.find((s) => s.id === 'divine-smite').usesMax, 4);
  assert.equal(attackBonus(didi, didi.skills.find((s) => s.id === 'longsword-sap')), 4 + 3, 'Kuat 19 (+4) + keahlian Lv 5 (+3)');

  const ara = levelTo(k2Doc, 5, { 2: { choiceId: 'skill:langkah-bayangan' }, 3: { choiceId: 'skill:tangan-cepat' }, 4: { choiceId: 'asi-11', stats: ['dex', 'con'] } });
  assert.equal(ara.skills.find((s) => s.id === 'sneak-attack').damage, '+3d6');
  assert.ok(ara.skills.some((s) => s.id === 'refleks-kilat'));
  assert.equal(ara.ac, k2Doc.ac + 1, 'Lincah 17 → 18 menaikkan AC zirah kulit');
  assert.equal(classifySkill(ara.skills.find((s) => s.id === 'langkah-bayangan')), 'teleport');
  // Kelas lain tetap punya pilihan di tiap level
  for (const cls of CLASSES) {
    const hero = { ...buildHero({ classId: cls.id, speciesId: 'Manusia' }), slot: 'K1', name: cls.id };
    const top = levelTo(hero, 5);
    assert.equal(top.level, 5, cls.id);
    assert.ok(top.hpMax > hero.hpMax, cls.id);
    for (const sk of top.skills) assert.notEqual(classifySkill(sk), undefined, `${cls.id} ${sk.id}`);
  }
});

test('pertarungan: Serangan Ekstra dua kali, Refleks Kilat setengah damage, Tangan Cepat memakai aksi bonus', () => {
  const didi = levelTo(k1Doc, 5);
  const s = fight([['golem-kerikil', 1]], { k1: didi });
  attack(s, 'K1', 'longsword-sap', 'm1', [2]);
  roll(s, 'K1');
  assert.equal(s.room.combat.turn.action, false);
  assert.equal(s.room.combat.turn.extra, 1);
  attack(s, 'K1', 'longsword-sap', 'm1', [2]);
  roll(s, 'K1');
  assert.equal(s.room.combat.turn.extra, 0);
  assert.throws(() => attack(s, 'K1', 'longsword-sap', 'm1', [2]), /Aksi giliran ini sudah terpakai/);

  const ara = levelTo(k2Doc, 5, { 3: { choiceId: 'skill:tangan-cepat' } });
  const potion = buildLembahSenjaItems().find((it) => /teh melati/i.test(it.name)) || { effect: 'Pulihkan 2d4+2 HP.' };
  assert.equal(itemIsBonus({ ...potion, effect: 'Pulihkan 2d4+2 HP.' }, ara), true);
  assert.equal(itemIsBonus({ ...potion, effect: 'Pulihkan 2d4+2 HP.' }, k2Doc), false);

  const t = fight([['golem-kerikil', 1]], { k2: ara, pos: { K2: 'M4', K1: 'B2' } });
  takeAction(t, 'K1', { type: 'end' });
  takeAction(t, 'K2', { type: 'end' });
  t.die = fixedDie(19, 6, 19, 6);
  // Giliran golem: kalau ia memukul Ara, Refleks Kilat memotong damage-nya
  for (let i = 0; i < 3 && t.room.combat.phase !== 'turn'; i++) if (requestFor(t.room, 'K2')) roll(t, 'K2');
  if (/Tinju Batu ke Shadow of Rongawi .*kena/.test(texts(t))) assert.match(texts(t), /Refleks Kilat/);
});

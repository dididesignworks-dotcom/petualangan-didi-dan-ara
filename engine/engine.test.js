import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildLembahSenjaCharacters,
  buildLembahSenjaItems,
  buildLembahSenjaMonsters,
  buildLembahSenjaWorldPatch,
  upgradeRoomContent,
} from '../campaigns/lembahSenja.js';
import { monsterProfile } from './bestiary.js';
import { beginFreeAction, endFreeAction, newState, pacify, requestFor, resolveCombatRoll, startCombat, takeAction } from './combat.js';
import { rollDice } from './dice.js';
import { cellName, distance, flood, hasSight, moveOptions, pathTo, rangeCheck, teleportCells } from './grid.js';
import { parseDice } from './notation.js';
import { parseRollRequestTag, stripRollProse } from './rollRequest.js';
import { persuasionDc, persuasionGoal } from './persuasion.js';
import { attackBonus, attackSkills, classifySkill, skillRule, speedCells } from './skills.js';
import { terrainFor } from './terrain.js';

const { k1Doc, k2Doc } = buildLembahSenjaCharacters('room', 'owner', 'now');
const chars = [k1Doc, k2Doc];

/** Dadu palsu: keluarkan angka sesuai urutan, lalu 1 bila habis. */
const fixedDie = (...values) => () => values.shift() ?? 1;
const world = buildLembahSenjaWorldPatch();
const cell = (name) => ({ x: name.charCodeAt(0) - 65, y: Number(name.slice(1)) - 1 });

/** Pertarungan di Ruang Gema (lantai terbuka) dengan posisi & urutan yang pasti: K1, K2, lalu musuh. */
function fight(monsterIds, { pos = {}, room = {} } = {}) {
  const monsters = buildLembahSenjaMonsters();
  const base = { ...world, monsters, items: buildLembahSenjaItems(), partyLocationId: 'tambang-kristal', partySpotName: 'Ruang Gema', combat: null, ...room };
  const s = newState(base, { K1: k1Doc, K2: k2Doc }, fixedDie(), 1000);
  startCombat(s, monsterIds.map(([id, count]) => ({ monster: monsters.find((m) => m.id === id), count })));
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
    const floor = rows.flatMap((r, y) => [...r].map((t, x) => ({ t, x, y }))).filter((c) => c.t === '.');
    assert.equal(flood(loc.id, floor[0]).size, floor.length, `${loc.id} punya kotak terisolasi`);
  }
});

test('dinding menghalangi jalan dan pandangan; air hanya menghalangi jalan', () => {
  const d = (loc, a, b) => flood(loc, cell(a)).get(cell(b).y * 16 + cell(b).x).cost;
  assert.equal(hasSight('desa-pajar', cell('G5'), cell('J5')), true, 'air mancur tidak menutup pandangan');
  const around = pathTo(flood('desa-pajar', cell('G5')), cell('K5'));
  assert.ok(around.every((c) => terrainFor('desa-pajar').rows[c.y][c.x] === '.'), 'harus memutari air mancur');
  assert.equal(hasSight('taman-kaca', cell('C3'), cell('B3')), false, 'pagar mawar menutup pandangan');
  assert.ok(d('taman-kaca', 'B3', 'C3') > 1);
});

test('pertarungan dimulai: semua di lantai, musuh tidak menempel', () => {
  for (const loc of world.locations) {
    for (const spot of loc.spots) {
      const monsters = buildLembahSenjaMonsters();
      const s = newState({ ...world, monsters, partyLocationId: loc.id, partySpotName: spot.name }, { K1: k1Doc, K2: k2Doc });
      startCombat(s, [{ monster: monsters[1], count: 1 }, { monster: monsters[5], count: 2 }]);
      const cells = Object.entries(s.room.combat.pos);
      assert.equal(new Set(cells.map(([, c]) => cellName(c))).size, 5);
      assert.ok(cells.every(([, c]) => terrainFor(loc.id).rows[c.y][c.x] === '.'), `${loc.id}/${spot.name}`);
      assert.ok(distance(s.room.combat.pos.K1, s.room.combat.pos.m1) >= 2);
    }
  }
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
  s.die = fixedDie(19, 3);
  takeAction(s, 'K1', { type: 'move', ...cell('M4') });
  assert.equal(s.chars.K1.hp, 12, 'masih di sebelah musuh');
  takeAction(s, 'K1', { type: 'move', ...cell('L5') });
  assert.equal(s.chars.K1.hp, 8);
  assert.match(texts(s), /mendapat kesempatan/);
  const t = fight([['golem-kerikil', 1]]);
  takeAction(t, 'K1', { type: 'disengage' });
  takeAction(t, 'K1', { type: 'move', ...cell('L5') });
  assert.equal(t.chars.K1.hp, 12);
});

test('serang: D20, damage, HP berkurang; sesudahnya masih bisa bergerak tapi tidak menyerang lagi', () => {
  const s = fight([['golem-kerikil', 1]]);
  attack(s, 'K1', 'longsword-sap', 'm1', [10, 4, 2]);
  assert.equal(requestFor(s.room, 'K1').notation, '1d20+5');
  assert.throws(() => takeAction(s, 'K1', { type: 'dodge' }), /lemparan dadu/);
  assert.equal(roll(s, 'K1').outcome, 'Kena!');
  assert.deepEqual(requestFor(s.room, 'K1').riders.map((r) => [r.id, r.cost]), [['divine-smite', 'bonus']]);
  roll(s, 'K1'); // Serangan Buas: 4 vs 2, ambil 4 -> 7
  assert.equal(s.room.combat.foes[0].hp, 11);
  assert.deepEqual([s.fx[0].key, s.fx[0].kind, s.fx[0].amount], ['m1', 'damage', 7]);
  assert.deepEqual([s.room.combat.phase, s.room.combat.turn.action, s.room.combat.turn.bonus], ['turn', false, true]);
  assert.throws(() => takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm1' }), /Aksi giliran ini/);
});

test('jarak serang: pedang butuh sebelah, busur jauh, terlalu dekat Disadvantage', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K1: 'E5', K2: 'L4' } });
  assert.throws(() => takeAction(s, 'K1', { type: 'attack', skillId: 'longsword-sap', targetKey: 'm1' }), /terlalu jauh \(9 kotak\)/);
  takeAction(s, 'K1', { type: 'attack', skillId: 'javelin-slow', targetKey: 'm1' });
  assert.equal(requestFor(s.room, 'K1').mode, 'dis', 'lembing di atas 6 kotak');
  const t = fight([['golem-kerikil', 1]], { pos: { K2: 'N4' } });
  takeAction(t, 'K1', { type: 'end' });
  takeAction(t, 'K2', { type: 'attack', skillId: 'shortbow-shadow', targetKey: 'm1' });
  assert.equal(requestFor(t.room, 'K2').mode, 'dis');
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

test('Ara: Serangan Diam-Diam, Terkecoh, dan tusukan tangan kiri', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K2: 'N4' } });
  takeAction(s, 'K1', { type: 'end' });
  assert.throws(() => takeAction(s, 'K2', { type: 'offhand', targetKey: 'm1' }), /belum tersedia/);
  attack(s, 'K2', 'shortsword-vex', 'm1', [12, 1, 1]);
  roll(s, 'K2');
  assert.equal(requestFor(s.room, 'K2').notation, '2d6+3', 'rekan di sebelah target');
  roll(s, 'K2');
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

test('monster memakai skill: pemain melempar dadu bertahan sendiri', () => {
  const s = fight([['golem-kerikil', 1]], { pos: { K1: 'M5', K2: 'N4' } });
  takeAction(s, 'K1', { type: 'end' });
  s.die = fixedDie(10, 1, 6); // pakai skill, pilih Hentakan Tanah, damage 6
  takeAction(s, 'K2', { type: 'end' });
  assert.equal(s.room.combat.phase, 'save');
  assert.deepEqual(['K1', 'K2'].map((k) => requestFor(s.room, k).notation), ['1d20', '1d20+5'], 'Rogue terlatih Lincah');
  s.die = fixedDie(2);
  assert.equal(roll(s, 'K1').outcome, 'Gagal');
  assert.equal(s.room.combat.phase, 'save', 'menunggu pemain kedua');
  s.die = fixedDie(15);
  roll(s, 'K2');
  assert.deepEqual([s.chars.K1.hp, s.chars.K2.hp], [6, 6], 'gagal penuh, berhasil setengah');
  assert.deepEqual([s.room.combat.phase, s.room.activeTurn, s.room.combat.round], ['turn', 'K1', 2]);
  assert.equal(s.room.combat.foes[0].cooldowns.hentak, 3);
});

test('monster mendekat lewat jalur yang bisa dilalui dan tidak menembus pemain', () => {
  const s = fight([['serigala-kabut', 1]], { pos: { K1: 'E5', K2: 'F5', m1: 'N5' } });
  takeAction(s, 'K1', { type: 'end' });
  s.die = fixedDie(99);
  takeAction(s, 'K2', { type: 'end' });
  assert.equal(distance(s.room.combat.pos.m1, s.room.combat.pos.K2), 1);
});

test('tiap monster punya stat, kecepatan, dan minimal dua skill', () => {
  for (const m of [...buildLembahSenjaMonsters(), { id: 'm-buatan', name: 'Naga Kabut', hpMax: 30, attack: '1d20+4', damage: '1d6+2' }]) {
    const p = monsterProfile(m);
    assert.equal(Object.keys(p.stats).length, 6);
    assert.ok(p.speed > 0 && p.skills.length >= 2 && p.persuasion.dc >= 10, m.name);
    assert.equal(p.skills[0].damage, m.damage);
    assert.ok(p.skills.every((sk) => sk.name && sk.desc && (sk.type === 'save' ? sk.dc : Number.isFinite(sk.hit))));
  }
});

test('membujuk: tujuan terbaca dari ucapan, DC mengikuti cerita', () => {
  assert.equal(persuasionGoal('Ayo berkawan, ikut kami ke desa'), 'kawan');
  assert.equal(persuasionGoal('Kami tidak ingin bertarung, mari berdamai'), 'damai');
  assert.equal(persuasionGoal('Aku gertak supaya dia kabur'), 'kabur');
  assert.equal(persuasionGoal('Aku melempar pasir ke matanya'), null);
  const p = monsterProfile({ id: 'serigala-kabut' });
  const fresh = persuasionDc(p, { hp: 12, hpMax: 12 }, 'Mari berdamai');
  assert.ok(persuasionDc(p, { hp: 12, hpMax: 12 }, 'Ini kue untukmu, mari berdamai') < fresh, 'memberi yang disukai lebih mudah');
  assert.ok(persuasionDc(p, { hp: 5, hpMax: 12, refused: 1 }, 'Mari berdamai') > fresh, 'sudah dilukai lebih sulit');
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
  takeAction(s, 'K2', { type: 'end' });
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

test('pingsan, dibangunkan, dan kalah tanpa kematian', () => {
  const s = fight([['golem-kerikil', 1]]);
  s.chars.K2.hp = 0;
  s.die = fixedDie(15);
  takeAction(s, 'K1', { type: 'revive' });
  assert.equal(roll(s, 'K1').outcome, 'Berhasil');
  assert.equal(s.chars.K2.hp, 1);
  s.chars.K1.hp = 1;
  s.die = (sides) => ({ 20: 19, 100: 99 })[sides] || 1;
  takeAction(s, 'K1', { type: 'end' });
  takeAction(s, 'K2', { type: 'end' });
  assert.equal(s.chars.K1.status, 'Pingsan/Kelelahan');
  assert.equal(s.room.activeTurn, 'K2');
  takeAction(s, 'K2', { type: 'end' });
  assert.equal(s.ended, 'defeat');
  assert.deepEqual([s.chars.K1.hp, s.chars.K2.hp], [1, 1]);
});

test('pertarungan acak di semua peta selalu berakhir dan posisinya selalu sah', () => {
  const tally = { victory: 0, defeat: 0 };
  for (let i = 0; i < 250; i++) {
    const loc = world.locations[i % world.locations.length];
    const monsters = buildLembahSenjaMonsters();
    const s = newState({ ...world, monsters, items: buildLembahSenjaItems(), partyLocationId: loc.id, partySpotName: loc.spots[i % 4].name }, { K1: k1Doc, K2: k2Doc });
    startCombat(s, [{ monster: monsters[i % 7], count: 1 + (i % 2) }]);
    let steps = 0;
    while (!s.ended && steps++ < 1500) {
      const slot = ['K1', 'K2'].find((x) => requestFor(s.room, x));
      const { combat } = s.room;
      if (slot) {
        roll(s, slot);
        continue;
      }
      const cur = combat.order[combat.turnIndex].key;
      const foe = combat.foes.filter((f) => f.hp > 0).sort((a, b) => distance(combat.pos[cur], combat.pos[a.key]) - distance(combat.pos[cur], combat.pos[b.key]))[0];
      const sk = attackSkills(s.chars[cur]).find((x) => x.uses !== 0 && combat.turn.action && canReach(combat, cur, foe.key, x));
      if (sk) takeAction(s, cur, { type: 'attack', skillId: sk.id, targetKey: foe.key });
      else {
        const { reach, cells } = moveOptions(combat, cur, combat.turn.move);
        const near = cells.sort((a, b) => distance(a, combat.pos[foe.key]) - distance(b, combat.pos[foe.key]))[0];
        if (combat.turn.action && near && distance(near, combat.pos[foe.key]) < distance(combat.pos[cur], combat.pos[foe.key])) {
          assert.ok(pathTo(reach, near).length - 1 <= combat.turn.move);
          takeAction(s, cur, { type: 'move', x: near.x, y: near.y });
        } else takeAction(s, cur, { type: 'end' });
      }
      const spots = Object.values(s.room.combat.pos).map(cellName);
      assert.equal(new Set(spots).size, spots.length, 'dua petarung di kotak yang sama');
      assert.ok(Object.values(s.room.combat.pos).every((c) => terrainFor(loc.id).rows[c.y][c.x] === '.'));
      assert.ok(s.room.combat.foes.every((f) => f.hp >= 0) && s.chars.K1.hp >= 0 && s.chars.K2.hp >= 0);
      assert.doesNotThrow(() => JSON.stringify(s.room.combat));
    }
    assert.ok(s.ended, `pertarungan ${i} di ${loc.id} tidak selesai: ${JSON.stringify(Object.entries(s.room.combat.pos).map(([k, c]) => k + cellName(c)))} ${s.messages.slice(-6).map((m) => m.text).join(' | ')}`);
    tally[s.ended]++;
  }
  assert.ok(tally.victory > tally.defeat, `terlalu sulit: ${JSON.stringify(tally)}`);
  if (process.env.SHOW) console.log(tally);
});

function canReach(combat, from, to, sk) {
  return rangeCheck(combat, from, to, skillRule(sk)).ok;
}

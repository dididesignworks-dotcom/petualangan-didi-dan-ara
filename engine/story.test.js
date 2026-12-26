import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as abu from '../campaigns/abuMerapi.js';
import { monsterProfile } from './bestiary.js';
import { flood, isWalkable } from './grid.js';
import { terrainFor } from './terrain.js';
import { isGuardian } from './combat.js';
import { applyItemChanges, bagOf } from './items.js';
import { vetItemChanges } from './loot.js';
import { advanceStory, allowedLocations, currentBeat, newStory, rememberNpc, storyPrompt, storyProgress } from './story.js';

const chapters = abu.buildChapters();
const give = (items, changes, locationId) => {
  const { allowed, refused } = vetItemChanges(items, changes, { locationId });
  return { items: applyItemChanges(items, allowed).items, refused };
};

test('isi Abu Merapi saling cocok: monster, barang, lokasi, quest', () => {
  const monsters = abu.buildMonsters().map((m) => m.id);
  const items = abu.buildItems();
  const locs = abu.buildLocations().map((l) => l.id);
  const quests = abu.buildQuests().map((q) => q.id);
  assert.equal(chapters.length, 4);
  const ids = new Set();
  for (const ch of chapters) {
    for (const l of ch.locations) assert.ok(locs.includes(l), l);
    assert.ok(ch.locations.includes(ch.start.locationId));
    assert.ok(ch.beats.some((b) => b.boss), `bab ${ch.num} punya bos`);
    for (const b of ch.beats) {
      assert.ok(!ids.has(b.id), `id adegan ganda ${b.id}`);
      ids.add(b.id);
      if (b.done.defeat) assert.ok(monsters.includes(b.done.defeat), b.done.defeat);
      for (const n of [b.done.item, ...(b.needs || [])].filter(Boolean)) assert.ok(items.some((i) => i.name === n), n);
      if (b.done.at) assert.ok(ch.locations.includes(b.done.at));
      if (b.quest) assert.ok(quests.includes(b.quest));
    }
  }
  for (const id of Object.keys(abu.QUEST_BEATS)) assert.ok(ids.has(id), id);
  for (const it of items) assert.ok(locs.includes(it.foundAt), it.name);
  // Semua monster punya profil sendiri, bukan profil umum
  for (const m of abu.buildMonsters()) assert.ok(monsterProfile(m).skills.length >= 2, m.id);
  // EXP adegan + monster cukup untuk mencapai Lv 5 (6500) dari Lv 2 (300)
  const beatXp = chapters.flatMap((c) => c.beats.filter((b) => !b.optional)).reduce((s, b) => s + b.xp, 0);
  const monsterXp = abu.buildMonsters().reduce((s, m) => s + m.xp, 0);
  assert.ok(300 + beatXp + monsterXp * 2 >= 6500, `EXP total ${300 + beatXp + monsterXp * 2}`);
});

test('penjaga tidak bisa dibujuk, begal bisa', () => {
  assert.equal(monsterProfile({ id: 'harimau-bara' }).guardian, true);
  assert.equal(monsterProfile({ id: 'harimau-bara' }).flees, false);
  assert.equal(monsterProfile({ id: 'begal-gunung' }).guardian, false);
  assert.equal(monsterProfile({ id: 'begal-gunung' }).negotiable, true);
  // Monster buatan sendiri bisa ditandai penjaga lewat data room
  const room = { monsters: [{ id: 'naga-kecil', name: 'Naga Kecil', guardian: true, hpMax: 20 }] };
  assert.equal(isGuardian({ room }, { monsterId: 'naga-kecil', hpMax: 20 }), true);
  assert.equal(isGuardian({ room }, { monsterId: 'begal-gunung', hpMax: 16 }), false);
});

test('barang kunci hanya satu dan hanya di lokasinya', () => {
  let items = abu.buildItems();
  // Di lokasi yang salah: ditolak
  let out = give(items, [{ slot: 'K1', name: 'Segel Abu', qty: 1 }], 'kota-arga');
  assert.equal(out.refused.length, 1);
  assert.match(out.refused[0].why, /tidak ada di sini/);
  // Di lokasinya: dapat
  out = give(items, [{ slot: 'K1', name: 'Segel Abu', qty: 1 }], 'hutan-belerang');
  items = out.items;
  assert.equal(bagOf(items, 'K1').filter((i) => i.name === 'Segel Abu').length, 1);
  // Kedua kali, oleh siapa pun: ditolak
  out = give(items, [{ slot: 'K2', name: 'Segel Abu', qty: 1 }, { slot: 'K1', name: 'segel abu', qty: 2 }], 'hutan-belerang');
  assert.equal(out.refused.length, 2);
  assert.equal(bagOf(out.items, 'K2').filter((i) => /segel/i.test(i.name)).length, 0);
  assert.equal(bagOf(out.items, 'K1').find((i) => i.name === 'Segel Abu').qty, 1);
});

test('stok ramuan per lokasi terbatas, koin dibatasi, barang karangan GM maksimal satu', () => {
  let items = abu.buildItems();
  let out = give(items, [{ slot: 'K1', name: 'Jamu Pemulih', qty: 3 }], 'kota-arga');
  items = out.items;
  assert.equal(bagOf(items, 'K1').find((i) => i.name === 'Jamu Pemulih').qty, 3);
  out = give(items, [{ slot: 'K2', name: 'Jamu Pemulih', qty: 3 }], 'kota-arga');
  items = out.items;
  // Stok Kota Arga cuma 4
  assert.equal(bagOf(items, 'K2').find((i) => i.name === 'Jamu Pemulih').qty, 1);
  out = give(items, [{ slot: 'K2', name: 'Jamu Pemulih', qty: 1 }], 'kota-arga');
  assert.equal(out.refused.length, 1);
  // Desa Tumang punya stok sendiri
  out = give(items, [{ slot: 'K2', name: 'Jamu Pemulih', qty: 2 }], 'desa-tumang');
  assert.equal(out.refused.length, 0);
  // Koin dan barang karangan GM
  const v = vetItemChanges(items, [
    { slot: 'K1', name: 'Koin Emas', qty: 40 },
    { slot: 'K1', name: 'Batu Aneh', qty: 3 },
    { slot: 'K1', name: 'Bulu Gagak', qty: 1 },
    { slot: 'K1', name: 'Jamu Pemulih', qty: -1 },
  ], { locationId: 'kota-arga' });
  assert.deepEqual(v.allowed.map((c) => [c.name, c.qty]), [['Koin Emas', 5], ['Batu Aneh', 1], ['Jamu Pemulih', -1]]);
  assert.equal(v.refused.length, 2);
});

test('cerita maju per adegan, tidak bisa melompat bab, dan tamat', () => {
  let s = newStory('abu-merapi', 1);
  assert.equal(currentBeat(chapters, s).id, 'tiba-di-arga');
  assert.deepEqual(allowedLocations(chapters, s), ['kota-arga']);
  // Adegan bab II belum bisa terjadi
  let r = advanceStory(chapters, s, { gm: ['mata-air-panas'], defeated: ['harimau-bara'], at: 'hutan-belerang' });
  assert.equal(r.completed.length, 0);
  r = advanceStory(chapters, s, { gm: ['tiba-di-arga', 'menghadap-ratu'] });
  s = r.story;
  assert.deepEqual(r.completed.map((b) => b.id), ['tiba-di-arga', 'menghadap-ratu']);
  assert.equal(currentBeat(chapters, s).id, 'jejak-pasar');
  // Pemain lewat saluran Lintang, langsung mengalahkan Mandor lalu menemukan surat: bab I selesai
  s = advanceStory(chapters, s, { defeated: ['mandor-gerah'] }).story;
  r = advanceStory(chapters, s, { items: ['Surat Bersegel Lidah Api'] });
  s = r.story;
  assert.equal(r.chapterDone.num, 'I');
  assert.equal(s.chapterIndex, 1);
  assert.ok(s.skipped.includes('jejak-pasar') && s.skipped.includes('kunci-gudang'));
  assert.deepEqual(allowedLocations(chapters, s), ['kota-arga', 'hutan-belerang']);
  assert.match(storyPrompt(chapters, s), /BAB II DARI 4/);
  // Keris butuh bijih dulu
  s = { ...s, chapterIndex: 2, beatsDone: [...s.beatsDone] };
  r = advanceStory(chapters, s, { items: ['Keris Penenang Naga'] });
  assert.equal(r.completed.length, 0);
  // Ritual akhir butuh keempat pusaka
  s = { ...s, chapterIndex: 3 };
  r = advanceStory(chapters, s, { gm: ['ritual-penidur'], items: ['Segel Abu', 'Segel Obsidian'] });
  assert.equal(r.finished, false);
  r = advanceStory(chapters, s, { gm: ['ritual-penidur'], items: ['Segel Abu', 'Segel Obsidian', 'Bara Pusaka', 'Keris Penenang Naga'] });
  assert.equal(r.finished, true);
  assert.match(storyPrompt(chapters, r.story), /SUDAH TAMAT/);
  assert.ok(storyProgress(chapters, r.story) > 0);
});

test('ingatan NPC tersimpan ringkas dan masuk prompt', () => {
  let s = newStory('abu-merapi');
  for (let i = 0; i < 9; i++) s = rememberNpc(s, 'Nyai Sekar', `catatan ${i}`);
  s = rememberNpc(s, 'Nyai Sekar', 'catatan 8');
  assert.equal(s.npcMemory['Nyai Sekar'].length, 6);
  assert.equal(s.npcMemory['Nyai Sekar'].at(-1), 'catatan 8');
  assert.match(storyPrompt(chapters, s), /Nyai Sekar: catatan 3/);
});

import { applyStoryTurn, parseStoryTags, stripStoryTags } from '../campaigns/storyTurn.js';
import { parseRollRequestTag } from './rollRequest.js';

const sheet = (slot, name) => ({ slot, name, level: 2, xp: 300, className: slot === 'K1' ? 'Paladin' : 'Rogue', stats: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 14 }, hp: 12, hpMax: 12, skills: [] });
const storyRoom = () => {
  const patch = abu.buildWorldPatch();
  return { ...patch, items: abu.buildItems(), story: newStory('abu-merapi', 1) };
};
const turn = (state, t) =>
  applyStoryTurn(state, {
    itemChanges: [],
    defeated: [],
    calmed: [],
    locationId: state.room.partyLocationId,
    applyQuests: (quests, a) => quests.map((q) => (a.unlocks.includes(q.id) ? { ...q, unlocked: true } : a.dones.includes(q.id) ? { ...q, status: 'done' } : q)),
    ...t,
  });

test('langkah cerita server: EXP, quest, bab berikutnya, dan barang kunci sekali saja', () => {
  const state = { room: storyRoom(), chars: { K1: sheet('K1', 'Didi'), K2: sheet('K2', 'Ara') }, now: 5 };
  let out = turn(state, { gmText: 'Ratu menyerahkan tugas. [ADEGAN: tiba-di-arga] [ADEGAN: menghadap-ratu] [INGAT: Ratu Kencana | berjanji membawa pulang Bara Pusaka]' });
  assert.equal(state.room.quests.find((q) => q.id === 'q-bara').unlocked, true);
  assert.equal(state.chars.K1.xp, 300 + 125);
  assert.deepEqual(state.room.story.npcMemory['Ratu Kencana'], ['berjanji membawa pulang Bara Pusaka']);
  out = turn(state, { defeated: [{ id: 'mandor-gerah', name: 'Mandor Gerah', count: 1 }] });
  assert.ok(out.lines.some((l) => /Mandor Gerah/.test(l)));
  assert.equal(state.chars.K2.xp, 300 + 125 + 300 + 150);
  out = turn(state, { itemChanges: [{ slot: 'K1', name: 'Surat Bersegel Lidah Api', qty: 1 }], locationId: 'kota-arga' });
  assert.equal(out.chapterDone.num, 'I');
  assert.equal(state.room.chapter, 2);
  assert.equal(state.room.chapterTitle, 'Jalur Belerang');
  assert.ok(out.lines.some((l) => /Didi siap naik ke Lv 3/.test(l)));
  // GM mencoba memberi surat itu lagi: ditolak
  out = turn(state, { itemChanges: [{ slot: 'K2', name: 'Surat Bersegel Lidah Api', qty: 1 }], locationId: 'kota-arga' });
  assert.equal(out.refused.length, 1);
  assert.equal(bagOf(state.room.items, 'K2').some((i) => /Surat/.test(i.name)), false);
});

test('tag cerita dibaca dan dibuang dari narasi; EXP tag dibatasi', () => {
  const t = parseStoryTags('Bagus! [EXP: SEMUA | 500 | teka-teki] [EXP: K1 | 20] [ADEGAN: Ki-Sarpa]');
  assert.deepEqual(t.exp, [{ who: 'SEMUA', amount: 50, why: 'teka-teki' }]);
  assert.deepEqual(t.beats, ['ki-sarpa']);
  assert.equal(stripStoryTags('Halo [ADEGAN: x] [INGAT: A | b] [EXP: K1 | 5]').trim(), 'Halo');
});

test('tag dadu rusak tetap terbaca dan DC bawaan mengikuti tingkat kesulitan', () => {
  const chars = [sheet('K1', 'Didi'), { ...sheet('K2', 'Ara'), stats: { dex: 17, int: 12 } }];
  const r = parseRollRequestTag('[MINTA_ROLL: untuk K2 — 10 normal]', { chars, actionText: 'memeriksa permata itu' });
  assert.equal(r.player, 'K2');
  assert.equal(r.skillId, 'investigasi');
  assert.equal(r.dc, 10);
  assert.equal(parseRollRequestTag('[MINTA_ROLL: K1 | Kuat (Atletik) | 1d20 | ? | normal | dorong]', { chars, defaultDc: 15 }).dc, 15);
});

test('peta tarung Abu Merapi: 16×9, lantai tersambung', () => {
  for (const loc of abu.buildLocations()) {
    const { rows } = terrainFor(loc.id);
    assert.notEqual(rows[0], '................', `${loc.id} belum punya peta`);
    const floor = rows.flatMap((r, y) => [...r].map((t, x) => ({ t, x, y }))).filter((c) => isWalkable(loc.id, c));
    assert.equal(flood(loc.id, floor[0]).size, floor.length, `${loc.id} punya kotak terisolasi`);
  }
});

import * as demo from '../campaigns/demoSolo.js';
import { CAMPAIGNS } from '../campaigns/index.js';

test('demo solo: isi cocok, peta ada, dan main sampai tamat dengan satu pahlawan', () => {
  assert.ok(CAMPAIGNS['demo-solo']);
  const chs = demo.buildChapters();
  const monsters = demo.buildMonsters().map((m) => m.id);
  const items = demo.buildItems();
  for (const ch of chs) for (const b of ch.beats) {
    if (b.done.defeat) assert.ok(monsters.includes(b.done.defeat), b.done.defeat);
    for (const n of [b.done.item, ...(b.needs || [])].filter(Boolean)) assert.ok(items.some((i) => i.name === n), n);
  }
  for (const m of demo.buildMonsters()) assert.ok(monsterProfile(m).skills.length >= 2, m.id);
  assert.equal(monsterProfile(demo.buildMonsters().find((m) => m.id === 'golem-kerikil')).guardian, true);
  for (const l of demo.buildLocations()) assert.notEqual(terrainFor(l.id).rows[0], '................');
  assert.equal(demo.buildNpcs().length, 3);

  const room = { ...demo.buildWorldPatch(), items: demo.buildItems(), story: newStory('demo-solo', 1) };
  const state = { room, chars: { K1: { ...sheet('K1', 'Didi'), level: 1, xp: 0 } }, now: 9 };
  const step = (t) => turn(state, t);
  step({ gmText: '[ADEGAN: kedai-sari] [ITEM: K2 | +1 Kue Bulan Madu]', itemChanges: [{ slot: 'K2', name: 'Kue Bulan Madu', qty: 1 }] });
  assert.equal(bagOf(room.items, 'K1').find((i) => i.name === 'Kue Bulan Madu').qty, 1);
  step({ gmText: '[ADEGAN: menara-kirana]' });
  step({ itemChanges: [{ slot: 'K1', name: 'Cincin Gerbang Danau', qty: 1 }] });
  const out = step({ calmed: ['serigala-kabut'] });
  assert.equal(out.chapterDone.num, 'I');
  assert.equal(state.chars.K1.xp, 300);
  assert.ok(out.lines.some((l) => /siap naik ke Lv 2/.test(l)));
  step({ locationId: 'hutan-kunang' });
  step({ gmText: '[ADEGAN: nila]', locationId: 'hutan-kunang' });
  step({ defeated: [{ id: 'golem-kerikil', name: 'Golem Kerikil', count: 1 }], locationId: 'hutan-kunang' });
  step({ itemChanges: [{ slot: 'K1', name: 'Lonceng Perak Danau', qty: 1 }], locationId: 'hutan-kunang' });
  const end = step({ gmText: 'Lonceng berdenting. [ADEGAN: bunyikan]', locationId: 'hutan-kunang' });
  assert.equal(end.finished, true);
  assert.equal(room.story.finished, true);
  assert.equal(room.quests.find((q) => q.id === 'q-kabut').status, 'done');
});

import { HERO_PRESETS } from '../campaigns/heroPresets.js';
import { skillRule } from './skills.js';

test('preset Nimbus: Wizard Lv 3 sesuai lembar, semua skill dikenal engine', () => {
  const { char, items } = HERO_PRESETS.nimbus.build('r', 'u', 'now');
  assert.equal(char.level, 3);
  assert.equal(char.hpMax, 17);
  assert.equal(char.ac, 12);
  assert.equal(char.stats.int, 18);
  for (const s of char.skills) assert.ok(skillRule(s), s.id);
  assert.ok(items.every((i) => i.equippedBy === 'K1'));
});

import { buildPresetFor } from '../campaigns/heroPresets.js';
import { nextSlot, parseSlot, slotsOf } from './slots.js';
import { giveItem, parseItemChanges } from './items.js';
import { findRiskyAction } from './riskyAction.js';
import { newState, requestFor, resolveCombatRoll, startCombat, takeAction } from './combat.js';

test('slot pemain: solo, berdua, dan demo tiga pemain', () => {
  assert.deepEqual(slotsOf({ solo: true }), ['K1']);
  assert.deepEqual(slotsOf({}), ['K1', 'K2']);
  assert.deepEqual(slotsOf({ slots: ['K1', 'K2', 'K3'] }), ['K1', 'K2', 'K3']);
  assert.equal(nextSlot({ slots: ['K1', 'K2', 'K3'] }, 'K3'), 'K1');
  assert.equal(nextSlot({ solo: true }, 'K1'), 'K1');
  assert.equal(parseSlot('k3'), 'K3');
  assert.equal(parseSlot('K9'), 'K1');
});

test('demo bersama: musuh makin kuat dan banyak sesuai jumlah pemain', () => {
  const one = demo.buildWorldPatch(1);
  const three = demo.buildWorldPatch(3);
  assert.equal(one.solo, true);
  assert.deepEqual(one.slots, ['K1']);
  assert.equal(three.solo, false);
  assert.deepEqual(three.slots, ['K1', 'K2', 'K3']);
  assert.equal(three.anyoneSends, true);
  const golem = (p) => p.monsters.find((m) => m.id === 'golem-kerikil');
  const wolf = (p) => p.monsters.find((m) => m.id === 'serigala-kabut');
  assert.equal(golem(one).hpMax, 42);
  assert.ok(golem(three).hpMax > 90);
  assert.equal(golem(three).attack, '1d20+7');
  assert.equal(wolf(demo.buildWorldPatch(2)).damage, '1d6+3');
  assert.ok(wolf(three).hpMax > wolf(one).hpMax);
  assert.equal(demo.clampPlayers(7), 3);
});

test('demo bersama: pahlawan untuk K2/K3, barang, EXP, dan dadu untuk K3', () => {
  const nimbus = buildPresetFor('nimbus', 'K3', 'r', 'u', 'now');
  assert.equal(nimbus.char.slot, 'K3');
  assert.ok(nimbus.items.every((i) => i.equippedBy === 'K3'));
  const ara = buildPresetFor('ara', 'K2', 'r', 'u', 'now');
  const diduw = buildPresetFor('diduw', 'K1', 'r', 'u', 'now');
  const items = [...diduw.items, ...ara.items, ...nimbus.items];
  const given = giveItem(items, 'K3', 'nimbus-minyak', 2, 'K2');
  assert.equal(given.to, 'K2');
  assert.equal(bagOf(given.items, 'K2').find((i) => i.name === 'Botol Minyak').qty, 2);
  assert.deepEqual(parseItemChanges('[ITEM: K3 | +1 Kue Bulan Madu]', 'K1').map((c) => c.slot), ['K3']);
  const chars = [diduw.char, ara.char, nimbus.char];
  assert.equal(parseRollRequestTag('[MINTA_ROLL: K3 | Pintar (Investigasi) | 1d20 | 15 | normal | membaca rune]', { chars }).player, 'K3');
  assert.equal(findRiskyAction([{ sender: 'K3', text: 'aku mengendap-endap ke belakang golem' }], chars)?.slot, 'K3');

  const room = { ...demo.buildWorldPatch(3), items: demo.buildItems(), story: newStory('demo-solo', 1) };
  const state = { room, chars: { K1: { ...diduw.char }, K2: { ...ara.char }, K3: { ...nimbus.char } }, now: 9 };
  turn(state, { gmText: 'Ide bagus! [EXP: SEMUA | 20 | ide cerdas] [ADEGAN: kedai-sari]' });
  assert.ok(state.chars.K3.xp > 900);
  turn(state, { itemChanges: [{ slot: 'K3', name: 'Kue Bulan Madu', qty: 1 }] });
  assert.equal(bagOf(room.items, 'K3').find((i) => i.name === 'Kue Bulan Madu')?.qty, 1);
});

test('demo bersama: tiga pahlawan bertarung, menyembuhkan rekan K3, dan membantu', () => {
  const diduw = buildPresetFor('diduw', 'K1', 'r', 'u', 'now');
  const ara = buildPresetFor('ara', 'K2', 'r', 'u', 'now');
  const nimbus = buildPresetFor('nimbus', 'K3', 'r', 'u', 'now');
  const patch = demo.buildWorldPatch(3);
  const base = { ...patch, items: [...diduw.items, ...ara.items, ...nimbus.items, ...demo.buildItems()], combat: null };
  const s = newState(base, { K1: diduw.char, K2: ara.char, K3: { ...nimbus.char, hp: 5 } }, () => 10, 1000);
  startCombat(s, [{ monster: patch.monsters.find((m) => m.id === 'serigala-kabut'), count: 3 }]);
  assert.deepEqual(Object.keys(s.room.combat.pos).filter((k) => /^K/.test(k)).sort(), ['K1', 'K2', 'K3']);
  for (const slot of ['K1', 'K2', 'K3']) {
    s.die = () => 18;
    resolveCombatRoll(s, slot, requestFor(s.room, slot));
  }
  assert.equal(s.room.combat.order.filter((o) => o.kind === 'player').length, 3);
  // Paksa giliran Diduw, berdiri di samping Nimbus
  const pos = s.room.combat.pos;
  pos.K1 = { x: 5, y: 4 };
  pos.K3 = { x: 6, y: 4 };
  s.room.combat.turnIndex = s.room.combat.order.findIndex((o) => o.key === 'K1');
  s.room.combat.phase = 'turn';
  s.room.combat.turn = { slot: 'K1', action: true, bonus: true, move: 6, speed: 6, rooted: false, disengaged: false, offhand: false, light: false, sneak: false, savage: false, cleave: false, extra: 0 };
  s.room.activeTurn = 'K1';
  const heal = s.chars.K1.skills.find((sk) => sk.id === 'lay-on-hands');
  assert.ok(heal);
  takeAction(s, 'K1', { type: 'heal', skillId: heal.id, targetKey: 'K3' });
  assert.ok(s.chars.K3.hp > 5, 'Nimbus pulih');
  assert.equal(s.chars.K2.hp, s.chars.K2.hpMax);
  takeAction(s, 'K1', { type: 'help', targetKey: 'K3' });
  assert.ok(s.room.combat.effects.assist.includes('K3'));
});

test('panggilan lama tidak salah sasaran bila Ara ada di K3', async () => {
  const { gmRulesFor } = await import('../campaigns/gmRules.js');
  for (const rules of [gmRulesFor({ campaign: true }), gmRulesFor({ campaign: false })]) {
    assert.doesNotMatch(rules, /dimainkan Didi|Didi & Ara/);
  }
  const chars = [
    buildPresetFor('nimbus', 'K1', 'r', 'u', 'n').char,
    buildPresetFor('diduw', 'K2', 'r', 'u', 'n').char,
    buildPresetFor('ara', 'K3', 'r', 'u', 'n').char,
  ];
  assert.equal(findRiskyAction([{ sender: 'K1', text: 'Ara mengendap-endap ke belakang golem' }], chars)?.slot, 'K3');
});

import { findPlace, findTravel } from './travel.js';

test('perpindahan party: kata khas tempat dan tag GM yang longgar', () => {
  const locs = demo.buildLocations();
  const here = { locationId: 'desa-pajar', spotName: 'Kedai Teh Melati' };
  assert.deepEqual(findTravel('Kami bergegas menuju hutan', locs, here), { locationId: 'hutan-kunang', spotName: 'Gerbang Akar' });
  assert.deepEqual(findTravel('aku pergi ke danau', locs, here), { locationId: 'hutan-kunang', spotName: 'Danau Cermin' });
  assert.deepEqual(findTravel('masuk ke menara', locs, here), { locationId: 'desa-pajar', spotName: 'Menara Bintang' });
  assert.equal(findTravel('aku memberi kue bulan madu ke serigala', locs, here), null);
  assert.equal(findTravel('hutan ini indah sekali', locs, here), null);
  assert.equal(findTravel('kami di Kedai Teh Melati saja', locs, here), null);
  assert.equal(findTravel('menanyakan dibalik Menara Bintang ada bahaya apa? apa yang harus kita waspadai sebelum masuk Menara Bintang?', locs, here), null);
  assert.equal(findTravel('jangan ke hutan dulu', locs, here), null);
  assert.deepEqual(findTravel('Oke. Kami masuk Menara Bintang.', locs, here), { locationId: 'desa-pajar', spotName: 'Menara Bintang' });
  assert.deepEqual(findPlace('Hutan Kunang - Gerbang Akar', '', locs), { locationId: 'hutan-kunang', spotName: 'Gerbang Akar' });
  assert.deepEqual(findPlace('', 'Pohon Bisikan', locs), { locationId: 'hutan-kunang', spotName: 'Pohon Bisikan' });
  assert.equal(findPlace('Kota Antah', '', locs), null);
});

import { coverFrom, isWalkable as walkable } from './grid.js';

test('serangan jarak jauh yang meleset karena perlindungan dijelaskan di chat', () => {
  const nimbus = buildPresetFor('nimbus', 'K1', 'r', 'u', 'n').char;
  const patch = demo.buildWorldPatch(1);
  const golem = patch.monsters.find((m) => m.id === 'golem-kerikil');
  const loc = 'hutan-kunang';
  // Cari dua kotak dengan perlindungan tiga perempat (+5) dalam jangkauan Sinar Beku
  let pair = null;
  for (let ay = 0; ay < 9 && !pair; ay++) for (let ax = 0; ax < 16 && !pair; ax++) for (let by = 0; by < 9 && !pair; by++) for (let bx = 0; bx < 16 && !pair; bx++) {
    const a = { x: ax, y: ay };
    const b = { x: bx, y: by };
    if (walkable(loc, a) && walkable(loc, b) && Math.max(Math.abs(ax - bx), Math.abs(ay - by)) > 1 && coverFrom(loc, a, b) === 5) pair = [a, b];
  }
  assert.ok(pair, 'ada posisi terlindung');
  const s = newState({ ...patch, partyLocationId: loc, combat: null, items: [] }, { K1: nimbus }, () => 15, 1000);
  startCombat(s, [{ monster: golem, count: 1 }]);
  s.die = () => 15;
  resolveCombatRoll(s, 'K1', requestFor(s.room, 'K1'));
  const foe = s.room.combat.foes[0];
  s.room.combat.pos.K1 = pair[0];
  s.room.combat.pos[foe.key] = pair[1];
  s.room.combat.turnIndex = s.room.combat.order.findIndex((o) => o.key === 'K1');
  s.room.combat.phase = 'turn';
  s.room.combat.turn = { slot: 'K1', action: true, bonus: true, move: 6, speed: 6, rooted: false, disengaged: false, offhand: false, light: false, sneak: false, savage: false, cleave: false, extra: 0 };
  s.messages = [];
  takeAction(s, 'K1', { type: 'attack', skillId: 'sinar-beku', targetKey: foe.key });
  const req = requestFor(s.room, 'K1');
  assert.equal(s.room.combat.pending.cover, 5);
  s.die = () => 12; // 12 + 6 = 18: kena AC 14, meleset AC 19
  resolveCombatRoll(s, 'K1', req);
  assert.ok(s.messages.some((m) => /terlindung tiga perempat.*AC-nya \+5/.test(m.text)), s.messages.map((m) => m.text).join('\n'));
});

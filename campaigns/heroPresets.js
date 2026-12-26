// Pahlawan siap pakai untuk demo solo: Diduw, Ara, dan Nimbus, semuanya Lv 3.
// Nimbus diambil dari lembar Roll20; Diduw dan Ara dari lembar Lembah Senja yang dinaikkan ke Lv 3.

import { STARTER_GEAR, buildLembahSenjaCharacters, buildLembahSenjaItems } from './lembahSenja.js';
import { applyLevelUp } from '../engine/leveling.js';

const sk = (id, name, category, icon, accent, damage, range, info, description, uses = -1) => ({
  id, name, category, icon, accent, damage, range, info, description, uses, usesMax: uses,
});
const trait = (id, name, desc) => ({ id, name, desc });
const STAT0 = { damage: '-', damageShort: '-', damageBar: 0, attackBonus: '-', attackDelta: '', attackBar: 0, range: '-', rangeShort: '-', rangeBar: 0 };

/** Slot mantra level 1 dan 2 (4 + 2) dihitung sebagai satu jatah bersama, seperti penyihir lain di game ini. */
const SLOTS = 6;

/** Nimbus: Wizard Evoker Lv 3, Half-Elf, putri bangsawan pemberontak (lembar Roll20). */
export function buildNimbus(roomId, ownerId, now) {
  const char = {
    slot: 'K1',
    ownerId,
    roomId,
    name: 'Nimbus',
    race: 'Half-Elf',
    className: 'Wizard',
    level: 3,
    xp: 900,
    stats: { str: 11, dex: 15, con: 12, int: 18, wis: 15, cha: 16 },
    hp: 17,
    hpMax: 17,
    tempHp: 0,
    ac: 12,
    speed: '30 ft (9 m)',
    status: 'Siaga',
    portraitAssetId: 'kelas-wizard',
    background:
      'Noble (Bangsawan) · Wizard Evoker Lv 3 · Half-Elf · Medium. Putri bangsawan yang memberontak dari aturan istana dan memilih belajar sihir penghancur. Saving Throw: INT +6, WIS +4. Indra Pasif: Persepsi 12. Penglihatan gelap 60 ft. Bahasa: Common, Elvish. Feat: Skilled.',
    personality: '"Aku putri bangsawan yang memberontak." Berani, keras kepala, dan pandai bicara.',
    equipmentNote: 'Buku Mantra, 2 Belati, Tongkat (Quarterstaff), Lampu, Jubah, Ransel, Kotak Pemantik, 10 Botol Minyak, Buku, Tinta, Pena, 10 Perkamen, 5 Koin Emas.',
    skillProfs: ['arcana', 'sejarah', 'investigasi', 'penanganan-hewan', 'intimidasi', 'pertunjukan', 'persuasi'],
    expertise: [],
    saveProfs: ['int', 'wis'],
    resist: [],
    traits: [
      trait('mata-gelap', 'Penglihatan Gelap', 'Tetap melihat di tempat gelap (60 ft).'),
      trait('darah-peri', 'Darah Peri', 'Advantage melawan dipikat, dan sihir tidak bisa membuatnya tertidur.'),
      trait('cantrip-kuat', 'Cantrip Kuat', 'Bila cantrip serangannya meleset, sasaran tetap menerima setengah damage.'),
      trait('pemulihan-arcana', 'Pemulihan Arcana', 'Sekali per istirahat panjang, istirahat singkat memulihkan sebagian slot mantra.'),
    ],
    inspiration: false,
    skills: [
      sk('baut-api', 'Baut Api (Fire Bolt)', 'CANTRIP SERANG', '✹', 'crimson', '1d10', '120 ft', 'Kena +6 · 1d10 api', 'Bola api kecil yang melesat lurus.'),
      sk('sinar-beku', 'Sinar Beku (Ray of Frost)', 'CANTRIP SERANG', '❄', 'blue', '1d8', '60 ft', 'Kena +6 · 1d8 dingin · memperlambat', 'Bila kena, gerak musuh berkurang 2 kotak.'),
      sk('rudal-sihir', 'Rudal Sihir (Magic Missile)', 'SIHIR LEVEL 1', '✦', 'purple', '3d4+3', '120 ft', 'Pasti kena', 'Tiga panah cahaya yang selalu mengenai sasaran.', SLOTS),
      sk('bola-warna', 'Bola Warna (Chromatic Orb)', 'SIHIR LEVEL 1', '◉', 'purple', '3d8', '90 ft', 'Kena +6 · 3d8 api', 'Bola energi berwarna yang meledak saat mengenai sasaran.', SLOTS),
      sk('sinar-membara', 'Sinar Membara (Scorching Ray)', 'SIHIR LEVEL 2', '☄', 'crimson', '4d6', '120 ft', 'Kena +6 · 4d6 api', 'Tiga sinar api; damage ini sudah dihitung untuk dua sinar yang kena.', SLOTS),
      sk('pecah-guntur', 'Guntur Pecah (Shatter)', 'SIHIR LEVEL 2', '≋', 'blue', '3d8', '60 ft', 'Musuh uji Tahan DC 14 · beberapa sekaligus', 'Dentuman guntur di titik pilihan; separuh damage bila lolos uji.', SLOTS),
      sk('langkah-kabut', 'Langkah Kabut (Misty Step)', 'SIHIR LEVEL 2', '☁', 'gold', '-', '30 ft', 'Aksi bonus · teleport 6 kotak', 'Lenyap dalam kabut perak dan muncul di kotak kosong yang terlihat.', SLOTS),
      sk('mantra-utilitas', 'Mantra Luar Tarung', 'SIHIR UTILITAS', '✧', 'gold', '-', '-', 'Diceritakan GM', 'Charm Person, Detect Magic, Comprehend Languages, Mage Armor (AC jadi 15), Disguise Self, Darkness, Shield, dan Message. Minta ke GM lewat aksi.'),
    ],
    createdAt: now,
    updatedAt: now,
  };
  const item = (id, name, category, icon, qty, lore, effect) => ({
    id, name, shortName: name, latinName: '', category, equippedBy: 'K1', rarity: 'umum', stars: 1, qty, icon, imageAssetId: '', lore, effect,
    effectShort: effect.slice(0, 40), stats: { ...STAT0, properties: category },
  });
  const items = [
    item('nimbus-tongkat', 'Tongkat Sihir (Quarterstaff)', 'SENJATA · FOKUS SIHIR', 'staff', 1, 'Tongkat kayu berukir yang dipakai sebagai fokus sihir.', 'Senjata dekat 1d6 tumpul (dua tangan 1d8).'),
    item('nimbus-belati', 'Belati', 'SENJATA', 'sword', 2, 'Belati ringan yang bisa dilempar.', 'Senjata dekat atau lempar 1d4 tusuk.'),
    item('nimbus-buku-mantra', 'Buku Mantra', 'ALAT · BUKU', 'relic', 1, 'Buku kulit berisi semua mantra Nimbus.', 'Dipakai untuk menyiapkan mantra dan ritual.'),
    item('nimbus-minyak', 'Botol Minyak', 'ALAT', 'potion', 10, 'Minyak lampu dalam botol kecil.', 'Lempar 20 ft: sasaran uji Lincah DC 12 atau berlumur minyak (+5 api bila terbakar).'),
    item('nimbus-koin-emas', 'Koin Emas', 'KOIN', 'ring', 5, 'Uang saku sang putri.', 'Mata uang.'),
  ];
  return { char, items };
}

/** Naikkan lembar Lv 1 ke Lv 3 dengan pilihan level yang sudah ditentukan. */
function levelUp(char, picks) {
  let c = { ...char, xp: 900 };
  for (const choiceId of picks) c = applyLevelUp(c, { choiceId }).char;
  return { ...c, hp: c.hpMax, xp: 900 };
}

function lembahHero(roomId, ownerId, now, from, picks) {
  const { k1Doc, k2Doc } = buildLembahSenjaCharacters(roomId, ownerId, now);
  const base = from === 'K1' ? k1Doc : k2Doc;
  const char = { ...levelUp(base, picks), slot: 'K1', roomId, ownerId };
  const items = buildLembahSenjaItems()
    .filter((it) => it.equippedBy === from && STARTER_GEAR.includes(it.id))
    .map((it) => ({ ...it, equippedBy: 'K1' }));
  return { char, items };
}

/** Diduw: Paladin Lv 3 (Lv 2 Hantaman Membara, Lv 3 Tanda Penghakiman). */
export const buildDiduw = (roomId, ownerId, now) => lembahHero(roomId, ownerId, now, 'K1', ['skill:hantaman-membara', 'skill:tanda-penghakiman']);
/** Ara: Rogue Lv 3 (Lv 2 Langkah Bayangan, Lv 3 Tangan Cepat). */
export const buildAra = (roomId, ownerId, now) => lembahHero(roomId, ownerId, now, 'K2', ['skill:langkah-bayangan', 'skill:tangan-cepat']);

export const HERO_PRESETS = {
  diduw: { title: 'Diduw', sub: 'Paladin · Lv 3', build: buildDiduw },
  ara: { title: 'Ara', sub: 'Rogue · Lv 3', build: buildAra },
  nimbus: { title: 'Nimbus', sub: 'Wizard Evoker · Lv 3 · Half-Elf', build: buildNimbus },
};

/** Pahlawan siap pakai untuk slot mana pun (demo bersama: K1, K2, atau K3). */
export function buildPresetFor(which, slot, roomId, ownerId, now) {
  const preset = HERO_PRESETS[which];
  if (!preset) return null;
  const { char, items } = preset.build(roomId, ownerId, now);
  return { char: { ...char, slot }, items: items.map((it) => ({ ...it, equippedBy: slot })) };
}

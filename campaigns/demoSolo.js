// "Lonceng Danau Cermin": cerita demo satu sesi (± 60 menit) untuk satu pemain di Lembah Senja.
// Dua babak pendek: dialog NPC, teka-teki, pertarungan kecil, naik level, bos penjaga, barang kunci, dan layar tamat.
// Peta, NPC, dan monster memakai gambar Lembah Senja yang sudah ada.

import { buildLembahSenjaLocations, buildLembahSenjaNpcs } from './lembahSenja.js';

export const CAMPAIGN_ID = 'demo-solo';
export const TITLE = 'Lonceng Danau Cermin';
export const WORLD_NAME = 'Lembah Senja · Demo Solo';
export const CONTENT_VERSION = 1;
/** Karakter baru mulai dari 0 EXP; karakter lama membawa EXP-nya. */
export const START_XP = 0;
export const SOLO = true;
/** DC bila GM tidak menulis angka: pahlawan Lv 3 punya bonus +5/+6, jadi 15 terasa menantang tapi adil. */
export const DEFAULT_DC = 15;

export const OVERVIEW = `# DEMO SOLO: "${TITLE}" (SATU SESI, ± 60 MENIT)
Cerita pendek di Lembah Senja untuk SATU pemain. Lonceng Perak di dermaga Danau Cermin, yang setiap senja dibunyikan untuk mengusir kabut, hilang semalam. Kabut kini merayap ke Desa Pajar dan membuat binatang hutan gelisah.
Sebenarnya lonceng itu terseret ke dasar danau oleh Golem Kerikil, penjaga batu tua yang terbangun karena kabut dan kini menjaganya. Golem itu PENJAGA: tidak bisa dibujuk.

## ATURAN DEMO
- Hanya ada SATU pahlawan (K1). Jangan menyebut pasangan atau rekan, jangan meminta dadu untuk K2, dan jangan memakai BISIKAN.
- Tempo cepat: satu adegan sekitar 5–10 menit. Tiap balasan maju sedikit, lalu tanya pemain apa yang ia lakukan.
- Pahlawan sudah Lv 3: tingkat menengah. DC bawaan 15, 10 untuk hal mudah, 20 untuk hal sangat sulit. Musuh bertarung cerdas.`;

const npcIds = ['sari', 'mbah-kirana', 'nila'];
export function buildNpcs() {
  return buildLembahSenjaNpcs().filter((n) => npcIds.includes(n.id));
}

export function buildLocations() {
  return buildLembahSenjaLocations().filter((l) => ['desa-pajar', 'hutan-kunang'].includes(l.id));
}

const mon = (id, name, locationId, hp, ac, attack, damage, initMod, xp, spot, extra = {}) => ({
  id, name, locationId, imageAssetId: `ls-monster-${id}`, hp, hpMax: hp, ac, attack, damage, initMod, xp, revealed: false, spot, ...extra,
});

/** Pemain demo: 1 sampai 3, satu pahlawan per pemain. */
export const MAX_PLAYERS = 3;
export const clampPlayers = (n) => Math.max(1, Math.min(MAX_PLAYERS, Math.round(Number(n) || 1)));

const bumpDice = (notation, by) =>
  String(notation).replace(/^(\d+d\d+)([+-]\d+)?$/i, (_, dice, mod) => {
    const next = (Number(mod) || 0) + by;
    return next ? `${dice}${next > 0 ? '+' : ''}${next}` : dice;
  });

/**
 * Tingkat kesulitan ikut jumlah pemain. Satu pemain = angka di bawah.
 * Tiap pemain tambahan: bos +70% HP, anak buah +25% HP, serangan dan damage +1.
 * Jumlah anak buah per kelompok ditambah server (room.partyScale).
 */
export function scaleMonsters(monsters, players = 1) {
  const extra = clampPlayers(players) - 1;
  if (!extra) return monsters;
  return monsters.map((m) => {
    const hp = Math.round(m.hpMax * (1 + (m.boss ? 0.7 : 0.25) * extra));
    return { ...m, hp, hpMax: hp, attack: bumpDice(m.attack, extra), damage: bumpDice(m.damage, extra) };
  });
}

export function buildMonsters() {
  return [
    // Disetel untuk SATU pahlawan Lv 3 (Diduw, Ara, atau Nimbus)
    mon('serigala-kabut', 'Serigala Kabut', 'desa-pajar', 16, 13, '1d20+4', '1d6+2', 3, 75, { x: 0.5, y: 0.82 }),
    mon('kumbang-kristal', 'Kumbang Kristal', 'hutan-kunang', 10, 13, '1d20+4', '1d6+1', 1, 50, { x: 0.3, y: 0.62 }, { respawn: true }),
    mon('golem-kerikil', 'Golem Kerikil', 'hutan-kunang', 42, 14, '1d20+5', '1d10+3', -1, 450, { x: 0.52, y: 0.4 }, { guardian: true, boss: true }),
  ];
}

const STAT0 = { damage: '-', damageShort: '-', damageBar: 0, attackBonus: '-', attackDelta: '', attackBar: 0, range: '-', rangeShort: '-', rangeBar: 0 };
const item = (id, name, o) => ({
  id, name, shortName: name.slice(0, 22), latinName: '', category: o.category || 'BARANG KUNCI', equippedBy: '', rarity: o.rarity || 'langka',
  stars: o.stars || 4, qty: o.qty || 1, icon: o.icon || 'relic', imageAssetId: o.image || '', lore: o.lore, effect: o.effect,
  effectShort: o.effectShort || o.effect.slice(0, 40), stats: { ...STAT0, properties: o.unique === false ? 'Terbatas' : 'Barang kunci · hanya satu' },
  foundAt: o.foundAt, ...(o.spot ? { foundSpot: o.spot } : {}), ...(o.unique === false ? { stack: true } : { unique: true }),
  ...(o.price ? { price: o.price, seller: o.seller } : {}),
});

export function buildItems() {
  return [
    item('demo-kue-bulan-madu', 'Kue Bulan Madu', { category: 'RAMUAN', rarity: 'umum', stars: 2, icon: 'potion', image: 'ls-item-kue-bulan-madu', foundAt: 'desa-pajar', spot: 'Kedai Teh Melati', unique: false, qty: 2, price: 4, seller: 'Sari', lore: 'Kue madu hangat buatan Sari. Binatang hutan menyukainya.', effect: 'Bisa diberikan ke binatang untuk menenangkannya, atau dimakan untuk pulih 1 HP.', effectShort: 'Menenangkan binatang' }),
    item('demo-teh-melati', 'Ramuan Teh Melati', { category: 'RAMUAN', rarity: 'umum', stars: 2, icon: 'potion', image: 'ls-item-ramuan-teh-melati', foundAt: 'desa-pajar', spot: 'Kedai Teh Melati', unique: false, qty: 2, price: 10, seller: 'Sari', lore: 'Teh melati hangat dalam botol kecil.', effect: 'Minum untuk memulihkan 2d4+2 HP.', effectShort: 'Pulihkan 2d4+2 HP' }),
    item('demo-cincin-gerbang', 'Cincin Gerbang Danau', { icon: 'ring', image: 'ls-item-cincin-stempel-desa', foundAt: 'desa-pajar', spot: 'Menara Bintang', lore: 'Cincin perak berukir gelombang, disimpan Mbah Kirana. Hadiah bagi yang menjawab teka-tekinya.', effect: 'Membuka gerbang akar menuju dermaga Danau Cermin.' }),
    item('demo-lonceng-perak', 'Lonceng Perak Danau', { stars: 5, rarity: 'langka', foundAt: 'hutan-kunang', spot: 'Danau Cermin', image: 'ls-item-mutiara-embun', lore: 'Lonceng perak kecil yang berdenting jernih walau basah. Kabut seakan mundur saat ia berbunyi.', effect: 'Bunyikan di dermaga Danau Cermin untuk mengusir kabut.' }),
    item('demo-serpih-golem', 'Serpih Inti Golem', { category: 'BAHAN', rarity: 'jarang', stars: 3, icon: 'relic', image: 'ls-item-batu-kristal-mentah', foundAt: 'hutan-kunang', spot: 'Danau Cermin', lore: 'Batu inti golem yang masih hangat.', effect: 'Kenang-kenangan kemenangan. Bisa dijual 2 Koin Emas.' }),
  ];
}

const beat = (id, title, goal, done, xp, extra = {}) => ({ id, title, goal, done, xp, ...extra });

export function buildChapters() {
  return [
    {
      num: 'I',
      title: 'Kabut di Desa Pajar',
      summary: 'Lonceng Perak Danau Cermin hilang dan kabut merayap ke desa. Cari petunjuk di Desa Pajar.',
      time: 'Senja',
      locations: ['desa-pajar'],
      start: { locationId: 'desa-pajar', spot: 'Kedai Teh Melati' },
      beats: [
        beat('kedai-sari', 'Permintaan Sari', 'Di Kedai Teh Melati, Sari bercerita: lonceng di dermaga Danau Cermin hilang semalam, dan kabut makin dekat. Ia meminta pahlawan mencarinya dan menyarankan bertanya pada Mbah Kirana di Menara Bintang. Selesai saat pahlawan setuju membantu.', { gm: true }, 50),
        beat('menara-kirana', 'Teka-teki Mbah Kirana', 'Di Menara Bintang, Mbah Kirana mau menyerahkan Cincin Gerbang Danau bila pahlawan menjawab teka-tekinya. Selesai saat teka-teki diberikan.', { gm: true }, 50),
        beat('cincin', 'Cincin Gerbang Danau', 'Jawaban teka-teki adalah "gema". Bila benar, Mbah Kirana memberi Cincin Gerbang Danau.', { item: 'Cincin Gerbang Danau' }, 100),
        beat('serigala', 'Serigala di Batas Desa', 'Saat pahlawan berangkat dari Alun-Alun Lentera, dua Serigala Kabut yang gelisah menghadang. Mereka bisa dilawan atau ditenangkan (misalnya dengan Kue Bulan Madu). Selesai saat serigala kalah atau tenang. Setelah itu pahlawan siap naik level.', { defeat: 'serigala-kabut', orCalm: true }, 'naik'),
      ],
      gmNotes: `## BABAK I — KABUT DI DESA PAJAR (± 25 menit)
- Suasana: senja keemasan bercampur kabut putih yang merayap dari arah hutan. Lentera desa berkedip.
- Kedai Teh Melati: Sari (ramah, cemas). Ia memberi 1 Kue Bulan Madu gratis ("bekal untuk binatang hutan") dan menjual Ramuan Teh Melati 1 Koin Emas. Pakai [ITEM: K1 | +1 Kue Bulan Madu].
- Menara Bintang: Mbah Kirana (sepuh bijak). Teka-tekinya, ucapkan PERSIS: "Aku menjawab tanpa ditanya, mengulang tanpa mengerti, dan tinggal di lembah serta gua. Siapakah aku?" Jawaban: GEMA. Bila pemain buntu, beri petunjuk bertahap: (1) "Coba berteriak di lembah," (2) minta uji Pintar (Investigasi) DC 15 untuk petunjuk tambahan, (3) "Ia meniru suaramu." Jawaban benar: [ITEM: K1 | +1 Cincin Gerbang Danau].
- Alun-Alun Lentera: saat pahlawan berangkat ke hutan, dua Serigala Kabut keluar dari kabut. Beri pemain kesempatan bertindak: bicara, memberi kue, atau bertarung. Bila bertarung: [ENCOUNTER: monster | Serigala Kabut x2]. Menenangkan dua serigala dengan satu kue butuh uji Penanganan Hewan DC 15; bila berhasil: [ITEM: K1 | -1 Kue Bulan Madu] [DAMAI: Serigala Kabut].
- Setelah serigala selesai, babak berikutnya dimulai: perjalanan ke Hutan Kunang.`,
    },
    {
      num: 'II',
      title: 'Danau Cermin',
      summary: 'Ikuti kabut ke Hutan Kunang, temui penjaga danau, dan rebut kembali lonceng dari Golem Kerikil.',
      time: 'Malam',
      locations: ['desa-pajar', 'hutan-kunang'],
      start: { locationId: 'hutan-kunang', spot: 'Gerbang Akar' },
      beats: [
        beat('hutan', 'Masuk Hutan Kunang', 'Pahlawan tiba di Gerbang Akar Hutan Kunang. Kunang-kunang beterbangan di antara kabut.', { at: 'hutan-kunang' }, 50),
        beat('nila', 'Nila, Penjaga Danau', 'Di Pohon Bisikan atau tepi danau, Nila (roh air) menjelaskan: Golem Kerikil terbangun karena kabut dan menyeret lonceng ke dermaga Danau Cermin. Ia menjaganya dan tidak bisa dibujuk. Gerbang akar ke dermaga hanya terbuka dengan Cincin Gerbang Danau.', { gm: true }, 75, { needs: ['Cincin Gerbang Danau'] }),
        beat('kunang', 'Jalan Kunang-kunang', 'Bila pahlawan mengikuti kunang-kunang (uji Bijak, DC 15), ia tiba di dermaga dari sisi lain dan golem lengah.', { gm: true }, 50, { optional: true }),
        beat('golem', 'Golem Kerikil', 'Di dermaga Danau Cermin, Golem Kerikil menjaga lonceng (PENJAGA, bos). Selesai saat golem dikalahkan.', { defeat: 'golem-kerikil' }, 150, { boss: true }),
        beat('lonceng', 'Lonceng Perak Danau', 'Lonceng Perak tergeletak di antara batu golem yang runtuh.', { item: 'Lonceng Perak Danau' }, 100),
        beat('bunyikan', 'Lonceng Berbunyi', 'Pahlawan membunyikan lonceng di dermaga. Kabut tersibak, kunang-kunang menyala terang, dan suara lonceng terdengar sampai Desa Pajar. Ini AKHIR CERITA DEMO.', { gm: true }, 100, { needs: ['Lonceng Perak Danau'], finale: true }),
      ],
      gmNotes: `## BABAK II — DANAU CERMIN (± 35 menit)
- Hutan Kunang di malam hari: pohon berlumut, akar raksasa, ribuan kunang-kunang, kabut tebal di atas danau.
- Gerbang Akar: dua Kumbang Kristal mengganggu dari sarangnya. Boleh dihindari dengan menyelinap (Lincah (Menyelinap) DC 15) atau dilawan: [ENCOUNTER: monster | Kumbang Kristal x3]. Pertarungan ini pilihan, jangan dipaksa.
- Nila (roh air yang lembut, berbicara seperti riak air) muncul di Pohon Bisikan. Ia menjelaskan golem dan cincin. Bila pahlawan belum punya cincin, ia menyuruh kembali ke Mbah Kirana.
- Jalan Kunang-kunang (pilihan): uji Bijak (Persepsi) DC 15. Berhasil: pahlawan menyergap golem: [ENCOUNTER: monster | Golem Kerikil | lengah].
- Dermaga Danau Cermin: Golem Kerikil (batu berlumut, mata kristal biru, tangguh) memeluk lonceng. Ini pertarungan berat untuk satu pahlawan: sarankan memakai medan dan barang. Ia PENJAGA: tidak bisa dibujuk, hanya berkata "Jaga... jaga..." Mulai pertarungan: [ENCOUNTER: monster | Golem Kerikil].
- Setelah golem runtuh: [ITEM: K1 | +1 Lonceng Perak Danau] dan boleh [ITEM: K1 | +1 Serpih Inti Golem].
- Akhir: saat pahlawan membunyikan lonceng, ceritakan kabut tersibak, Nila tersenyum, dan dari kejauhan Sari menyalakan lentera kedai. Tulis [ADEGAN: bunyikan] lalu tutup dengan kalimat perpisahan yang hangat.`,
    },
  ];
}

export function buildQuests() {
  return [
    { id: 'q-lonceng', title: 'Temukan Lonceng Perak Danau Cermin', status: 'active', progress: 0, unlocked: false },
    { id: 'q-kabut', title: 'Usir kabut dari Lembah Senja', status: 'active', progress: 0, unlocked: false },
  ];
}

export const QUEST_BEATS = {
  'kedai-sari': { unlocks: ['q-lonceng'] },
  cincin: { progresses: [{ target: 'q-lonceng', progress: 30 }] },
  nila: { progresses: [{ target: 'q-lonceng', progress: 60 }], unlocks: ['q-kabut'] },
  lonceng: { dones: ['q-lonceng'] },
  bunyikan: { dones: ['q-kabut'] },
};

export function buildOpeningMessage(roomId, createdAt) {
  return {
    roomId,
    sender: 'GM',
    senderUid: 'gm-system',
    senderName: 'Game Master',
    type: 'chat',
    text:
      'Senja keemasan menyelimuti Desa Pajar, tapi malam ini ada yang ganjil: kabut putih merayap pelan dari arah Hutan Kunang, menelan ujung-ujung jalan. Di Kedai Teh Melati, Sari menatap jendela dengan cemas sambil memeluk teko. Saat melihatmu masuk, ia langsung menghampiri. "Syukurlah ada pengelana di sini… Lonceng di Danau Cermin hilang semalam. Tanpa bunyinya, kabut ini tak akan berhenti." Apa yang kamu lakukan?',
    createdAt,
  };
}

export function buildWorldPatch(players = 1) {
  const chapters = buildChapters();
  const n = clampPlayers(players);
  return {
    campaignId: CAMPAIGN_ID,
    adventureTitle: TITLE,
    solo: n === 1,
    slots: ['K1', 'K2', 'K3'].slice(0, n),
    partyScale: n,
    // Demo bersama: tiap pemain memilih pahlawan sendiri dan boleh mengirim aksi ke GM
    anyoneSends: n > 1,
    heroPick: n > 1,
    worldName: WORLD_NAME,
    loreNotes: OVERVIEW,
    worldMapAssetId: 'ls-world-map',
    locations: buildLocations(),
    npcs: buildNpcs(),
    monsters: scaleMonsters(buildMonsters(), n),
    chapters: chapters.map((c, i) => ({ num: c.num, title: c.title, summary: c.summary, active: i === 0 })),
    quests: buildQuests(),
    chapter: 1,
    chapterTitle: chapters[0].title,
    chapterTime: chapters[0].time,
    partyLocationId: chapters[0].start.locationId,
    partySpotName: chapters[0].start.spot,
    summary: chapters[0].summary,
  };
}

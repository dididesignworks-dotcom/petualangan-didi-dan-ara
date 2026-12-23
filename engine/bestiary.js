import { parseDice, statMod } from './notation.js';

/**
 * Profil tiap monster: stat, kecepatan (kotak), skill, dan sifatnya saat diajak bicara.
 * Skill type "attack" memakai D20 lawan AC; "save" meminta pemain melempar dadu bertahan.
 * cooldown = jumlah giliran monster sebelum skill itu bisa dipakai lagi.
 * effect = kondisi resmi (lihat CONDITIONS di rules.js) bila pemain gagal bertahan.
 * beast = hewan: dibujuk dengan Bijak (Penanganan Hewan), dan kabur saat terluka parah.
 */
const PROFILES = {
  'kumbang-kristal': {
    stats: { str: 8, dex: 12, con: 12, int: 2, wis: 8, cha: 5 },
    speed: 4,
    skills: [
      { id: 'capit', name: 'Capit Kristal', dtype: 'tumpul', type: 'attack', reach: 1, desc: 'Menjepit musuh di kotak sebelah.' },
      { id: 'serpih', name: 'Semburan Serpih', dtype: 'tusuk', type: 'attack', range: [5, 5], hit: 2, damage: '1d4', cooldown: 2, desc: 'Menembakkan serpihan kristal hingga 5 kotak.' },
    ],
    beast: true, vulnerable: ['tumpul', 'guntur'],
    persuasion: { nature: 'hewan pemalu yang hanya menjaga sarangnya', likes: ['kristal', 'embun', 'gelap', 'sarang'], hates: 'cahaya terang dan suara keras' },
  },
  'serigala-kabut': {
    stats: { str: 12, dex: 16, con: 12, int: 3, wis: 12, cha: 6 },
    speed: 8,
    skills: [
      { id: 'gigit', name: 'Gigitan Kabut', dtype: 'tusuk', type: 'attack', reach: 1, desc: 'Gigitan cepat di kotak sebelah.' },
      { id: 'lolong', name: 'Lolongan Kabut', type: 'save', stat: 'wis', dc: 11, radius: 4, effect: 'takut', cooldown: 4, desc: 'Semua pemain dalam 4 kotak uji Bijak. Gagal: takut sampai akhir giliran berikutnya.' },
    ],
    beast: true, resist: ['dingin'], vulnerable: ['api'],
    persuasion: { nature: 'penjaga hutan yang gelisah karena kabut, setia pada yang memberinya makan', likes: ['kue', 'makan', 'daging', 'hutan', 'elus', 'tenang'], hates: 'api dan gerakan mendadak' },
  },
  'golem-kerikil': {
    stats: { str: 16, dex: 8, con: 16, int: 3, wis: 10, cha: 1 },
    speed: 4,
    skills: [
      { id: 'tinju', name: 'Tinju Batu', dtype: 'tumpul', type: 'attack', reach: 1, desc: 'Pukulan berat di kotak sebelah.' },
      { id: 'hentak', name: 'Hentakan Tanah', dtype: 'tumpul', type: 'save', stat: 'dex', dc: 11, radius: 1, damage: '1d6', half: true, effect: 'tiarap', cooldown: 3, desc: 'Semua pemain di kotak sebelah uji Lincah. Gagal: jatuh tiarap. Berhasil: damage setengah.' },
    ],
    resist: ['tusuk'], vulnerable: ['guntur'], immune: ['racun', 'psikis'],
    persuasion: { nature: 'penjaga tambang yang patuh pada perintah lama dan bicara sepatah-sepatah', likes: ['perintah', 'tambang', 'tuas', 'tugas', 'darma', 'penjaga'], hates: 'pencuri kristal' },
  },
  'sulur-duri-hidup': {
    stats: { str: 13, dex: 10, con: 13, int: 1, wis: 10, cha: 3 },
    speed: 2,
    skills: [
      { id: 'cambuk', name: 'Cambuk Duri', dtype: 'tebas', type: 'attack', reach: 2, desc: 'Cambukan sulur hingga 2 kotak.' },
      { id: 'jerat', name: 'Jerat Akar', type: 'save', stat: 'str', dc: 11, range: 5, effect: 'terjerat', cooldown: 3, desc: 'Satu pemain dalam 5 kotak uji Kuat. Gagal: terjerat sampai akhir giliran berikutnya.' },
    ],
    vulnerable: ['api'],
    persuasion: { nature: 'tanaman yang bereaksi pada air, lagu, dan niat lembut', likes: ['air', 'siram', 'lagu', 'nyanyi', 'mawar', 'taman'], hates: 'api dan tebasan' },
  },
  'boneka-kaca': {
    stats: { str: 12, dex: 14, con: 10, int: 8, wis: 10, cha: 12 },
    speed: 6,
    skills: [
      { id: 'tebas', name: 'Tebasan Kaca', dtype: 'tebas', type: 'attack', reach: 1, desc: 'Sabetan pedang kaca di kotak sebelah.' },
      { id: 'pantul', name: 'Pantulan Menyilaukan', dtype: 'cahaya', type: 'save', stat: 'con', dc: 11, range: 6, damage: '1d4', half: true, effect: 'buta', cooldown: 3, desc: 'Satu pemain dalam 6 kotak uji Tahan. Gagal: buta sampai akhir giliran berikutnya.' },
    ],
    vulnerable: ['tumpul', 'guntur'], immune: ['racun', 'psikis'],
    persuasion: { nature: 'penari mekanik yang rindu tuannya dan takut dilupakan', likes: ['tari', 'dansa', 'musik', 'tuan', 'indah', 'ingat'], hates: 'dihina sebagai benda' },
  },
  'percikan-bayangan': {
    stats: { str: 6, dex: 16, con: 10, int: 8, wis: 10, cha: 10 },
    speed: 6,
    skills: [
      { id: 'sentuh', name: 'Sentuhan Bayang', dtype: 'nekrotik', type: 'attack', reach: 1, desc: 'Sentuhan dingin di kotak sebelah.' },
      { id: 'bisik', name: 'Bisikan Gelap', dtype: 'psikis', type: 'save', stat: 'wis', dc: 11, range: 6, damage: '1d4', half: true, cooldown: 2, desc: 'Satu pemain dalam 6 kotak uji Bijak. Berhasil: damage setengah.' },
    ],
    flees: true, resist: ['dingin'], vulnerable: ['cahaya'], immune: ['nekrotik'],
    persuasion: { nature: 'pecahan kesedihan Kelam yang ingin didengar', likes: ['sinar tua', 'cahaya', 'lentera', 'dengar', 'pulang', 'sedih'], hates: 'dibentak' },
  },
  'kelam-bayangan-senja': {
    stats: { str: 12, dex: 14, con: 14, int: 14, wis: 12, cha: 16 },
    speed: 6,
    skills: [
      { id: 'tongkat', name: 'Tongkat Lentera Retak', dtype: 'tumpul', type: 'attack', reach: 1, desc: 'Hantaman tongkat di kotak sebelah.' },
      { id: 'panah', name: 'Panah Senja', dtype: 'nekrotik', type: 'attack', range: [8, 8], hit: 4, damage: '1d6', cooldown: 2, desc: 'Anak panah bayangan hingga 8 kotak.' },
      { id: 'angin', name: 'Angin Senja', dtype: 'dingin', type: 'save', stat: 'con', dc: 10, radius: 3, damage: '1d6+1', half: true, effect: 'tiarap', cooldown: 3, desc: 'Semua pemain dalam 3 kotak uji Tahan. Gagal: jatuh tiarap. Berhasil: damage setengah.' },
    ],
    resist: ['nekrotik', 'dingin'], vulnerable: ['cahaya'],
    persuasion: { nature: 'roh penjaga mercusuar yang kesepian seratus tahun, dulu bernama Sinar Tua', likes: ['sinar tua', 'raka', 'festival', 'kesepian', 'penjaga', 'teman'], hates: 'dianggap jahat tanpa alasan' },
  },
};

// Bara di Kerajaan Abu Merapi. guardian = menjaga sesuatu: tidak bisa dibujuk. negotiable = bandit/begal: bisa ditawar.
const ABU_MERAPI = {
  'pengikut-lidah-api': {
    stats: { str: 12, dex: 14, con: 12, int: 10, wis: 10, cha: 12 },
    speed: 6,
    skills: [
      { id: 'golok', name: 'Golok Merah', dtype: 'tebas', type: 'attack', reach: 1, desc: 'Sabetan golok di kotak sebelah.' },
      { id: 'bara', name: 'Lemparan Bara', dtype: 'api', type: 'attack', range: [6, 6], hit: 4, damage: '1d6', cooldown: 2, desc: 'Melempar bongkah bara hingga 6 kotak.' },
    ],
    flees: true,
    persuasion: { nature: 'pengikut sekte yang fanatik, tapi takut pada pemimpinnya', likes: ['ampun', 'takut', 'hidup', 'keluarga', 'lari'], hates: 'dihina sebagai pengecut' },
  },
  'anjing-abu': {
    stats: { str: 13, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
    speed: 8,
    skills: [
      { id: 'gigit', name: 'Gigitan Abu', dtype: 'tusuk', type: 'attack', reach: 1, desc: 'Gigitan di kotak sebelah. Kena: korban jatuh tiarap bila gagal Kuat DC 12.' },
      { id: 'lolong', name: 'Lolong Bara', type: 'save', stat: 'wis', dc: 12, radius: 3, effect: 'takut', cooldown: 4, desc: 'Pemain dalam 3 kotak uji Bijak. Gagal: takut.' },
    ],
    beast: true, resist: ['api'], vulnerable: ['dingin'],
    persuasion: { nature: 'anjing penjaga sekte yang kelaparan', likes: ['daging', 'makan', 'kue', 'elus'], hates: 'api biru dan siulan' },
  },
  'mandor-gerah': {
    stats: { str: 16, dex: 12, con: 15, int: 11, wis: 11, cha: 13 },
    speed: 6,
    skills: [
      { id: 'palu', name: 'Palu Arang', dtype: 'tumpul', type: 'attack', reach: 1, desc: 'Hantaman palu berat di kotak sebelah.' },
      { id: 'cambuk', name: 'Cambuk Bara', dtype: 'api', type: 'attack', reach: 2, hit: 5, damage: '1d6+2', cooldown: 2, desc: 'Cambuk menyala hingga 2 kotak.' },
      { id: 'asap', name: 'Asap Arang', type: 'save', stat: 'con', dc: 13, radius: 2, damage: '1d6', half: true, effect: 'buta', cooldown: 3, desc: 'Pemain dalam 2 kotak uji Tahan. Gagal: buta sampai akhir giliran berikutnya.' },
    ],
    guardian: true, resist: ['api'],
    persuasion: { nature: 'mandor sekte yang setia buta pada Sang Lidah Api', likes: [], hates: 'pengkhianat' },
  },
  'begal-gunung': {
    stats: { str: 14, dex: 14, con: 13, int: 10, wis: 11, cha: 10 },
    speed: 6,
    skills: [
      { id: 'parang', name: 'Parang Begal', dtype: 'tebas', type: 'attack', reach: 1, desc: 'Sabetan parang di kotak sebelah.' },
      { id: 'pisau', name: 'Lempar Pisau', dtype: 'tusuk', type: 'attack', range: [6, 6], hit: 4, damage: '1d4+2', cooldown: 1, desc: 'Pisau lempar hingga 6 kotak.' },
    ],
    negotiable: true, flees: true,
    persuasion: { nature: 'begal miskin yang lebih suka uang daripada darah', likes: ['uang', 'koin', 'emas', 'makan', 'damai', 'sarpa', 'sekte', 'usir'], hates: 'dianggap remeh' },
  },
  'kera-belerang': {
    stats: { str: 10, dex: 16, con: 11, int: 5, wis: 12, cha: 7 },
    speed: 8,
    skills: [
      { id: 'cakar', name: 'Cakar Kera', dtype: 'tebas', type: 'attack', reach: 1, desc: 'Cakaran cepat di kotak sebelah.' },
      { id: 'lempar', name: 'Lempar Batu Belerang', dtype: 'racun', type: 'attack', range: [6, 6], hit: 4, damage: '1d6', cooldown: 2, desc: 'Batu belerang beracun hingga 6 kotak.' },
    ],
    beast: true, resist: ['racun'],
    persuasion: { nature: 'kera nakal yang mencuri makanan', likes: ['kue', 'makan', 'buah', 'pisang'], hates: 'suara keras' },
  },
  'penjaga-batu-abu': {
    stats: { str: 18, dex: 8, con: 17, int: 3, wis: 10, cha: 1 },
    speed: 4,
    skills: [
      { id: 'tinju', name: 'Tinju Batu Abu', dtype: 'tumpul', type: 'attack', reach: 1, desc: 'Pukulan batu di kotak sebelah.' },
      { id: 'debu', name: 'Debu Abu', type: 'save', stat: 'con', dc: 13, radius: 2, damage: '1d8', half: true, effect: 'buta', cooldown: 3, desc: 'Pemain dalam 2 kotak uji Tahan. Gagal: buta.' },
    ],
    guardian: true, resist: ['tusuk', 'tebas'], vulnerable: ['guntur', 'tumpul'], immune: ['racun', 'psikis'],
    persuasion: { nature: 'arca penjaga yang hanya mematuhi perintah resi', likes: [], hates: 'penyusup' },
  },
  'harimau-bara': {
    stats: { str: 18, dex: 15, con: 16, int: 4, wis: 13, cha: 8 },
    speed: 8,
    skills: [
      { id: 'gigit', name: 'Taring Bara', dtype: 'tusuk', type: 'attack', reach: 1, desc: 'Gigitan membara di kotak sebelah.' },
      { id: 'cakar', name: 'Cakar Api', dtype: 'api', type: 'attack', reach: 1, hit: 6, damage: '2d6+2', cooldown: 2, desc: 'Cakaran api dua kali.' },
      { id: 'auman', name: 'Auman Bara', type: 'save', stat: 'wis', dc: 13, radius: 4, effect: 'takut', cooldown: 4, desc: 'Pemain dalam 4 kotak uji Bijak. Gagal: takut.' },
    ],
    guardian: true, beast: true, resist: ['api'], vulnerable: ['dingin'],
    persuasion: { nature: 'harimau suci penjaga Segel Abu yang setia pada sumpah leluhur', likes: [], hates: 'siapa pun yang mendekati altar' },
  },
  'kadal-lahar': {
    stats: { str: 15, dex: 12, con: 15, int: 2, wis: 10, cha: 5 },
    speed: 5,
    skills: [
      { id: 'gigit', name: 'Gigitan Lahar', dtype: 'api', type: 'attack', reach: 1, desc: 'Gigitan panas di kotak sebelah.' },
      { id: 'sembur', name: 'Semburan Lahar', dtype: 'api', type: 'save', stat: 'dex', dc: 13, radius: 2, damage: '2d6', half: true, cooldown: 3, desc: 'Pemain dalam 2 kotak uji Lincah. Berhasil: damage setengah.' },
    ],
    beast: true, immune: ['api'], vulnerable: ['dingin'],
    persuasion: { nature: 'kadal raksasa yang lapar', likes: ['daging', 'makan'], hates: 'air dingin' },
  },
  'golem-obsidian': {
    stats: { str: 20, dex: 8, con: 18, int: 3, wis: 10, cha: 1 },
    speed: 4,
    skills: [
      { id: 'tinju', name: 'Tinju Obsidian', dtype: 'tebas', type: 'attack', reach: 1, desc: 'Pukulan obsidian tajam di kotak sebelah.' },
      { id: 'serpih', name: 'Hujan Serpih', dtype: 'tusuk', type: 'save', stat: 'dex', dc: 14, radius: 3, damage: '2d6', half: true, cooldown: 3, desc: 'Pemain dalam 3 kotak uji Lincah. Berhasil: damage setengah.' },
    ],
    guardian: true, resist: ['tusuk', 'tebas'], vulnerable: ['tumpul', 'guntur'], immune: ['racun', 'psikis', 'api'],
    persuasion: { nature: 'golem kuil yang menjaga Bijih Bintang sejak zaman leluhur', likes: [], hates: 'tangan yang menyentuh altar' },
  },
  'senopati-geni': {
    stats: { str: 18, dex: 13, con: 16, int: 12, wis: 12, cha: 14 },
    speed: 6,
    skills: [
      { id: 'pedang', name: 'Pedang Menyala', dtype: 'tebas', type: 'attack', reach: 1, desc: 'Tebasan pedang membara di kotak sebelah.' },
      { id: 'gelombang', name: 'Gelombang Bara', dtype: 'api', type: 'save', stat: 'dex', dc: 14, radius: 2, damage: '2d6', half: true, cooldown: 3, desc: 'Pemain dalam 2 kotak uji Lincah. Berhasil: damage setengah.' },
      { id: 'teriak', name: 'Teriakan Perang', type: 'save', stat: 'wis', dc: 14, radius: 4, effect: 'takut', cooldown: 4, desc: 'Pemain dalam 4 kotak uji Bijak. Gagal: takut.' },
    ],
    guardian: true, resist: ['api'],
    persuasion: { nature: 'panglima sekte yang rela mati demi Sang Lidah Api', likes: [], hates: 'keraguan' },
  },
  'roh-api': {
    stats: { str: 10, dex: 17, con: 14, int: 6, wis: 10, cha: 7 },
    speed: 7,
    skills: [
      { id: 'sentuh', name: 'Sentuhan Api', dtype: 'api', type: 'attack', reach: 1, desc: 'Sentuhan membakar di kotak sebelah.' },
      { id: 'ledak', name: 'Letupan Api', dtype: 'api', type: 'save', stat: 'dex', dc: 13, radius: 2, damage: '2d6', half: true, cooldown: 3, desc: 'Pemain dalam 2 kotak uji Lincah. Berhasil: damage setengah.' },
    ],
    guardian: true, immune: ['api', 'racun'], vulnerable: ['dingin'],
    persuasion: { nature: 'roh api yang dibangunkan paksa untuk menjaga kawah', likes: [], hates: 'air dan dingin' },
  },
  'patih-wiradana': {
    stats: { str: 14, dex: 14, con: 16, int: 17, wis: 14, cha: 18 },
    speed: 6,
    skills: [
      { id: 'cambuk', name: 'Cambuk Lidah Api', dtype: 'api', type: 'attack', reach: 2, desc: 'Cambuk api hingga 2 kotak.' },
      { id: 'hujan', name: 'Hujan Bara', dtype: 'api', type: 'save', stat: 'dex', dc: 15, radius: 3, damage: '3d6', half: true, cooldown: 3, desc: 'Pemain dalam 3 kotak uji Lincah. Berhasil: damage setengah.' },
      { id: 'bisik', name: 'Bisikan Naga', dtype: 'psikis', type: 'save', stat: 'wis', dc: 15, range: 8, damage: '2d6', effect: 'takut', cooldown: 4, desc: 'Satu pemain dalam 8 kotak uji Bijak. Gagal: takut dan damage psikis.' },
    ],
    guardian: true, resist: ['api', 'nekrotik'], vulnerable: ['cahaya'],
    persuasion: { nature: 'patih yang haus takhta dan yakin naga akan memilihnya', likes: [], hates: 'Ratu Kencana' },
  },
};
Object.assign(PROFILES, ABU_MERAPI);

/** Skill tambahan untuk monster buatan sendiri, dipilih tetap berdasarkan id-nya. */
const EXTRA_SKILLS = [
  { id: 'raung', name: 'Raungan Mengancam', type: 'save', stat: 'wis', dc: 11, radius: 4, effect: 'takut', cooldown: 4, desc: 'Semua pemain dalam 4 kotak uji Bijak. Gagal: takut sampai akhir giliran berikutnya.' },
  { id: 'hentak', name: 'Hantaman Tanah', dtype: 'tumpul', type: 'save', stat: 'dex', dc: 11, radius: 1, damage: '1d6', half: true, effect: 'tiarap', cooldown: 3, desc: 'Semua pemain di kotak sebelah uji Lincah. Gagal: jatuh tiarap. Berhasil: damage setengah.' },
  { id: 'lempar', name: 'Lemparan Jauh', dtype: 'tumpul', type: 'attack', range: [6, 6], damage: '1d6', cooldown: 2, desc: 'Melempar sesuatu hingga 6 kotak.' },
];

const hash = (text) => [...String(text || '')].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7);

function genericProfile(monster) {
  const hit = parseDice(monster.attack)?.mod ?? 3;
  const big = (Number(monster.hpMax) || 10) >= 18;
  const score = 10 + Math.max(0, hit - 2) * 2;
  return {
    stats: { str: big ? score + 2 : score, dex: big ? 9 : score, con: big ? 15 : 12, int: 6, wis: 10, cha: 8 },
    speed: big ? 5 : 6,
    skills: [
      { id: 'dasar', name: 'Serangan Dasar', dtype: 'tumpul', type: 'attack', reach: 1, desc: 'Menyerang musuh di kotak sebelah.' },
      EXTRA_SKILLS[hash(monster.id || monster.name) % EXTRA_SKILLS.length],
    ],
    persuasion: { nature: 'makhluk liar yang waspada', likes: ['makan', 'damai', 'pergi'], hates: 'ancaman' },
  };
}

/** Profil lengkap monster; skill pertama selalu serangan dasar dari kolom Serang & Damage. */
export function monsterProfile(monster) {
  const base = PROFILES[monster?.id] || genericProfile(monster || {});
  const hit = parseDice(monster?.attack)?.mod ?? 3;
  return {
    resist: [],
    vulnerable: [],
    immune: [],
    beast: false,
    ...base,
    flees: Boolean(base.flees || base.beast) && !base.guardian,
    guardian: Boolean(base.guardian || monster?.guardian),
    negotiable: Boolean(base.negotiable || monster?.negotiable),
    initMod: Number.isFinite(monster?.initMod) ? monster.initMod : statMod(base.stats.dex),
    skills: base.skills.map((sk, i) => ({
      ...sk,
      ...(sk.type === 'attack' ? { hit: sk.hit ?? hit, damage: i === 0 ? monster?.damage || '1d6' : sk.damage } : {}),
    })),
  };
}

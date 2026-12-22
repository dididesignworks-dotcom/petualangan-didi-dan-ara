import { parseDice, statMod } from './notation.js';

/**
 * Profil tiap monster: stat, kecepatan (kotak), skill, dan sifatnya saat diajak bicara.
 * Skill type "attack" memakai D20 lawan AC; "save" meminta pemain melempar dadu bertahan.
 * cooldown = jumlah giliran monster sebelum skill itu bisa dipakai lagi.
 */
const PROFILES = {
  'kumbang-kristal': {
    stats: { str: 8, dex: 12, con: 12, int: 2, wis: 8, cha: 5 },
    speed: 4,
    skills: [
      { id: 'capit', name: 'Capit Kristal', type: 'attack', reach: 1, desc: 'Menjepit musuh di kotak sebelah.' },
      { id: 'serpih', name: 'Semburan Serpih', type: 'attack', range: [5, 5], hit: 2, damage: '1d4', cooldown: 2, desc: 'Menembakkan serpihan kristal hingga 5 kotak.' },
    ],
    persuasion: { dc: 12, nature: 'hewan pemalu yang hanya menjaga sarangnya', likes: ['kristal', 'embun', 'gelap', 'sarang'], hates: 'cahaya terang dan suara keras' },
  },
  'serigala-kabut': {
    stats: { str: 12, dex: 16, con: 12, int: 3, wis: 12, cha: 6 },
    speed: 8,
    skills: [
      { id: 'gigit', name: 'Gigitan Kabut', type: 'attack', reach: 1, desc: 'Gigitan cepat di kotak sebelah.' },
      { id: 'lolong', name: 'Lolongan Kabut', type: 'save', stat: 'wis', dc: 11, radius: 4, effect: 'shaken', cooldown: 4, desc: 'Semua pemain dalam 4 kotak uji Bijak. Gagal: serangan berikutnya Disadvantage.' },
    ],
    persuasion: { dc: 11, nature: 'penjaga hutan yang gelisah karena kabut, setia pada yang memberinya makan', likes: ['kue', 'makan', 'daging', 'hutan', 'elus', 'tenang'], hates: 'api dan gerakan mendadak' },
  },
  'golem-kerikil': {
    stats: { str: 16, dex: 8, con: 16, int: 3, wis: 10, cha: 1 },
    speed: 4,
    skills: [
      { id: 'tinju', name: 'Tinju Batu', type: 'attack', reach: 1, desc: 'Pukulan berat di kotak sebelah.' },
      { id: 'hentak', name: 'Hentakan Tanah', type: 'save', stat: 'dex', dc: 11, radius: 1, damage: '1d6', half: true, cooldown: 3, desc: 'Semua pemain di kotak sebelah uji Lincah. Berhasil: damage setengah.' },
    ],
    persuasion: { dc: 15, nature: 'penjaga tambang yang patuh pada perintah lama dan bicara sepatah-sepatah', likes: ['perintah', 'tambang', 'tuas', 'tugas', 'darma', 'penjaga'], hates: 'pencuri kristal' },
  },
  'sulur-duri-hidup': {
    stats: { str: 13, dex: 10, con: 13, int: 1, wis: 10, cha: 3 },
    speed: 2,
    skills: [
      { id: 'cambuk', name: 'Cambuk Duri', type: 'attack', reach: 2, desc: 'Cambukan sulur hingga 2 kotak.' },
      { id: 'jerat', name: 'Jerat Akar', type: 'save', stat: 'str', dc: 11, range: 5, effect: 'rooted', cooldown: 3, desc: 'Satu pemain dalam 5 kotak uji Kuat. Gagal: tidak bisa bergerak di giliran berikutnya.' },
    ],
    persuasion: { dc: 14, nature: 'tanaman yang bereaksi pada air, lagu, dan niat lembut', likes: ['air', 'siram', 'lagu', 'nyanyi', 'mawar', 'taman'], hates: 'api dan tebasan' },
  },
  'boneka-kaca': {
    stats: { str: 12, dex: 14, con: 10, int: 8, wis: 10, cha: 12 },
    speed: 6,
    skills: [
      { id: 'tebas', name: 'Tebasan Kaca', type: 'attack', reach: 1, desc: 'Sabetan pedang kaca di kotak sebelah.' },
      { id: 'pantul', name: 'Pantulan Menyilaukan', type: 'save', stat: 'con', dc: 11, range: 6, damage: '1d4', half: true, effect: 'shaken', cooldown: 3, desc: 'Satu pemain dalam 6 kotak uji Tahan. Gagal: silau, serangan berikutnya Disadvantage.' },
    ],
    persuasion: { dc: 13, nature: 'penari mekanik yang rindu tuannya dan takut dilupakan', likes: ['tari', 'dansa', 'musik', 'tuan', 'indah', 'ingat'], hates: 'dihina sebagai benda' },
  },
  'percikan-bayangan': {
    stats: { str: 6, dex: 16, con: 10, int: 8, wis: 10, cha: 10 },
    speed: 6,
    skills: [
      { id: 'sentuh', name: 'Sentuhan Bayang', type: 'attack', reach: 1, desc: 'Sentuhan dingin di kotak sebelah.' },
      { id: 'bisik', name: 'Bisikan Gelap', type: 'save', stat: 'wis', dc: 11, range: 6, damage: '1d4', half: true, cooldown: 2, desc: 'Satu pemain dalam 6 kotak uji Bijak. Berhasil: damage setengah.' },
    ],
    persuasion: { dc: 14, nature: 'pecahan kesedihan Kelam yang ingin didengar', likes: ['sinar tua', 'cahaya', 'lentera', 'dengar', 'pulang', 'sedih'], hates: 'dibentak' },
  },
  'kelam-bayangan-senja': {
    stats: { str: 12, dex: 14, con: 14, int: 14, wis: 12, cha: 16 },
    speed: 6,
    skills: [
      { id: 'tongkat', name: 'Tongkat Lentera Retak', type: 'attack', reach: 1, desc: 'Hantaman tongkat di kotak sebelah.' },
      { id: 'panah', name: 'Panah Senja', type: 'attack', range: [8, 8], hit: 4, damage: '1d6', cooldown: 2, desc: 'Anak panah bayangan hingga 8 kotak.' },
      { id: 'angin', name: 'Angin Senja', type: 'save', stat: 'con', dc: 10, radius: 3, damage: '1d6+1', half: true, effect: 'shaken', cooldown: 3, desc: 'Semua pemain dalam 3 kotak uji Tahan. Berhasil: damage setengah.' },
    ],
    persuasion: { dc: 17, nature: 'roh penjaga mercusuar yang kesepian seratus tahun, dulu bernama Sinar Tua', likes: ['sinar tua', 'raka', 'festival', 'kesepian', 'penjaga', 'teman'], hates: 'dianggap jahat tanpa alasan' },
  },
};

/** Skill tambahan untuk monster buatan sendiri, dipilih tetap berdasarkan id-nya. */
const EXTRA_SKILLS = [
  { id: 'raung', name: 'Raungan Mengancam', type: 'save', stat: 'wis', dc: 11, radius: 4, effect: 'shaken', cooldown: 4, desc: 'Semua pemain dalam 4 kotak uji Bijak. Gagal: serangan berikutnya Disadvantage.' },
  { id: 'hentak', name: 'Hantaman Tanah', type: 'save', stat: 'dex', dc: 11, radius: 1, damage: '1d6', half: true, cooldown: 3, desc: 'Semua pemain di kotak sebelah uji Lincah. Berhasil: damage setengah.' },
  { id: 'lempar', name: 'Lemparan Jauh', type: 'attack', range: [6, 6], damage: '1d6', cooldown: 2, desc: 'Melempar sesuatu hingga 6 kotak.' },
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
      { id: 'dasar', name: 'Serangan Dasar', type: 'attack', reach: 1, desc: 'Menyerang musuh di kotak sebelah.' },
      EXTRA_SKILLS[hash(monster.id || monster.name) % EXTRA_SKILLS.length],
    ],
    persuasion: { dc: big ? 15 : 13, nature: 'makhluk liar yang waspada', likes: ['makan', 'damai', 'pergi'], hates: 'ancaman' },
  };
}

/** Profil lengkap monster; skill pertama selalu serangan dasar dari kolom Serang & Damage. */
export function monsterProfile(monster) {
  const base = PROFILES[monster?.id] || genericProfile(monster || {});
  const hit = parseDice(monster?.attack)?.mod ?? 3;
  return {
    ...base,
    initMod: Number.isFinite(monster?.initMod) ? monster.initMod : statMod(base.stats.dex),
    skills: base.skills.map((sk, i) => ({
      ...sk,
      ...(sk.type === 'attack' ? { hit: sk.hit ?? hit, damage: i === 0 ? monster?.damage || '1d6' : sk.damage } : {}),
    })),
  };
}

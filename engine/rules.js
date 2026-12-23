import { statMod } from './notation.js';

// Istilah dan angka resmi dari SRD 5.2 "Playing the Game", dipakai bersama server dan tampilan.

export const STAT_NAME = { str: 'Kuat', dex: 'Lincah', con: 'Tahan', int: 'Pintar', wis: 'Bijak', cha: 'Pesona' };

/** 18 keahlian. `words` membantu mencocokkan nama uji yang ditulis GM. */
export const SKILLS = [
  { id: 'atletik', name: 'Atletik', stat: 'str', words: /atletik|athletic|memanjat|melompat|mendobrak|berenang/i, desc: 'Memanjat, melompat, berenang, mendobrak.' },
  { id: 'akrobat', name: 'Akrobat', stat: 'dex', words: /akrobat|acrobat|keseimbangan/i, desc: 'Menjaga keseimbangan dan gerakan akrobatik.' },
  { id: 'menyelinap', name: 'Menyelinap', stat: 'dex', words: /menyelinap|stealth|sembunyi|mengendap/i, desc: 'Bergerak diam-diam dan bersembunyi.' },
  { id: 'tangan-ringan', name: 'Tangan Ringan', stat: 'dex', words: /tangan ringan|sleight|copet|mencopet/i, desc: 'Mencopet dan menyembunyikan benda kecil.' },
  { id: 'arcana', name: 'Arcana', stat: 'int', words: /arcana|sihir kuno|ilmu sihir/i, desc: 'Mengingat pengetahuan tentang sihir.' },
  { id: 'investigasi', name: 'Investigasi', stat: 'int', words: /investigasi|investigation|menyelidiki|memeriksa/i, desc: 'Menyimpulkan cara kerja benda dan petunjuk.' },
  { id: 'sejarah', name: 'Sejarah', stat: 'int', words: /sejarah|history/i, desc: 'Mengingat peristiwa, tokoh, dan budaya.' },
  { id: 'alam', name: 'Alam', stat: 'int', words: /\balam\b|nature/i, desc: 'Mengenali tumbuhan, hewan, medan, dan cuaca.' },
  { id: 'agama', name: 'Agama', stat: 'int', words: /agama|religion/i, desc: 'Mengingat dewa, ritual, dan simbol suci.' },
  { id: 'persepsi', name: 'Persepsi', stat: 'wis', words: /persepsi|perception|mengamati|mendengar|mata jeli/i, desc: 'Menyadari hal yang mudah terlewat.' },
  { id: 'membaca-niat', name: 'Membaca Niat', stat: 'wis', words: /membaca niat|insight|wawasan|firasat|niat/i, desc: 'Menebak suasana hati dan niat seseorang.' },
  { id: 'pengobatan', name: 'Pengobatan', stat: 'wis', words: /pengobatan|medicine|medis|pertolongan/i, desc: 'Menstabilkan luka dan mengenali penyakit.' },
  { id: 'penanganan-hewan', name: 'Penanganan Hewan', stat: 'wis', words: /penanganan hewan|animal|hewan/i, desc: 'Menenangkan dan melatih hewan.' },
  { id: 'bertahan-hidup', name: 'Bertahan Hidup', stat: 'wis', words: /bertahan hidup|survival|melacak|jejak/i, desc: 'Melacak jejak dan membaca alam liar.' },
  { id: 'persuasi', name: 'Persuasi', stat: 'cha', words: /persuasi|persuasion|membujuk|diplomasi|negosiasi|menawar/i, desc: 'Meyakinkan dengan jujur dan sopan.' },
  { id: 'menipu', name: 'Menipu', stat: 'cha', words: /menipu|deception|berbohong|muslihat|menyamar/i, desc: 'Berbohong dan menyamar dengan meyakinkan.' },
  { id: 'intimidasi', name: 'Intimidasi', stat: 'cha', words: /intimidasi|intimidation|menggertak|mengancam/i, desc: 'Menggertak agar orang menurut.' },
  { id: 'pertunjukan', name: 'Pertunjukan', stat: 'cha', words: /pertunjukan|performance|bernyanyi|menari|musik/i, desc: 'Bernyanyi, menari, atau bercerita.' },
];

/** Alat pencuri bukan keahlian, tapi memakai bonus mahir bila karakternya terlatih (semua Rogue). */
const TOOLS = [{ id: 'alat-pencuri', name: 'Alat Pencuri', stat: 'dex', words: /membobol|gembok|alat pencuri|thieves/i }];

export const skillById = (id) => SKILLS.find((s) => s.id === id) || null;

const STAT_WORDS = [
  ['str', /kuat|strength/i],
  ['dex', /lincah|dexterity/i],
  ['con', /tahan|constitution/i],
  ['int', /pintar|intelligence/i],
  ['wis', /bijak|wisdom/i],
  ['cha', /pesona|charisma/i],
];

/** Cocokkan nama uji dari GM ("Pintar (Investigasi)") ke keahlian dan stat resminya. */
export function matchCheck(text) {
  const t = String(text || '');
  const inside = t.match(/\(([^)]+)\)/)?.[1] || '';
  const list = [...TOOLS, ...SKILLS];
  const skill = list.find((s) => inside && s.words.test(inside)) || list.find((s) => s.words.test(t)) || null;
  const stat = STAT_WORDS.find(([, re]) => re.test(t))?.[0] || skill?.stat || null;
  return stat ? { skill, stat, label: skill ? `${STAT_NAME[stat]} (${skill.name})` : STAT_NAME[stat] } : null;
}

export const proficiency = (char) => 2 + Math.floor((Math.max(1, Number(char?.level) || 1) - 1) / 4);

const DEFAULT_SAVES = {
  barbarian: 'str con', bard: 'dex cha', cleric: 'wis cha', druid: 'int wis', fighter: 'str con', monk: 'str dex',
  paladin: 'wis cha', ranger: 'str dex', rogue: 'dex int', sorcerer: 'con cha', warlock: 'wis cha', wizard: 'int wis',
};
const DEFAULT_SKILLS = {
  barbarian: 'atletik persepsi intimidasi', bard: 'pertunjukan persuasi menipu membaca-niat', cleric: 'agama pengobatan membaca-niat',
  druid: 'alam penanganan-hewan persepsi', fighter: 'atletik persepsi intimidasi', monk: 'akrobat menyelinap membaca-niat',
  paladin: 'atletik persuasi intimidasi', ranger: 'bertahan-hidup persepsi menyelinap', rogue: 'menyelinap tangan-ringan akrobat investigasi',
  sorcerer: 'arcana persuasi', warlock: 'arcana menipu', wizard: 'arcana sejarah investigasi',
};
const classKey = (char) => String(char?.className || '').trim().toLowerCase();

export const saveProfs = (char) => (Array.isArray(char?.saveProfs) ? char.saveProfs : (DEFAULT_SAVES[classKey(char)] || '').split(' ').filter(Boolean));
export const skillProfs = (char) => (Array.isArray(char?.skillProfs) ? char.skillProfs : (DEFAULT_SKILLS[classKey(char)] || '').split(' ').filter(Boolean));
const expertise = (char) => (Array.isArray(char?.expertise) ? char.expertise : []);

/** 0 = tidak terlatih, 1 = terlatih, 2 = ahli (bonus terlatih dua kali). */
export const skillRank = (char, skillId) =>
  skillId === 'alat-pencuri' && classKey(char) === 'rogue' ? 1 : (expertise(char).includes(skillId) ? 2 : skillProfs(char).includes(skillId) ? 1 : 0);

/** Bonus uji kemampuan. Server yang menghitungnya, bukan GM. */
export function checkBonus(char, { skill = null, stat }) {
  return statMod(char?.stats?.[stat || skill?.stat]) + (skill ? skillRank(char, skill.id) * proficiency(char) : 0);
}

export const passivePerception = (char) => 10 + checkBonus(char, { skill: skillById('persepsi'), stat: 'wis' });

export const saveBonus = (char, stat) => statMod(char?.stats?.[stat]) + (saveProfs(char).includes(stat) ? proficiency(char) : 0);

export const hasTrait = (char, id) => (char?.traits || []).some((t) => (t?.id || t) === id);

/**
 * Tingkat sulit. Skala resminya 5/10/15/20/25/30; untuk pemula bawaannya 10 dan paling tinggi 20.
 * Angka apa pun dari GM dibulatkan ke anak tangga terdekat, condong ke yang lebih mudah.
 */
export const DC_LADDER = [
  { dc: 5, name: 'Sangat mudah' },
  { dc: 10, name: 'Mudah' },
  { dc: 15, name: 'Sedang' },
  { dc: 20, name: 'Sulit' },
];
export const snapDc = (raw) => snapDcOr(raw, 10);
/** Sama seperti snapDc, dengan DC bawaan sendiri bila GM tidak menulis angka (petualangan sulit: 15). */
export function snapDcOr(raw, fallback) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return n <= 7 ? 5 : n <= 13 ? 10 : n <= 18 ? 15 : 20;
}
export const dcName = (dc) => [...DC_LADDER].reverse().find((s) => dc >= s.dc)?.name || DC_LADDER[0].name;

export const DAMAGE_TYPES = {
  tebas: 'tebas', tusuk: 'tusuk', tumpul: 'tumpul', api: 'api', dingin: 'dingin', petir: 'petir', guntur: 'guntur',
  asam: 'asam', racun: 'racun', cahaya: 'cahaya', nekrotik: 'nekrotik', psikis: 'psikis', gaya: 'gaya',
};
export const WEAPON_TYPES = ['tebas', 'tusuk', 'tumpul'];

/** Urutan resmi: kebal, lalu tahan (setengah, dibulatkan ke bawah), lalu lemah (dua kali). */
export function applyDamageType(amount, type, { resist = [], vulnerable = [], immune = [] } = {}) {
  if (immune.includes(type)) return { amount: 0, note: 'kebal' };
  let dmg = amount;
  let note = '';
  if (resist.includes(type)) {
    dmg = Math.floor(dmg / 2);
    note = 'tahan';
  }
  if (vulnerable.includes(type)) {
    dmg *= 2;
    note = note ? '' : 'lemah';
  }
  return { amount: dmg, note };
}

export const CONDITIONS = {
  tiarap: { name: 'Tiarap', desc: 'Serangannya Disadvantage. Diserang dari sebelah Advantage, dari jauh Disadvantage. Bangkit otomatis di awal giliran dengan setengah jatah gerak.' },
  terjerat: { name: 'Terjerat', desc: 'Tidak bisa bergerak. Serangan dan dadu bertahan Lincahnya Disadvantage, dan diserang dengan Advantage.' },
  takut: { name: 'Takut', desc: 'Serangan dan ujinya Disadvantage, dan tidak bisa mendekati sumber rasa takutnya.' },
  buta: { name: 'Buta', desc: 'Serangannya Disadvantage dan diserang dengan Advantage.' },
  keracunan: { name: 'Keracunan', desc: 'Serangan dan ujinya Disadvantage.' },
  tersembunyi: { name: 'Tersembunyi', desc: 'Serangan berikutnya Advantage dan diserang dengan Disadvantage. Berakhir setelah menyerang atau ketahuan.' },
  pingsan: { name: 'Pingsan', desc: 'HP 0. Tidak bisa beraksi dan melempar dadu penyelamat di awal giliran.' },
};

/** Istilah lain untuk kamus aturan di layar pemain. */
export const GLOSSARY = [
  ['Aksi', 'Satu kali tiap giliran: menyerang, sihir, Lari, Mundur aman, Bertahan, Bantu, Sembunyi, Siaga, atau aksi bebas.'],
  ['Aksi bonus', 'Satu kali tiap giliran, hanya untuk skill yang menyebutnya.'],
  ['Reaksi', 'Satu kali sampai awal giliranmu berikutnya: memukul musuh yang pergi dari sebelahmu, atau serangan Siaga.'],
  ['Advantage / Disadvantage', 'Lempar dua D20, ambil yang tertinggi / terendah. Bila punya keduanya, saling menghapus.'],
  ['Perlindungan', 'Separuh +2 AC, tiga perempat +5 AC. Juga menambah dadu bertahan Lincah.'],
  ['Medan sulit', 'Semak, puing, tangga. Tiap kotak memakai 2 jatah gerak.'],
  ['Semak lebat', 'Medan sulit yang menutupi pandangan: bisa dipakai bersembunyi, dan sulit ditembak dari jauh.'],
  ['Dadu penyelamat', 'Saat HP 0: 10 ke atas berhasil. Tiga berhasil = stabil, tiga gagal = tumbang sampai pertarungan selesai. Angka 20 langsung sadar.'],
  ['HP sementara', 'Terkuras lebih dulu sebelum HP. Tidak bisa ditumpuk atau dipulihkan.'],
  ['Tahan / Lemah / Kebal', 'Damage jenis itu menjadi setengah / dua kali / nol.'],
  ['Inspirasi Heroik', 'Hadiah dari GM. Lempar ulang satu D20 yang gagal.'],
  ['Melumpuhkan', 'Pukulan jarak dekat terakhir boleh membuat musuh pingsan, bukan mati.'],
];

import { statMod } from './notation.js';
import { classById } from './heroes.js';
import { SKILLS, skillById } from './rules.js';

// EXP dan naik level Lv 2–5 (SRD 5.2, disederhanakan). Dipakai bersama oleh server dan tampilan.
// Pemain memilih satu pilihan tiap naik level; bagian otomatis (HP, jatah mantra, serangan ekstra)
// dihitung di sini supaya server dan kartu "Naik Level" selalu sama.

export const MAX_LEVEL = 5;
/** EXP minimal untuk tiap level (tabel resmi). */
export const XP_FOR_LEVEL = { 1: 0, 2: 300, 3: 900, 4: 2700, 5: 6500 };

export const levelForXp = (xp) => {
  const n = Number(xp) || 0;
  return [5, 4, 3, 2].find((lv) => n >= XP_FOR_LEVEL[lv]) || 1;
};

/** Level berikutnya yang menunggu dipilih, atau null. */
export function pendingLevel(char) {
  const level = Math.max(1, Number(char?.level) || 1);
  if (level >= MAX_LEVEL) return null;
  return levelForXp(char?.xp) > level ? level + 1 : null;
}

/** Kemajuan menuju level berikutnya, untuk bilah EXP. */
export function xpProgress(char) {
  const level = Math.max(1, Number(char?.level) || 1);
  const xp = Number(char?.xp) || 0;
  if (level >= MAX_LEVEL) return { xp, from: XP_FOR_LEVEL[MAX_LEVEL], to: null, pct: 100 };
  const from = XP_FOR_LEVEL[level];
  const to = XP_FOR_LEVEL[level + 1];
  return { xp, from, to, pct: Math.max(0, Math.min(100, Math.round(((xp - from) / (to - from)) * 100))) };
}

const STAT_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const STAT_LABEL = { str: 'Kuat', dex: 'Lincah', con: 'Tahan', int: 'Pintar', wis: 'Bijak', cha: 'Pesona' };

const FULL_CASTERS = ['Bard', 'Cleric', 'Druid', 'Sorcerer', 'Wizard'];
const MARTIAL_EXTRA = ['Barbarian', 'Fighter', 'Monk', 'Paladin', 'Ranger'];
/** Jatah mantra bersama per level. */
const SLOTS = {
  full: { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6 },
  half: { 1: 2, 2: 2, 3: 3, 4: 3, 5: 4 },
  pact: { 1: 1, 2: 2, 3: 2, 4: 2, 5: 2 },
};
/** Jatah skill khas kelas per level (selain mantra bersama). */
const CLASS_USES = {
  amarah: { 1: 2, 2: 2, 3: 3, 4: 3, 5: 3 },
  'napas-kedua': { 1: 2, 2: 2, 3: 2, 4: 3, 5: 3 },
  'divine-smite': SLOTS.half,
  'api-penyembuh-infernal': SLOTS.half,
  'tanda-pemburu': SLOTS.half,
  'kutukan-hex': SLOTS.pact,
  'zirah-agathys': SLOTS.pact,
};

const sk = (id, name, category, icon, accent, damage, range, info, description, uses = -1) => ({
  id, name, category, icon, accent, damage, range, info, description, uses, usesMax: uses,
});

/** Skill baru yang bisa dipilih saat naik level. Aturannya ada di engine/skills.js dengan id yang sama. */
export const NEW_SKILLS = {
  'berkat-sumpah': sk('berkat-sumpah', 'Berkat Sumpah', 'SIHIR LEVEL 1', '✧', 'gold', '+1d6', '30 ft', 'Aksi bonus · semangati pasangan', 'Doa singkat untuk pasanganmu: lemparan D20 berikutnya yang nyaris gagal ditambah 1d6.', 2),
  'hantaman-membara': sk('hantaman-membara', 'Hantaman Membara', 'SIHIR SERANG LEVEL 1', '✹', 'crimson', '+1d6', 'Melee', 'Aksi bonus · +1d6 api', 'Setelah serangan jarak dekatmu kena, bilahmu menyala dan menambah 1d6 damage api.', 2),
  'tanda-penghakiman': sk('tanda-penghakiman', 'Tanda Penghakiman', 'SUMPAH · PENGHAKIMAN', '☼', 'gold', '+1d6', '60 ft', 'Aksi bonus · tandai musuh', 'Tandai satu musuh dengan cahaya sumpah. Tiap seranganmu yang kena menambah 1d6 damage cahaya.', 2),
  'perisai-iman': sk('perisai-iman', 'Perisai Iman', 'SUMPAH · PERLINDUNGAN', '⛨', 'blue', '6 HP', 'Diri', 'Aksi bonus · HP sementara', 'Cahaya sumpah menyelimutimu: 6 HP sementara, dan musuh yang memukulmu dari dekat terbakar 6 damage cahaya.', 2),
  'langkah-bayangan': sk('langkah-bayangan', 'Langkah Bayangan', 'TIPU MUSLIHAT', '◐', 'purple', 'Teleport 4 kotak', '20 ft', 'Aksi bonus · pindah seketika', 'Lenyap di satu bayangan lalu muncul di bayangan lain hingga 4 kotak jauhnya, tanpa memancing serangan.', 2),
  'tanda-maut': sk('tanda-maut', 'Tanda Maut', 'PEMBUNUH BAYANGAN', '✠', 'crimson', '+1d6', '60 ft', 'Aksi bonus · tandai mangsa', 'Pilih satu mangsa. Tiap seranganmu yang kena menambah 1d6 damage tusuk.', 2),
  'tangan-cepat': sk('tangan-cepat', 'Tangan Cepat', 'PENCURI', '✋', 'gold', 'Pasif', 'Diri', 'Barang dipakai sebagai aksi bonus', 'Jemarimu secepat kilat: memakai ramuan atau barang di tas dalam pertarungan cukup dengan aksi bonus.'),
  'sinar-beku': sk('sinar-beku', 'Sinar Beku', 'SIHIR · PENIPU ARKANA', '❄', 'blue', '1d8', '60 ft', 'Musuh jadi lambat', 'Sinar dingin dari ujung jari. Bila kena, gerak musuh berkurang 2 kotak.'),
  'refleks-kilat': sk('refleks-kilat', 'Refleks Kilat', 'PASIF', '↯', 'blue', 'Pasif', 'Diri', 'Sekali tiap ronde · damage setengah', 'Saat serangan musuh mengenaimu, kamu memakai reaksi untuk berkelit: damage serangan itu jadi setengah.'),
  'lonjakan-aksi': sk('lonjakan-aksi', 'Lonjakan Aksi', 'KEKUATAN PETARUNG', '⚡', 'gold', '+1 aksi', 'Diri', 'Sekali tiap istirahat · aksi tambahan', 'Dorong dirimu melampaui batas: dapatkan satu aksi lagi di giliran ini.', 1),
};

const hasSkill = (char, id) => (char?.skills || []).some((s) => s.id === id);
const skillName = (char, id) => (char?.skills || []).find((s) => s.id === id)?.name || NEW_SKILLS[id]?.name || id;

/** Bagian otomatis saat naik ke `to`. Pemain tidak perlu memilihnya. */
function autoGains(char, to) {
  const cls = classById(char?.className);
  const out = [];
  const con = statMod(char?.stats?.con);
  const die = cls?.hitDie || 8;
  out.push({ kind: 'hp', amount: Math.max(1, Math.floor(die / 2) + 1 + con), text: `HP maksimal +${Math.max(1, Math.floor(die / 2) + 1 + con)}` });
  if (to === 5) out.push({ kind: 'note', text: 'Bonus keahlian naik jadi +3' });

  const id = cls?.id || char?.className;
  const pool = FULL_CASTERS.includes(id) ? SLOTS.full : null;
  for (const s of char?.skills || []) {
    const table = CLASS_USES[s.id] || (pool && s.usesMax > 0 && isSlotSkill(s.id) ? pool : null);
    if (table && table[to] > (Number(s.usesMax) || 0)) out.push({ kind: 'uses', skillId: s.id, set: table[to], text: `${s.name}: jatah jadi ${table[to]}` });
  }
  if (hasSkill(char, 'lay-on-hands')) out.push({ kind: 'uses', skillId: 'lay-on-hands', set: 5 * to, damage: `+${5 * to} HP`, text: `Sentuhan Penyembuh: kolam ${5 * to} HP` });
  if (hasSkill(char, 'sneak-attack')) {
    const dice = Math.ceil(to / 2);
    const now = Math.ceil((to - 1) / 2);
    if (dice > now) out.push({ kind: 'damage', skillId: 'sneak-attack', damage: `+${dice}d6`, text: `Serangan Diam-diam jadi ${dice}d6` });
  }
  if (/rogue/i.test(id) && to === 2) out.push({ kind: 'note', text: 'Aksi Licik: Lari, Mundur Aman, atau Sembunyi sebagai aksi bonus' });
  if (/rogue/i.test(id) && to === 5) out.push({ kind: 'skill', skill: NEW_SKILLS['refleks-kilat'], text: 'Refleks Kilat: damage serangan pertama tiap ronde jadi setengah' });
  if (id === 'Fighter' && to === 2) out.push({ kind: 'skill', skill: NEW_SKILLS['lonjakan-aksi'], text: 'Lonjakan Aksi: satu aksi tambahan sekali tiap istirahat' });
  if (MARTIAL_EXTRA.includes(id) && to === 5) out.push({ kind: 'trait', trait: EXTRA_ATTACK, text: 'Serangan Ekstra: menyerang 2 kali dengan satu aksi' });
  if (to === 5) {
    for (const s of char?.skills || []) {
      if (isCantrip(s)) out.push({ kind: 'damage', skillId: s.id, damage: doubleDie(s.damage), text: `${s.name} jadi ${doubleDie(s.damage)}` });
    }
  }
  return out;
}

export const EXTRA_ATTACK = { id: 'serangan-ekstra', name: 'Serangan Ekstra', desc: 'Menyerang dua kali tiap memakai aksi Serang.' };

const SLOT_SKILLS = ['bisikan-sumbang', 'kata-penyembuh', 'petir-penuntun', 'penyembuh-luka', 'gelombang-guntur', 'tangan-membara', 'rudal-sihir', 'bola-warna', 'sinar-membara', 'pecah-guntur', 'langkah-kabut'];
const isSlotSkill = (id) => SLOT_SKILLS.includes(id);
const CANTRIPS = ['ejekan-tajam', 'api-suci', 'nyala-api', 'percikan-sihir', 'ledakan-eldritch', 'baut-api', 'sinar-beku'];
const isCantrip = (s) => CANTRIPS.includes(s.id) && /^1d\d+$/.test(String(s.damage || '').trim());
const doubleDie = (dmg) => String(dmg).replace(/^1d/, '2d');

const asi = [
  { id: 'asi-2', title: '+2 satu stat', desc: 'Naikkan satu stat sebesar 2 (maksimal 20).', needs: 'stat1' },
  { id: 'asi-11', title: '+1 dua stat', desc: 'Naikkan dua stat berbeda masing-masing 1 (maksimal 20).', needs: 'stat2' },
];
const prof = { id: 'keahlian-baru', title: 'Keahlian Baru', desc: 'Pilih satu keahlian baru, misalnya Persepsi atau Menyelinap.', needs: 'prof' };
const expertise = { id: 'keahlian-ganda', title: 'Keahlian Ganda', desc: 'Bonus satu keahlian yang sudah kamu kuasai jadi dua kali lipat.', needs: 'expertise' };
const learn = (id, extra = '') => ({ id: `skill:${id}`, title: NEW_SKILLS[id].name, desc: `${NEW_SKILLS[id].description}${extra}`, skillId: id });
const moreUses = (char, id, by = 1) => ({ id: `uses:${id}`, title: `+${by} jatah ${skillName(char, id)}`, desc: `${skillName(char, id)} bisa dipakai ${by} kali lebih banyak sebelum istirahat.`, skillId: id, by });

/** Pilihan per kelas. Kelas yang tidak tercantum memakai pilihan umum. */
const CLASS_CHOICES = {
  Paladin: {
    2: (c) => [{ id: 'gaya-bertahan', title: 'Gaya Bertahan', desc: 'Gaya bertarung bertahan: AC +1 selamanya.' }, learn('berkat-sumpah'), learn('hantaman-membara')],
    3: (c) => [learn('tanda-penghakiman', ' (Sumpah Penghakiman)'), learn('perisai-iman', ' (Sumpah Perlindungan)'), moreUses(c, 'divine-smite')],
    5: (c) => [moreUses(c, hasSkill(c, 'api-penyembuh-infernal') ? 'api-penyembuh-infernal' : 'lay-on-hands', hasSkill(c, 'api-penyembuh-infernal') ? 1 : 5), hasSkill(c, 'clouds-jaunt') ? moreUses(c, 'clouds-jaunt') : learn('berkat-sumpah'), prof],
  },
  Rogue: {
    2: (c) => [learn('langkah-bayangan'), expertise, prof],
    3: (c) => [learn('tangan-cepat', ' (Jalan Pencuri)'), learn('tanda-maut', ' (Jalan Pembunuh)'), learn('sinar-beku', ' (Jalan Penipu Arkana)')],
    5: (c) => [expertise, prof, hasSkill(c, 'langkah-bayangan') ? moreUses(c, 'langkah-bayangan') : learn('langkah-bayangan')],
  },
};

function genericChoices(char) {
  const limited = (char?.skills || []).filter((s) => Number(s.usesMax) > 0 && !['lay-on-hands'].includes(s.id)).slice(0, 2);
  const list = limited.map((s) => moreUses(char, s.id));
  list.push(prof);
  if (list.length < 3) list.push(expertise);
  return list.slice(0, 3);
}

/** Pilihan saat naik ke `to`: kartu "Naik Level" menampilkan ini. */
export function levelChoices(char, to) {
  if (to === 4) return asi;
  const table = CLASS_CHOICES[classById(char?.className)?.id || char?.className];
  const list = table?.[to] ? table[to](char) : genericChoices(char);
  // Skill yang sudah dimiliki tidak ditawarkan lagi
  return list.filter((ch) => !ch.skillId || !String(ch.id).startsWith('skill:') || !hasSkill(char, ch.skillId));
}

/** Rencana naik level lengkap, atau null bila belum cukup EXP. */
export function levelUpPlan(char) {
  const to = pendingLevel(char);
  if (!to) return null;
  return {
    to,
    auto: autoGains(char, to).map((g) => g.text),
    choices: levelChoices(char, to),
    profOptions: SKILLS.filter((s) => !(char?.skillProfs || []).includes(s.id)).map((s) => ({ id: s.id, name: s.name })),
    expertiseOptions: SKILLS.filter((s) => (char?.skillProfs || []).includes(s.id) && !(char?.expertise || []).includes(s.id)).map((s) => ({ id: s.id, name: s.name })),
  };
}

export class LevelError extends Error {}

function bumpStat(stats, key, by) {
  if (!STAT_KEYS.includes(key)) throw new LevelError('Pilih stat yang valid.');
  if ((stats[key] || 10) + by > 20) throw new LevelError(`${STAT_LABEL[key]} sudah maksimal 20.`);
  stats[key] = (stats[key] || 10) + by;
}

/**
 * Naikkan satu level. `pick` = { choiceId, stats?: [stat] , skillId? } dari kartu Naik Level.
 * Mengembalikan lembar baru dan ringkasan untuk chat.
 */
export function applyLevelUp(char, pick = {}) {
  const to = pendingLevel(char);
  if (!to) throw new LevelError('EXP belum cukup untuk naik level.');
  const choice = levelChoices(char, to).find((c) => c.id === pick.choiceId);
  if (!choice) throw new LevelError('Pilih salah satu kemampuan baru.');

  const next = structuredClone(char);
  next.skills = (next.skills || []).map((s) => ({ ...s }));
  next.stats = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, ...(next.stats || {}) };
  const gained = [];
  const hpBefore = Number(next.hpMax) || 1;

  for (const g of autoGains(char, to)) {
    if (g.kind === 'hp') {
      next.hpMax = hpBefore + g.amount;
      next.hp = Math.min(next.hpMax, (Number(next.hp) || 0) + g.amount);
    } else if (g.kind === 'uses') {
      next.skills = next.skills.map((s) => (s.id === g.skillId ? { ...s, usesMax: g.set, uses: Math.min(g.set, Math.max(0, Number(s.uses) || 0) + Math.max(0, g.set - (Number(s.usesMax) || 0))), ...(g.damage ? { damage: g.damage } : {}) } : s));
    } else if (g.kind === 'damage') {
      next.skills = next.skills.map((s) => (s.id === g.skillId ? { ...s, damage: g.damage } : s));
    } else if (g.kind === 'skill' && !next.skills.some((s) => s.id === g.skill.id)) {
      next.skills.push({ ...g.skill });
    } else if (g.kind === 'trait' && !(next.traits || []).some((t) => t.id === g.trait.id)) {
      next.traits = [...(next.traits || []), g.trait];
    }
    gained.push(g.text);
  }

  if (choice.id === 'asi-2' || choice.id === 'asi-11') {
    const keys = pick.stats || [];
    if (choice.id === 'asi-2') bumpStat(next.stats, keys[0], 2);
    else {
      if (keys.length < 2 || keys[0] === keys[1]) throw new LevelError('Pilih dua stat yang berbeda.');
      bumpStat(next.stats, keys[0], 1);
      bumpStat(next.stats, keys[1], 1);
    }
    // Tahan naik: HP maksimal ikut naik untuk semua level
    const conGain = statMod(next.stats.con) - statMod(char.stats?.con);
    if (conGain > 0) {
      next.hpMax += conGain * to;
      next.hp += conGain * to;
    }
    const cls = classById(next.className);
    if (cls && !cls.heavy && cls.ac) {
      const m = Object.fromEntries(Object.entries(next.stats).map(([k, v]) => [k, statMod(v)]));
      const before = Object.fromEntries(Object.entries(char.stats || {}).map(([k, v]) => [k, statMod(v)]));
      next.ac = (Number(next.ac) || 10) + (cls.ac(m) - cls.ac(before));
    }
    gained.push(choice.id === 'asi-2' ? `${STAT_LABEL[keys[0]]} +2` : `${STAT_LABEL[keys[0]]} +1, ${STAT_LABEL[keys[1]]} +1`);
  } else if (choice.id === 'gaya-bertahan') {
    next.ac = (Number(next.ac) || 10) + 1;
    next.traits = [...(next.traits || []), { id: 'gaya-bertahan', name: 'Gaya Bertahan', desc: 'AC +1 dari gaya bertarung bertahan.' }];
    gained.push('Gaya Bertahan: AC +1');
  } else if (choice.id === 'keahlian-baru') {
    if (!skillById(pick.skillId) || (next.skillProfs || []).includes(pick.skillId)) throw new LevelError('Pilih keahlian baru yang belum dikuasai.');
    next.skillProfs = [...(next.skillProfs || []), pick.skillId];
    gained.push(`Keahlian baru: ${skillById(pick.skillId).name}`);
  } else if (choice.id === 'keahlian-ganda') {
    if (!(next.skillProfs || []).includes(pick.skillId) || (next.expertise || []).includes(pick.skillId)) throw new LevelError('Pilih keahlian yang sudah dikuasai.');
    next.expertise = [...(next.expertise || []), pick.skillId];
    gained.push(`Keahlian ganda: ${skillById(pick.skillId).name}`);
  } else if (String(choice.id).startsWith('skill:')) {
    next.skills.push({ ...NEW_SKILLS[choice.skillId] });
    gained.push(`Skill baru: ${NEW_SKILLS[choice.skillId].name}`);
  } else if (String(choice.id).startsWith('uses:')) {
    next.skills = next.skills.map((s) =>
      s.id === choice.skillId ? { ...s, usesMax: (Number(s.usesMax) || 0) + choice.by, uses: (Number(s.uses) || 0) + choice.by } : s
    );
    gained.push(choice.title);
  }

  next.level = to;
  next.levelLog = [...(char.levelLog || []), { level: to, choiceId: choice.id, ...(pick.stats ? { stats: pick.stats } : {}), ...(pick.skillId ? { skillId: pick.skillId } : {}) }];
  return { char: next, level: to, gained, choice: choice.title };
}

/** EXP per pemain untuk mengalahkan monster: bos dan penjaga bernilai lebih. */
export const MONSTER_XP_FALLBACK = (monster) => {
  const hp = Number(monster?.hpMax) || 10;
  return hp >= 60 ? 600 : hp >= 40 ? 350 : hp >= 25 ? 200 : hp >= 15 ? 100 : 50;
};

/** Tambah EXP ke lembar karakter. Mengembalikan lembar baru dan apakah ada level yang menunggu. */
export function addXp(char, amount) {
  const xp = Math.max(0, (Number(char?.xp) || 0) + Math.max(0, Math.round(Number(amount) || 0)));
  const next = { ...char, xp };
  return { char: next, ready: pendingLevel(next) };
}

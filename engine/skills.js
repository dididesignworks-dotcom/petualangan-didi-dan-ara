import { formatDice, parseDice, signed, statMod } from './notation.js';
import { DAMAGE_TYPES, proficiency } from './rules.js';

export { proficiency, saveBonus } from './rules.js';

// Klasifikasi skill & item, dipakai bersama oleh server dan tampilan pemain

/**
 * Aturan pasti untuk skill bawaan. Kuncinya id skill, jadi nama tampilannya bebas diganti.
 *   role    attack | save | heal | rider | teleport | passive | utility
 *           rage | mark | inspire | innate | ward | adrenaline  (penguat, lihat combat.js)
 *   reach   jangkauan jarak dekat (kotak) · range = [normal, maksimal] jarak jauh (kotak)
 *   cost    'action' | 'bonus'
 *   stat    'str' | 'dex' | 'fin' (Kuat atau Lincah, ambil terbaik) | 'spell' | stat lain
 *   pool    skill sepool berbagi jatah pemakaian yang sama (slot mantra)
 *   short   jatah yang kembali saat istirahat singkat (selain itu hanya pulih saat istirahat panjang)
 *   save    stat yang dipakai musuh untuk bertahan · area = musuh di sebelah target ikut kena
 */
const RULES = {
  // Paladin & Goliath
  'longsword-sap': { role: 'attack', reach: 1, stat: 'str', type: 'tebas', mastery: 'sap' },
  'javelin-slow': { role: 'attack', reach: 1, range: [6, 24], stat: 'str', type: 'tusuk', mastery: 'slow' },
  'api-penyembuh-infernal': { role: 'heal', reach: 1, cost: 'action' },
  'divine-smite': { role: 'rider', cost: 'bonus', meleeOnly: true, type: 'cahaya' },
  'clouds-jaunt': { role: 'teleport', cost: 'bonus', range: [6, 6] },
  'lay-on-hands': { role: 'heal', reach: 1, cost: 'bonus' },
  'savage-attacker': { role: 'passive', passive: 'savage' },
  // Rogue
  'shortsword-vex': { role: 'attack', reach: 1, stat: 'fin', type: 'tusuk', mastery: 'vex', finesse: true, light: true },
  'dagger-nick': { role: 'attack', reach: 1, range: [4, 12], stat: 'fin', type: 'tusuk', mastery: 'nick', finesse: true, light: true },
  'shortbow-shadow': { role: 'attack', range: [16, 64], stat: 'dex', type: 'tusuk', finesse: true },
  'sneak-attack': { role: 'passive', passive: 'sneak' },
  prestidigitation: { role: 'utility' },
  'expertise-thieves-cant': { role: 'utility' },
  'fey-ancestry-trance': { role: 'utility' },
  // Barbarian
  'kapak-besar': { role: 'attack', reach: 1, stat: 'str', type: 'tebas', mastery: 'cleave' },
  'kapak-lempar': { role: 'attack', reach: 1, range: [4, 12], stat: 'str', type: 'tebas', mastery: 'vex', light: true },
  amarah: { role: 'rage', cost: 'bonus', selfOnly: true, short: 1 },
  // Bard
  belati: { role: 'attack', reach: 1, range: [4, 12], stat: 'fin', type: 'tusuk', finesse: true, light: true },
  'ejekan-tajam': { role: 'save', range: [12, 12], save: 'wis', type: 'psikis', effect: 'sap' },
  'bisikan-sumbang': { role: 'save', range: [12, 12], save: 'wis', type: 'psikis', half: true, pool: 'slot' },
  'inspirasi-bard': { role: 'inspire', cost: 'bonus', range: [12, 12] },
  'kata-penyembuh': { role: 'heal', cost: 'bonus', range: [12, 12], pool: 'slot' },
  // Cleric
  gada: { role: 'attack', reach: 1, stat: 'str', type: 'tumpul' },
  'api-suci': { role: 'save', range: [12, 12], save: 'dex', type: 'cahaya', ignoresCover: true },
  'penyembuh-luka': { role: 'heal', reach: 1, pool: 'slot' },
  'petir-penuntun': { role: 'attack', range: [24, 24], stat: 'spell', type: 'cahaya', mastery: 'guide', pool: 'slot' },
  // Druid
  'tongkat-alam': { role: 'attack', reach: 1, stat: 'wis', type: 'tumpul' },
  'nyala-api': { role: 'attack', range: [12, 12], stat: 'spell', type: 'api' },
  'gelombang-guntur': { role: 'save', range: [3, 3], save: 'con', type: 'guntur', half: true, area: true, pool: 'slot' },
  // Fighter
  'pedang-besar': { role: 'attack', reach: 1, stat: 'str', type: 'tebas', mastery: 'graze' },
  'napas-kedua': { role: 'heal', cost: 'bonus', selfOnly: true, short: 1 },
  // Monk
  'pukulan-bela-diri': { role: 'attack', reach: 1, stat: 'dex', type: 'tumpul' },
  'tombak-lempar': { role: 'attack', reach: 1, range: [4, 12], stat: 'dex', type: 'tusuk' },
  'pukulan-beruntun': { role: 'attack', cost: 'bonus', reach: 1, stat: 'dex', type: 'tumpul' },
  // Ranger
  'busur-panjang': { role: 'attack', range: [30, 120], stat: 'dex', type: 'tusuk', mastery: 'slow' },
  'golok-ganda': { role: 'attack', reach: 1, stat: 'fin', type: 'tebas', mastery: 'nick', finesse: true, light: true },
  'tanda-pemburu': { role: 'mark', cost: 'bonus', range: [18, 18], type: 'gaya' },
  // Sorcerer
  'percikan-sihir': { role: 'attack', range: [24, 24], stat: 'spell', type: 'api' },
  'tangan-membara': { role: 'save', range: [3, 3], save: 'dex', type: 'api', half: true, area: true, pool: 'slot' },
  'sihir-bawaan': { role: 'innate', cost: 'bonus', selfOnly: true },
  // Warlock
  'ledakan-eldritch': { role: 'attack', range: [24, 24], stat: 'spell', type: 'gaya' },
  'kutukan-hex': { role: 'mark', cost: 'bonus', range: [18, 18], type: 'nekrotik', pool: 'slot', short: 9 },
  'zirah-agathys': { role: 'ward', cost: 'bonus', selfOnly: true, type: 'dingin', pool: 'slot', short: 9 },
  // Wizard & Tiefling
  'baut-api': { role: 'attack', range: [24, 24], stat: 'spell', type: 'api' },
  'sinar-beku': { role: 'attack', range: [12, 12], stat: 'spell', type: 'dingin', mastery: 'slow' },
  'rudal-sihir': { role: 'attack', range: [24, 24], stat: 'spell', type: 'gaya', autoHit: true, pool: 'slot' },
  // Nimbus (Wizard Evoker)
  'bola-warna': { role: 'attack', range: [18, 18], stat: 'spell', type: 'api', pool: 'slot' },
  'sinar-membara': { role: 'attack', range: [24, 24], stat: 'spell', type: 'api', pool: 'slot' },
  'pecah-guntur': { role: 'save', range: [12, 12], save: 'con', type: 'guntur', half: true, area: true, pool: 'slot' },
  'langkah-kabut': { role: 'teleport', cost: 'bonus', range: [6, 6], pool: 'slot' },
  'mantra-utilitas': { role: 'utility' },
  // Dragonborn & Orc
  'napas-naga': { role: 'save', range: [3, 3], save: 'dex', dcStat: 'con', half: true, area: true },
  'ledakan-adrenalin': { role: 'adrenaline', cost: 'bonus', selfOnly: true },
  'ketahanan-orc': { role: 'passive', passive: 'relentless' },
  // Pilihan naik level (engine/leveling.js)
  'berkat-sumpah': { role: 'inspire', cost: 'bonus', range: [6, 6] },
  'hantaman-membara': { role: 'rider', cost: 'bonus', meleeOnly: true, type: 'api' },
  'tanda-penghakiman': { role: 'mark', cost: 'bonus', range: [12, 12], type: 'cahaya' },
  'perisai-iman': { role: 'ward', cost: 'bonus', selfOnly: true, type: 'cahaya' },
  'langkah-bayangan': { role: 'teleport', cost: 'bonus', range: [4, 4] },
  'tanda-maut': { role: 'mark', cost: 'bonus', range: [12, 12], type: 'tusuk' },
  'tangan-cepat': { role: 'passive', passive: 'fasthands' },
  'refleks-kilat': { role: 'passive', passive: 'uncanny' },
  'lonjakan-aksi': { role: 'surge', cost: 'free', selfOnly: true, short: 1 },
};

const label = (sk) => `${sk?.name || ''} ${sk?.category || ''} ${sk?.info || ''}`;
const fullText = (sk) => `${label(sk)} ${sk?.description || ''} ${sk?.range || ''}`;

export function extractDice(text) {
  const m = String(text || '').match(/(\d+\s*[x×]\s*1d\d+|\d+d\d+)(\s*[+-]\s*\d+(?!\s*d))?/i);
  return m ? parseDice(m[0])?.normalized || null : null;
}

export function classifySkill(sk) {
  if (RULES[sk?.id]) return RULES[sk.id].role;
  const damage = String(sk?.damage || '');
  const dice = extractDice(damage);
  const flat = damage.match(/^\+?\s*(\d+)\s*HP/i);

  if (/pulih|sembuh|penyembuh|healing|cure/i.test(label(sk)) && (dice || flat)) return 'heal';
  if (/teleport/i.test(damage)) return 'teleport';
  if (!dice) return 'utility';
  if (/^\s*\+/.test(damage)) return /teman|rekan/i.test(sk?.info || '') ? 'utility' : 'rider';
  return 'attack';
}

/** Baca jangkauan dari teks skill: "Melee", "30/120 ft", "18 m", "6 kotak". */
function parseReach(text) {
  const t = String(text || '');
  const toCells = (n, unit) => Math.max(1, Math.round(/kotak/i.test(unit) ? n : /ft|kaki/i.test(unit) ? n / 5 : n / 1.5));
  const span = t.match(/(\d+)\s*\/\s*(\d+)\s*(ft|kaki|m\b|kotak)/i);
  const one = t.match(/(\d+)\s*(ft|kaki|m\b|kotak)/i);
  const range = span
    ? [toCells(Number(span[1]), span[3]), toCells(Number(span[2]), span[3])]
    : one
      ? [toCells(Number(one[1]), one[2]), toCells(Number(one[1]), one[2])]
      : null;
  const close = /melee|dekat|sentuh/i.test(t);
  return { reach: close || !range ? 1 : 0, ...(range ? { range } : {}) };
}

const TYPE_WORDS = [
  ['api', /\bapi\b|bakar|fire/i], ['dingin', /dingin|\bes\b|beku|cold/i], ['petir', /petir|listrik|lightning/i], ['guntur', /guntur|thunder/i],
  ['cahaya', /cahaya|suci|radiant/i], ['nekrotik', /nekrotik|bayangan gelap|necrotic/i], ['psikis', /psikis|mental|pikiran|psychic/i],
  ['racun', /racun|poison/i], ['asam', /\basam\b|acid/i], ['tusuk', /tusuk|tikam|panah|busur|tombak|belati|rapier/i],
  ['tumpul', /tumpul|pukul|hantam|gada|tinju|tendang/i],
];
const guessType = (sk) => TYPE_WORDS.find(([, re]) => re.test(fullText(sk)))?.[0] || (isMagic(sk) ? 'gaya' : 'tebas');

export function skillRule(sk) {
  const role = classifySkill(sk);
  const own = DAMAGE_TYPES[sk?.dtype] ? { type: sk.dtype } : {};
  const known = RULES[sk?.id];
  if (known) return { cost: 'action', reach: 0, type: 'gaya', ...known, ...own };
  const text = fullText(sk);
  return {
    role,
    cost: /bonus action|aksi bonus/i.test(text) ? 'bonus' : 'action',
    ...parseReach(sk?.range),
    mastery: (text.match(/\b(sap|vex|slow|nick|graze|cleave)\b/i)?.[1] || '').toLowerCase() || null,
    finesse: /finesse|belati|panah|busur|bayangan/i.test(text),
    light: false,
    selfOnly: /diri/i.test(sk?.range || ''),
    autoHit: /pasti kena/i.test(text),
    type: guessType(sk),
    ...own,
  };
}

export const passiveSkill = (char, kind) => (char?.skills || []).find((sk) => RULES[sk.id]?.passive === kind) || null;

/** Serangan yang memakai aksi (bukan pukulan bonus). */
export function attackSkills(char) {
  const list = (char?.skills || []).filter((sk) => classifySkill(sk) === 'attack' && skillRule(sk).cost !== 'bonus');
  if (list.some((sk) => sk.uses !== 0)) return list;
  const mod = statMod(char?.stats?.str);
  return [
    ...list,
    {
      id: 'serangan-dasar',
      name: 'Serangan Dasar',
      category: 'SERANGAN',
      info: 'Pukulan atau tendangan cepat',
      description: '',
      icon: '✕',
      damage: `1d4${mod > 0 ? signed(mod) : ''}`,
      range: 'Dekat',
      uses: -1,
      usesMax: -1,
      accent: 'gold',
    },
  ];
}

export const isMagic = (sk) => {
  const rule = RULES[sk?.id];
  return rule ? rule.stat === 'spell' || Boolean(rule.save) : /sihir|mantra|spell|cantrip/i.test(sk?.category || '');
};

const SPELL_STAT = { bard: 'cha', cleric: 'wis', druid: 'wis', paladin: 'cha', ranger: 'wis', sorcerer: 'cha', warlock: 'cha', wizard: 'int' };

/** Stat sihir kelasnya; tanpa kelas penyihir, pakai yang terbaik dari Pintar, Bijak, Pesona. */
export function spellStat(char) {
  const s = char?.stats || {};
  return SPELL_STAT[String(char?.className || '').toLowerCase()] || ['int', 'wis', 'cha'].reduce((a, b) => ((s[b] || 0) > (s[a] || 0) ? b : a));
}

/** Modifier stat yang dipakai skill ini untuk menyerang. */
export function attackMod(char, sk) {
  const rule = skillRule(sk);
  const s = char?.stats || {};
  if (rule.stat === 'spell') return statMod(s[spellStat(char)]);
  if (rule.stat === 'fin') return Math.max(statMod(s.str), statMod(s.dex));
  if (rule.stat) return statMod(s[rule.stat]);
  if (isMagic(sk)) return statMod(s[spellStat(char)]);
  return rule.finesse || !rule.reach ? statMod(s.dex) : Math.max(statMod(s.str), statMod(s.dex));
}

export function attackBonus(char, sk) {
  if (!RULES[sk?.id]) {
    const stated = String(sk?.info || '').match(/(?:hit|kena)\s*([+-]\d+)/i);
    if (stated) return parseInt(stated[1], 10);
  }
  return attackMod(char, sk) + proficiency(char);
}

/** Target dadu bertahan musuh terhadap skill pemain: 8 + mahir + stat. */
export function skillDc(char, sk) {
  const { dcStat } = skillRule(sk);
  return 8 + proficiency(char) + statMod(char?.stats?.[dcStat || spellStat(char)]);
}

/** Kecepatan dalam kotak: "35 ft" -> 7, "9 m" -> 6. */
export function speedCells(char) {
  const m = String(char?.speed || '').match(/(\d+(?:[.,]\d+)?)\s*(ft|kaki|feet|m\b|kotak)?/i);
  if (!m) return 6;
  const n = Number(m[1].replace(',', '.'));
  const cells = /kotak/i.test(m[2] || '') ? n : /^m$/i.test(m[2] || '') ? n / 1.5 : n / 5;
  return Math.max(1, Math.min(16, Math.round(cells)));
}

/** Rogue level 2 ke atas boleh Lari / Mundur Aman / Sembunyi sebagai aksi bonus. */
export const hasCunningAction = (char) => /rogue/i.test(char?.className || '') && Number(char?.level) >= 2;

export function healNotation(sk) {
  const dice = extractDice(sk?.damage);
  if (dice && !/[+-]\d+$/.test(dice)) {
    // sebagian skill menulis bonus tetapnya hanya di kolom info ("Pulihkan 1d10+3 HP")
    return extractDice(sk?.info) || dice;
  }
  return dice;
}

/** Hanya dadunya, tanpa bonus tetap: "1d6+3" -> "1d6". */
export function bareDice(notation) {
  const parsed = parseDice(extractDice(notation) || notation);
  return parsed ? formatDice(parsed.terms, 0) : '1d4';
}

/** Item yang memulihkan HP: notasi dadu, atau 'full' untuk pulih penuh. */
export function itemHeal(item) {
  const effect = String(item?.effect || '');
  if (/memulihkan hp penuh/i.test(effect)) return 'full';
  const m = effect.match(/memulihkan\s+(\d+d\d+)\s*(\+\s*\d+)?\s*HP/i);
  return m ? parseDice(`${m[1]}${m[2] || ''}`)?.normalized || null : null;
}

/** Item yang memberi HP sementara, misalnya "Memberi 5 HP sementara". */
export function itemTempHp(item) {
  const m = String(item?.effect || '').match(/(\d+)\s*HP sementara/i);
  return m ? Number(m[1]) : 0;
}

export const itemIsBonus = (item, char = null) =>
  /aksi bonus/i.test(item?.effect || '') || (char?.skills || []).some((sk) => RULES[sk.id]?.passive === 'fasthands');
/** Serangan Ekstra (Lv 5 kelas petarung): satu aksi Serang = dua serangan. */
export const hasExtraAttack = (char) => (char?.traits || []).some((t) => t.id === 'serangan-ekstra');

/** Kurangi jatah skill; skill sepool (slot mantra) berkurang bersama. */
export function spendSkill(skills, skillId, amount = 1) {
  const pool = RULES[skillId]?.pool;
  return (skills || []).map((sk) =>
    sk.uses > 0 && (sk.id === skillId || (pool && RULES[sk.id]?.pool === pool)) ? { ...sk, uses: Math.max(0, sk.uses - amount) } : sk
  );
}

/** Memulai permusuhan bila dipakai ke monster. */
export const isHostileSkill = (sk) => ['attack', 'rider', 'save', 'mark'].includes(classifySkill(sk));

/** Jatah skill setelah istirahat: panjang memulihkan semuanya, singkat hanya yang aturannya menyebut begitu. */
export const restSkills = (skills, isLong) =>
  (skills || []).map((sk) => {
    const max = Number(sk.usesMax);
    if (!(max > 0)) return sk;
    return { ...sk, uses: isLong ? max : Math.min(max, Number(sk.uses) + (RULES[sk.id]?.short || 0)) };
  });

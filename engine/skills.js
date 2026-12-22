import { parseDice, signed, statMod } from './notation.js';

// Klasifikasi skill & item, dipakai bersama oleh server dan tampilan pemain

/**
 * Aturan pasti untuk skill bawaan. Kuncinya id skill, jadi nama tampilannya bebas diganti.
 *   reach  = jangkauan jarak dekat (kotak) · range = [normal, maksimal] jarak jauh (kotak)
 *   cost   = 'action' | 'bonus'
 */
const RULES = {
  'longsword-sap': { role: 'attack', reach: 1, hit: 5, mastery: 'sap' },
  'javelin-slow': { role: 'attack', reach: 1, range: [6, 24], hit: 5, mastery: 'slow' },
  'api-penyembuh-infernal': { role: 'heal', reach: 1, cost: 'action' },
  'divine-smite': { role: 'rider', cost: 'bonus', meleeOnly: true },
  'clouds-jaunt': { role: 'teleport', cost: 'bonus', range: [6, 6] },
  'lay-on-hands': { role: 'heal', reach: 1, cost: 'bonus' },
  'savage-attacker': { role: 'passive', passive: 'savage' },
  'shortsword-vex': { role: 'attack', reach: 1, hit: 5, mastery: 'vex', finesse: true, light: true },
  'dagger-nick': { role: 'attack', reach: 1, range: [4, 12], hit: 5, mastery: 'nick', finesse: true, light: true },
  'shortbow-shadow': { role: 'attack', range: [16, 64], hit: 5, finesse: true },
  'sneak-attack': { role: 'passive', passive: 'sneak' },
  prestidigitation: { role: 'utility' },
  'expertise-thieves-cant': { role: 'utility' },
  'fey-ancestry-trance': { role: 'utility' },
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

export function skillRule(sk) {
  const role = classifySkill(sk);
  const known = RULES[sk?.id];
  if (known) return { cost: 'action', reach: 0, ...known };
  const text = fullText(sk);
  return {
    role,
    cost: /bonus action|aksi bonus/i.test(text) ? 'bonus' : 'action',
    ...parseReach(sk?.range),
    mastery: (text.match(/\b(sap|vex|slow|nick)\b/i)?.[1] || '').toLowerCase() || null,
    finesse: /finesse|belati|panah|busur|bayangan/i.test(text),
    light: false,
    selfOnly: /diri/i.test(sk?.range || ''),
    autoHit: /pasti kena/i.test(text),
  };
}

export const passiveSkill = (char, kind) => (char?.skills || []).find((sk) => RULES[sk.id]?.passive === kind) || null;

export function attackSkills(char) {
  const list = (char?.skills || []).filter((sk) => classifySkill(sk) === 'attack');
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

export const isMagic = (sk) => /sihir|mantra|spell|cantrip/i.test(sk?.category || '');

export const proficiency = (char) => 2 + Math.floor((Math.max(1, Number(char?.level) || 1) - 1) / 4);

export function attackBonus(char, sk) {
  const rule = skillRule(sk);
  if (Number.isFinite(rule.hit)) return rule.hit;
  const stated = String(sk?.info || '').match(/(?:hit|kena)\s*([+-]\d+)/i);
  if (stated) return parseInt(stated[1], 10);
  const s = char?.stats || {};
  const mod = isMagic(sk)
    ? Math.max(statMod(s.int), statMod(s.wis), statMod(s.cha))
    : rule.finesse || !rule.reach
      ? statMod(s.dex)
      : Math.max(statMod(s.str), statMod(s.dex));
  return mod + proficiency(char);
}

const SAVE_PROFICIENCY = {
  barbarian: 'str con', bard: 'dex cha', cleric: 'wis cha', druid: 'int wis', fighter: 'str con', monk: 'str dex',
  paladin: 'wis cha', ranger: 'str dex', rogue: 'dex int', sorcerer: 'con cha', warlock: 'wis cha', wizard: 'int wis',
};

export function saveBonus(char, stat) {
  const trained = (SAVE_PROFICIENCY[String(char?.className || '').toLowerCase()] || '').split(' ').includes(stat);
  return statMod(char?.stats?.[stat]) + (trained ? proficiency(char) : 0);
}

/** Kecepatan dalam kotak: "35 ft" -> 7, "9 m" -> 6. */
export function speedCells(char) {
  const m = String(char?.speed || '').match(/(\d+(?:[.,]\d+)?)\s*(ft|kaki|feet|m\b|kotak)?/i);
  if (!m) return 6;
  const n = Number(m[1].replace(',', '.'));
  const cells = /kotak/i.test(m[2] || '') ? n : /^m$/i.test(m[2] || '') ? n / 1.5 : n / 5;
  return Math.max(1, Math.min(16, Math.round(cells)));
}

/** Rogue level 2 ke atas boleh Lari / Mundur Aman sebagai aksi bonus. */
export const hasCunningAction = (char) => /rogue/i.test(char?.className || '') && Number(char?.level) >= 2;

export function healNotation(sk) {
  const dice = extractDice(sk?.damage);
  if (dice && !/[+-]\d+$/.test(dice)) {
    // sebagian skill menulis bonus tetapnya hanya di kolom info ("Pulihkan 1d10+3 HP")
    return extractDice(sk?.info) || dice;
  }
  return dice;
}

/** Item yang memulihkan HP: notasi dadu, atau 'full' untuk pulih penuh. */
export function itemHeal(item) {
  const effect = String(item?.effect || '');
  if (/memulihkan hp penuh/i.test(effect)) return 'full';
  const m = effect.match(/memulihkan\s+(\d+d\d+)\s*(\+\s*\d+)?\s*HP/i);
  return m ? parseDice(`${m[1]}${m[2] || ''}`)?.normalized || null : null;
}

export const itemIsBonus = (item) => /aksi bonus/i.test(item?.effect || '');

import { parseDice, signed, statMod } from './notation.js';

// Klasifikasi skill & item, dipakai bersama oleh server dan tampilan pemain

export const skillText = (sk) =>
  `${sk?.name || ''} ${sk?.category || ''} ${sk?.info || ''} ${sk?.description || ''} ${sk?.range || ''}`;

export function extractDice(text) {
  const m = String(text || '').match(/(\d+\s*[x×]\s*1d\d+|\d+d\d+)(\s*[+-]\s*\d+(?!\s*d))?/i);
  return m ? parseDice(m[0])?.normalized || null : null;
}

export function classifySkill(sk) {
  const damage = String(sk?.damage || '');
  const label = `${sk?.name || ''} ${sk?.category || ''} ${sk?.info || ''}`;
  const dice = extractDice(damage);
  const flat = damage.match(/^\+?\s*(\d+)\s*HP/i);

  if (/pulih|sembuh|penyembuh|healing|cure/i.test(label) && (dice || flat)) return 'heal';
  if (!dice) return 'utility';
  if (/^\s*\+/.test(damage)) return /teman|rekan/i.test(sk?.info || '') ? 'utility' : 'rider';
  return 'attack';
}

export const isSneakAttack = (sk) => /sneak attack/i.test(sk?.name || '');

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
      range: 'Melee',
      uses: -1,
      usesMax: -1,
      accent: 'gold',
    },
  ];
}

export const isRanged = (sk) => /jauh|busur|bow|panah|\d+\s*(ft|m)\b/i.test(`${sk.range} ${sk.name}`) && !/melee|dekat/i.test(sk.range || '');
export const isMelee = (sk) => /melee|dekat|sentuh/i.test(sk.range || '');
export const isMagic = (sk) => /sihir|mantra|spell|cantrip/i.test(sk.category || '');

export function attackBonus(char, sk) {
  const stated = String(sk?.info || '').match(/hit\s*([+-]?\d+)/i);
  if (stated) return parseInt(stated[1], 10);
  const s = char?.stats || {};
  const mod = isMagic(sk)
    ? Math.max(statMod(s.int), statMod(s.wis), statMod(s.cha))
    : isRanged(sk) || /finesse|bayangan/i.test(skillText(sk))
      ? statMod(s.dex)
      : Math.max(statMod(s.str), statMod(s.dex));
  return mod + 2 + Math.floor((Math.max(1, Number(char?.level) || 1) - 1) / 4);
}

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

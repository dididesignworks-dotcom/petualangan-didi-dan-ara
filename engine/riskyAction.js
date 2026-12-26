/**
 * Pengaman dadu: mengenali aksi pemain yang menurut aturan wajib diuji,
 * supaya permintaan dadu tetap muncul walaupun GM lupa memintanya.
 * Sengaja sempit: berjalan, mengobrol, dan melihat-lihat tidak pernah tertangkap.
 */

import { ALL_SLOTS, parseSlot } from './slots.js';

const SNEAK = /\b(?:meng?endap\S*|endap-endap|menyelinap|nyelinap|berjingkat\S*|diam[- ]diam|tanpa (?:suara|ketahuan|terdengar|disadari|sepengetahuan)|(?:jangan|agar tidak|supaya tidak|biar (?:ga|gak|nggak|tidak)) (?:sampai )?ketahuan)\b/i;
const STEAL = /\b(?:men?copet|nyopet|mencuri(?!ga)|curi|nyolong|merogoh|menyelipkan)\b/i;
const TAKE = /\b(?:ambil|mengambil|ngambil|bawa|membawa|comot|nyomot|meraih|menyambar)\b/i;
const DISTRACT = /\b(?:(?:meng)?alihkan|pengalih\S*|mengecoh|(?:menarik|memancing|menyita) perhatian)\b/i;

const RULES = [
  { pattern: STEAL, check: 'Lincah (Tangan Ringan)', purpose: 'mengambil barang tanpa ketahuan' },
  { pattern: /\b(?:mem)?bobol\b|\b(?:men)?congkel\b|\bmembuka (?:paksa )?(?:gembok|kunci|(?:laci|peti|pintu|kotak) (?:yang )?terkunci)\b/i, check: 'Lincah (Membobol gembok)', purpose: 'membuka kunci dengan hati-hati' },
  { pattern: TAKE, needsDistraction: true, check: 'Lincah (Tangan Ringan)', purpose: 'mengambil barang saat perhatian teralihkan' },
  { pattern: SNEAK, check: 'Lincah (Menyelinap)', purpose: 'bergerak diam-diam tanpa ketahuan' },
  { pattern: /\b(?:menilai|menebak|membaca|memastikan|mengecek|cek|curiga|apakah|selidiki)\b[^.!?\n]{0,60}\b(?:bohong|berbohong|jujur|niat\w*)\b/i, check: 'Bijak (Membaca Niat)', purpose: 'menilai kejujuran lawan bicara' },
  { pattern: /\b(?:berbohong|menipu|membohongi|menyamar|berpura-pura|pura-pura)\b/i, check: 'Pesona (Menipu)', purpose: 'meyakinkan lawan bicara dengan tipuan' },
  { pattern: /\b(?:mengancam|menggertak|mengintimidasi|menakut-nakuti)\b/i, check: 'Pesona (Intimidasi)', purpose: 'menggertak lawan bicara' },
  { pattern: /\b(?:membujuk|menawar|menego|bernegosiasi|merayu)\b/i, check: 'Pesona (Persuasi)', purpose: 'membujuk lawan bicara' },
  { pattern: /\b(?:menggeledah|mencari (?:petunjuk|jejak|jebakan|pintu rahasia|ruang rahasia|barang tersembunyi))\b/i, check: 'Pintar (Investigasi)', purpose: 'mencari hal yang tersembunyi' },
  { pattern: /\b(?:memanjat|melompati|mendobrak [^.!?\n]{0,30}terkunci)\b/i, check: 'Kuat (Atletik)', purpose: 'mengandalkan tenaga untuk melewati rintangan' },
];

const FIGHT = /\b(?:menyerang|serang|menebas|menembak|memanah|menikam)\b/i;
const NEGATED = /\b(?:tidak|tak|nggak|gak|ga|jangan|tanpa|bukan|batal)(?: \S+)?\s*$/i;
const SELF = 'aku|saya|gue|gw|gua';

/** Ucapan dalam tanda kutip adalah dialog, bukan aksi. */
const withoutSpeech = (text) => String(text || '').replace(/["“”][^"“”]*["“”]/g, ' ');

function namesOf(slot, chars) {
  const own = chars.find((c) => c.slot === slot)?.name;
  // Panggilan lama hanya berlaku bila tidak ada pahlawan lain yang memang bernama begitu
  const nick = ({ K1: ['didi'], K2: ['ara'] }[slot] || []).filter(
    (n) => !chars.some((c) => c.slot !== slot && String(c.name || '').toLowerCase().includes(n))
  );
  return [...nick, ...(own ? [own.toLowerCase()] : [])];
}

/** Pelaku = nama atau "aku" terakhir sebelum kata aksinya; bila tidak ada, pengirim pesannya. */
function actorBefore(text, index, sender, chars) {
  const before = text.slice(0, index).toLowerCase();
  let best = { at: -1, slot: sender };
  const mark = (at, slot) => {
    if (at > best.at) best = { at, slot };
  };
  for (const slot of ALL_SLOTS) for (const name of namesOf(slot, chars)) mark(lastWord(before, name), slot);
  for (const word of SELF.split('|')) mark(lastWord(before, word), sender);
  return best.slot;
}

function lastWord(text, word) {
  for (let at = text.lastIndexOf(word); at >= 0; at = at > 0 ? text.lastIndexOf(word, at - 1) : -1) {
    if (!/[a-z0-9]/.test(text[at - 1] || ' ') && !/[a-z0-9]/.test(text[at + word.length] || ' ')) return at;
  }
  return -1;
}

/**
 * @param turns [{ sender: 'K1'|'K2', text }]
 * @returns uji yang wajib diminta, atau null bila giliran ini tidak butuh dadu
 */
export function findRiskyAction(turns, chars = []) {
  const said = (turns || []).map((t) => ({ sender: parseSlot(t.sender), text: withoutSpeech(t.text) }));
  if (said.some((t) => FIGHT.test(t.text))) return null;
  const distractors = said.flatMap((t) => {
    const hit = DISTRACT.exec(t.text);
    return hit ? [actorBefore(t.text, hit.index, t.sender, chars)] : [];
  });
  for (const rule of RULES) {
    if (rule.needsDistraction && distractors.length === 0) continue;
    for (const t of said) {
      const hit = rule.pattern.exec(t.text);
      if (!hit || NEGATED.test(t.text.slice(0, hit.index))) continue;
      const slot = actorBefore(t.text, hit.index, t.sender, chars);
      return { slot, check: rule.check, purpose: rule.purpose, mode: distractors.some((d) => d !== slot) ? 'adv' : 'normal' };
    }
  }
  return null;
}

/** GM menceritakan aksi diam-diam pemain sebagai keberhasilan tanpa dadu. */
export function narratedRisk(gmText, chars = []) {
  const sentences = withoutSpeech(gmText).replace(/\[[^\]]*\]/g, ' ').split(/(?<=[.!?])\s+|\n+/);
  for (const sentence of sentences) {
    const hit = [STEAL, SNEAK].map((p) => p.exec(sentence)).find(Boolean);
    if (!hit || NEGATED.test(sentence.slice(0, hit.index))) continue;
    const before = sentence.slice(0, hit.index).toLowerCase();
    const seen = ALL_SLOTS
      .map((slot) => ({ slot, at: Math.max(...namesOf(slot, chars).map((n) => lastWord(before, n))) }))
      .filter((s) => s.at >= 0)
      .sort((a, b) => b.at - a.at)[0];
    if (!seen) continue;
    const rule = STEAL.test(sentence) ? RULES[0] : RULES.find((r) => r.pattern === SNEAK);
    return { slot: seen.slot, check: rule.check, purpose: rule.purpose, mode: 'normal' };
  }
  return null;
}

export const riskyTag = (risk) =>
  `[MINTA_ROLL: ${risk.slot} | ${risk.check} | 1d20 | 10 | ${risk.mode} | ${risk.purpose}]`;

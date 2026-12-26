import { parseDice, signed } from './notation.js';
import { checkBonus, matchCheck, snapDcOr } from './rules.js';

function parseMode(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (/^(adv|advantage)$/.test(v)) return 'adv';
  if (/^(dis|disadvantage)$/.test(v)) return 'dis';
  if (/^(normal|-)?$/.test(v)) return 'normal';
  return null;
}

function resolveSlot(raw, chars) {
  const v = String(raw || '').trim().toLowerCase();
  if (/^k1\b/.test(v)) return 'K1';
  if (/^k2\b/.test(v)) return 'K2';
  if (/^k3\b/.test(v)) return 'K3';
  const byName = chars.find((c) => c.name && v && c.name.toLowerCase().includes(v));
  if (byName) return byName.slot;
  if (v === 'didi') return 'K1';
  if (v === 'ara') return 'K2';
  return null;
}

export const describeDice = (notation) => {
  const parsed = parseDice(notation);
  if (!parsed) return 'D20';
  return parsed.terms.map((t) => (t.count > 1 ? `${t.count}D${t.sides}` : `D${t.sides}`)).join(' + ');
};

/**
 * Tag yang ditulis tidak sesuai format (misalnya "[MINTA_ROLL: untuk K2 — 10 normal]"):
 * cari pemain, DC, dan mode di mana saja, lalu tebak ujinya dari tag atau aksi pemain.
 */
function looseFields(body, chars, actionText) {
  const text = String(body || '');
  const slotWord = text.match(/\b(K[123])\b/i)?.[1] || chars.map((c) => c.name).find((n) => n && text.toLowerCase().includes(n.toLowerCase()));
  if (!slotWord) return null;
  const rest = text.replace(/\b(K[123])\b/gi, ' ');
  const known = matchCheck(rest) || matchCheck(actionText);
  if (!known) return null;
  const dc = rest.match(/\b(?:dc\s*)?(\d{1,2})\b(?!\s*d\d)/i)?.[1] || '';
  const mode = /\b(adv|advantage)\b/i.test(rest) ? 'adv' : /\b(dis|disadvantage)\b/i.test(rest) ? 'dis' : 'normal';
  const purpose = String(actionText || '').trim().slice(0, 120);
  return [slotWord, known.label, '1d20', dc, mode, purpose];
}

/**
 * Baca tag [MINTA_ROLL: K1|K2 | uji | notasi | dc | mode | tujuan] dari teks GM.
 * Tujuan wajib ikut tersimpan supaya hasil lemparan dinarasikan sesuai aksi asalnya.
 */
export function parseRollRequestTag(gmText, { chars = [], actionText = '', now = Date.now(), defaultDc = 10 } = {}) {
  const tag = String(gmText || '').match(/\[MINTA_ROLL:\s*([^\]]+)\]/i);
  if (!tag) return null;
  let fields = tag[1].split('|').map((f) => f.trim());
  if (!resolveSlot(fields[0], chars) || fields.length < 3) fields = looseFields(tag[1], chars, actionText);
  if (!fields) return null;
  const slot = resolveSlot(fields[0], chars);
  const check = String(fields[1] || '').slice(0, 50);
  if (!slot || !check) return null;

  let mode = parseMode(fields[4]);
  const purpose = (mode === null ? fields.slice(4) : fields.slice(5)).join(' ').trim().slice(0, 160);
  mode = mode || 'normal';

  let parsed = parseDice(fields[2]);
  if (parsed && parsed.terms.length === 1 && parsed.terms[0].sides === 20 && parsed.terms[0].count > 1) {
    // "2d20" berarti Advantage/Disadvantage, bukan menjumlahkan dua dadu
    if (mode === 'normal') mode = 'adv';
    parsed = parseDice(`1d20${parsed.mod ? signed(parsed.mod) : ''}`);
  }
  if (!parsed) parsed = parseDice('1d20');

  const isD20 = parsed.terms[0].sides === 20;
  const char = chars.find((c) => c.slot === slot);
  const known = isD20 ? matchCheck(check) : null;
  // Bonus uji selalu dari lembar karakter; angka tulisan GM tidak dipakai
  if (known && char) {
    const bonus = checkBonus(char, known);
    parsed = parseDice(`1d20${bonus ? signed(bonus) : ''}`);
  }
  const rawDc = parseInt(fields[3], 10);
  const dc = isD20 ? snapDcOr(rawDc, defaultDc) : Number.isFinite(rawDc) ? Math.max(1, Math.min(30, rawDc)) : null;
  const label = known ? known.label : check;

  const goal = purpose || label;
  return {
    id: `req-${now}`,
    kind: 'check',
    player: slot,
    check: label,
    ...(known?.skill ? { skillId: known.skill.id } : {}),
    ...(known ? { stat: known.stat } : {}),
    notation: parsed.normalized,
    dc,
    mode: isD20 ? mode : 'normal',
    purpose: goal,
    action: String(actionText || '').slice(0, 400),
    prompt: `Lempar ${describeDice(parsed.normalized)} untuk ${label}${purpose ? ` — ${purpose}` : ''}.`,
  };
}

/** Baris ajakan lempar dadu di narasi hanya boleh tampil bila tombolnya benar-benar muncul. */
export function stripRollProse(gmText) {
  return String(gmText || '')
    .split('\n')
    .filter((line) => !/🎲/.test(line) && !/^\W*(silakan\s+)?lempar(kan)?\b.*\b\d*d\d+/i.test(line))
    .join('\n');
}

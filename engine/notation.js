/**
 * Baca notasi seperti "1d20+3", "3×1d4", atau "1d8+1d6+3".
 * Mengembalikan null bila tidak ada dadu yang sah di dalamnya.
 */
export function parseDice(raw) {
  const clean = String(raw || '')
    .toLowerCase()
    .replace(/[`*\s]/g, '')
    .replace(/−/g, '-')
    .replace(/(\d+)[x×]1d(\d+)/g, '$1d$2')
    .replace(/^\+/, '');
  if (!/^(\d{0,2}d\d{1,3}|\d{1,3})([+-](\d{0,2}d\d{1,3}|\d{1,3}))*$/.test(clean)) return null;

  const terms = [];
  let mod = 0;
  for (const part of clean.match(/[+-]?[^+-]+/g) || []) {
    const sign = part.startsWith('-') ? -1 : 1;
    const body = part.replace(/^[+-]/, '');
    if (body.includes('d')) {
      if (sign < 0) return null;
      const [count, sides] = body.split('d');
      terms.push({
        count: Math.min(Math.max(parseInt(count || '1', 10), 1), 20),
        sides: Math.min(Math.max(parseInt(sides, 10), 2), 100),
      });
    } else {
      mod += sign * parseInt(body, 10);
    }
  }
  if (terms.length === 0) return null;
  return { terms, mod, normalized: formatDice(terms, mod) };
}

export function formatDice(terms, mod = 0) {
  const merged = [];
  for (const t of terms) {
    const same = merged.find((m) => m.sides === t.sides);
    if (same) same.count += t.count;
    else merged.push({ ...t });
  }
  const dice = merged.map((t) => `${t.count}d${t.sides}`).join('+');
  return mod === 0 ? dice : `${dice}${mod > 0 ? '+' : ''}${mod}`;
}

export const statMod = (score) => Math.floor((Number(score ?? 10) - 10) / 2);

export const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);

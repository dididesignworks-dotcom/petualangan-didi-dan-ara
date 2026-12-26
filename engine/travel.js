// Perpindahan party: membaca ke mana pemain pergi dan tag [LOKASI]/[TITIK] dari GM.
// Dipakai server; tanpa impor Node supaya bisa diuji dan dipakai browser.

const norm = (s) => String(s || '').toLowerCase().trim();
const words = (name) => norm(name).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Tempat harus tepat sesudah kata arah: "menuju hutan", "ke danau", "masuk ke menara", "memasuki Gudang Arang". */
const DIRECTION = '(?:menuju|ke|masuk|memasuki|mendatangi|menyusuri|kembali ke)';
const toward = (place) => new RegExp(`\\b${DIRECTION}\\s+(?:arah\\s+|dalam\\s+|sekitar\\s+|tepi\\s+)?${esc(place)}\\b`);

/**
 * Kalimat yang bukan ajakan pergi: pertanyaan, rencana bersyarat, atau larangan.
 * "apa bahayanya sebelum masuk gudang arang?" tidak memindahkan party.
 */
const NOT_GOING = /\?|\b(?:sebelum|apa|apakah|bagaimana|gimana|kenapa|mengapa|kalau|jika|bila|seandainya|nanti|jangan|tidak|tak|belum|bahaya|ada apa)\b/;

/** Cari lokasi (dan titik) dari nama yang ditulis GM, longgar: "Hutan Kunang - Gerbang Akar" tetap cocok. */
export function findPlace(locName, spotName, locations) {
  const ln = norm(locName);
  const sn = norm(spotName);
  const loc = ln ? locations.find((l) => ln === norm(l.name)) || locations.find((l) => ln.includes(norm(l.name)) || norm(l.name).includes(ln)) : null;
  const spotIn = (l) => (l?.spots || []).find((s) => sn && (norm(s.name) === sn || sn.includes(norm(s.name))));
  if (loc) return { locationId: loc.id, spotName: spotIn(loc)?.name || loc.spots?.[0]?.name || '' };
  // Hanya titik yang ditulis: pindah ke lokasi yang memiliki titik itu
  const owner = sn ? locations.find((l) => spotIn(l)) : null;
  return owner ? { locationId: owner.id, spotName: spotIn(owner).name } : null;
}

/**
 * Tujuan dari kalimat pemain. Nama tempat (lengkap atau satu kata khas yang hanya dimiliki satu tempat)
 * harus tepat sesudah kata arah, di kalimat yang bukan pertanyaan atau syarat.
 * @param locations lokasi yang boleh dikunjungi
 */
export function findTravel(text, locations, current = {}) {
  const sentences = norm(text)
    .split(/(?<=[.!?\n])\s*/)
    .filter((t) => t && !NOT_GOING.test(t));
  if (!sentences.length) return null;
  const pick = (locationId, spotName) =>
    locationId === current.locationId && (!spotName || spotName === current.spotName) ? null : { locationId, spotName };
  const goes = (place) => sentences.some((t) => toward(place).test(t));
  for (const l of locations) for (const s of l.spots || []) if (goes(norm(s.name))) return pick(l.id, s.name);
  for (const l of locations) if (goes(norm(l.name))) return pick(l.id, l.spots?.[0]?.name || '');
  const places = locations.flatMap((l) => [
    ...(l.spots || []).map((s) => ({ l, s, keys: words(s.name) })),
    { l, s: null, keys: words(l.name) },
  ]);
  const count = (w) => places.filter((p) => p.keys.includes(w)).length;
  for (const p of places) {
    if (p.keys.some((w) => count(w) === 1 && goes(w))) return pick(p.l.id, p.s?.name || p.l.spots?.[0]?.name || '');
  }
  return null;
}

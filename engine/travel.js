// Perpindahan party: membaca ke mana pemain pergi dan tag [LOKASI]/[TITIK] dari GM.
// Dipakai server; tanpa impor Node supaya bisa diuji dan dipakai browser.

/** Kata khas tempat harus tepat sesudah kata arah: "menuju hutan", "ke danau", "masuk ke menara". */
const toward = (w) => new RegExp(`\\b(?:menuju|ke|memasuki|mendatangi|menyusuri)\\s+(?:arah\\s+|dalam\\s+|sekitar\\s+|tepi\\s+)?${w}\\b`);
const norm = (s) => String(s || '').toLowerCase().trim();
const words = (name) => norm(name).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);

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
 * Tujuan dari kalimat pemain. Nama lengkap titik/lokasi selalu dihitung; satu kata khas ("hutan", "danau")
 * hanya dihitung tepat sesudah kata arah dan bila kata itu milik satu tempat saja.
 * @param locations lokasi yang boleh dikunjungi
 */
export function findTravel(text, locations, current = {}) {
  const t = norm(text);
  if (!t) return null;
  const pick = (locationId, spotName) =>
    locationId === current.locationId && (!spotName || spotName === current.spotName) ? null : { locationId, spotName };
  for (const l of locations) for (const s of l.spots || []) if (t.includes(norm(s.name))) return pick(l.id, s.name);
  for (const l of locations) if (t.includes(norm(l.name))) return pick(l.id, l.spots?.[0]?.name || '');
  const places = locations.flatMap((l) => [
    ...(l.spots || []).map((s) => ({ l, s, keys: words(s.name) })),
    { l, s: null, keys: words(l.name) },
  ]);
  const count = (w) => places.filter((p) => p.keys.includes(w)).length;
  for (const p of places) {
    if (p.keys.some((w) => count(w) === 1 && toward(w).test(t))) return pick(p.l.id, p.s?.name || p.l.spots?.[0]?.name || '');
  }
  return null;
}

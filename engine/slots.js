// Slot pemain. Room biasa memakai K1 dan K2; demo bisa sampai 3 pemain (K3); room solo hanya K1.

export const ALL_SLOTS = ['K1', 'K2', 'K3'];

/** Ubah masukan apa pun jadi slot yang sah (bawaan K1). */
export function parseSlot(value, fallback = 'K1') {
  const v = String(value || '').toUpperCase();
  return ALL_SLOTS.includes(v) ? v : fallback;
}

/** Slot yang dipakai room ini. */
export function slotsOf(room) {
  if (Array.isArray(room?.slots) && room.slots.length) return room.slots.filter((s) => ALL_SLOTS.includes(s));
  return room?.solo ? ['K1'] : ['K1', 'K2'];
}

/** Slot berikutnya untuk giliran bicara (berputar). */
export function nextSlot(room, slot) {
  const slots = slotsOf(room);
  const i = slots.indexOf(slot);
  return slots[(i + 1) % slots.length] || 'K1';
}

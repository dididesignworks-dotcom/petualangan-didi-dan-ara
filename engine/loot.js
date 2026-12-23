// Barang terbatas: GM hanya boleh memberi barang yang memang ada di lokasi itu, dan barang kunci hanya ada satu.
// Dipakai server sebelum perubahan tas diterapkan, dan oleh GM prompt untuk daftar barang yang tersedia.

import { ownerOf } from './items.js';

const plain = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/\(.*?\)|[×x]\s*\d+/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const isCoin = (name) => /^(ke|kp|koin (emas|perak)|keping (emas|perak)|emas|perak)$/.test(plain(name));
const coinKind = (name) => (/perak|kp/.test(plain(name)) ? 'perak' : 'emas');

/** Barang yang wajar ditumpuk (ramuan, amunisi, makanan, koin). Sisanya dianggap benda tunggal. */
export function isStackable(item) {
  if (!item) return false;
  if (item.unique) return false;
  if (item.stack) return true;
  return /koin|ramuan|jamu|kue|panah|lembing|bom|serbuk|getah|ransum|obat|madu|roti|air |minyak|kain/i.test(`${item.name} `);
}

const same = (item, name) => {
  const a = plain(item.name);
  const b = plain(name);
  return b.length > 2 && (a === b || a.includes(b) || b.includes(a));
};

/** Barang yang bisa ditemukan di lokasi ini dan belum diambil. */
export function lootHere(items, locationId) {
  return (items || []).filter((it) => ownerOf(it) === '' && Number(it.qty) > 0 && (!it.foundAt || it.foundAt === locationId));
}

/**
 * Saring perubahan tas dari GM. Pengurangan selalu boleh (dibatasi isi tas oleh applyItemChanges).
 * Penambahan hanya boleh bila:
 *  - barang kampanye yang belum ditemukan, di lokasinya, dan masih ada stoknya;
 *  - koin, maksimal `coinCap` per balasan;
 *  - barang baru buatan GM: satu jenis per balasan, satu buah, dan belum ada barang bernama sama di tas siapa pun.
 * Barang tunggal yang sudah dimiliki siapa pun tidak bisa didapat lagi.
 */
export function vetItemChanges(items, changes, { locationId = '', coinCap = { emas: 5, perak: 30 }, strict = true } = {}) {
  const allowed = [];
  const refused = [];
  const coins = { emas: 0, perak: 0 };
  let invented = 0;
  for (const c of changes || []) {
    if (c.qty <= 0) {
      allowed.push(c);
      continue;
    }
    if (isCoin(c.name)) {
      const kind = coinKind(c.name);
      const room = Math.max(0, coinCap[kind] - coins[kind]);
      const qty = Math.min(c.qty, room);
      coins[kind] += qty;
      if (qty > 0) allowed.push({ ...c, qty });
      if (qty < c.qty) refused.push({ ...c, why: `Koin dari satu kejadian dibatasi ${coinCap[kind]} Koin ${kind === 'emas' ? 'Emas' : 'Perak'}.` });
      continue;
    }
    const matches = (items || []).filter((it) => same(it, c.name));
    const hidden = matches.find((it) => ownerOf(it) === '' && Number(it.qty) > 0 && (!it.foundAt || it.foundAt === locationId));
    if (hidden) {
      allowed.push({ ...c, name: hidden.name, fromId: hidden.id, qty: Math.min(c.qty, Number(hidden.qty) || 1) });
      continue;
    }
    const owned = matches.find((it) => ownerOf(it) !== '' && Number(it.qty) > 0);
    const elsewhere = matches.find((it) => ownerOf(it) === '' && Number(it.qty) > 0);
    if (owned && !isStackable(owned)) {
      refused.push({ ...c, name: owned.name, why: `${owned.name} hanya ada satu dan sudah dibawa.` });
    } else if (elsewhere && strict) {
      refused.push({ ...c, name: elsewhere.name, why: `${elsewhere.name} tidak ada di sini.` });
    } else if (owned && strict) {
      refused.push({ ...c, name: owned.name, why: `Stok ${owned.name} di sini sudah habis.` });
    } else if (owned) {
      allowed.push({ ...c, name: owned.name });
    } else if (invented < 1) {
      invented += 1;
      allowed.push({ ...c, qty: 1 });
    } else {
      refused.push({ ...c, why: 'Satu kejadian hanya memberi satu barang baru.' });
    }
  }
  return { allowed, refused };
}

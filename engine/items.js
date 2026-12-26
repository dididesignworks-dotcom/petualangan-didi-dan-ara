// Tas tiap karakter. `equippedBy` adalah pemilik item: 'K1', 'K2', atau '' bila belum ditemukan.

import { ALL_SLOTS } from './slots.js';

const SLOTS = ALL_SLOTS;

/** Id dasar tumpukan: "koin-emas~K2" berasal dari "koin-emas". */
const baseId = (id) => String(id || '').split('~')[0];
const plainName = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/\(.*?\)|[×x]\s*\d+/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const COIN_WORDS = [
  ['koin emas', /^(ke|koin emas|keping emas|emas)$/],
  ['koin perak', /^(kp|koin perak|keping perak|perak)$/],
];
const canonical = (name) => {
  const plain = plainName(name);
  return COIN_WORDS.find(([, re]) => re.test(plain))?.[0] || plain;
};

export const ownerOf = (item) => (SLOTS.includes(item?.equippedBy) ? item.equippedBy : '');
/** Isi tas satu karakter; item yang belum ditemukan tidak pernah ikut. */
export const bagOf = (items, slot) => (items || []).filter((it) => ownerOf(it) === slot && Number(it.qty) > 0);

const sameThing = (item, name) => {
  const want = canonical(name);
  const have = canonical(item.name);
  return want.length > 2 && (have === want || have.includes(want) || want.includes(have));
};

function findItem(items, name, slot) {
  const matches = items.filter((it) => sameThing(it, name));
  // Nama yang persis sama didahulukan, lalu milik sendiri, lalu yang belum ditemukan
  const score = (it) => (canonical(it.name) === canonical(name) ? 4 : 0) + (ownerOf(it) === slot ? 2 : ownerOf(it) === '' ? 1 : 0);
  return matches.sort((a, b) => score(b) - score(a))[0] || null;
}

const guessIcon = (name) => {
  const rules = [
    ['potion', /ramuan|minum|teh|obat|botol/i], ['bow', /busur|panah/i], ['sword', /pedang|belati|pisau|kapak|tombak/i],
    ['shield', /perisai|zirah|helm|jubah/i], ['staff', /tongkat/i], ['ring', /cincin|koin|kunci|jimat|kalung/i],
  ];
  return rules.find(([, re]) => re.test(name))?.[0] || 'relic';
};

function newItem(items, slot, name, qty) {
  const slug = plainName(name).replace(/ /g, '-').slice(0, 40) || 'benda';
  let id = `temuan-${slug}`;
  for (let i = 2; items.some((it) => it.id === id); i++) id = `temuan-${slug}-${i}`;
  return {
    id, name, shortName: name.slice(0, 22), latinName: '', category: 'BARANG TEMUAN', equippedBy: slot, rarity: 'biasa', stars: 1, qty,
    icon: guessIcon(name), imageAssetId: '', lore: 'Ditemukan selama petualangan kalian.',
    stats: {
      damage: '-', damageShort: '-', damageBar: 0, attackBonus: '-', attackDelta: '', attackBar: 0,
      range: '-', rangeShort: '-', rangeBar: 0, properties: 'Barang temuan',
    },
    effect: 'Kegunaannya ditentukan cerita. Tanyakan ke GM atau coba pakai.', effectShort: 'Barang temuan',
  };
}

/** Tambah item ke tas. Item kampanye yang belum ditemukan langsung berpindah lengkap dengan gambarnya. */
export function gainItem(items, slot, name, qty = 1, fromId = '') {
  const clean = String(name || '').trim().slice(0, 48);
  const count = Math.max(1, Math.min(999, Math.round(qty)));
  if (!clean) return { items, change: null };
  // fromId: stok tertentu yang sudah dipilih aturan barang terbatas (engine/loot.js)
  const found = (fromId && items.find((it) => it.id === fromId && ownerOf(it) === '')) || findItem(items, clean, slot);
  const change = { slot, name: found?.name || clean, qty: count };
  if (!found) return { items: [...items, newItem(items, slot, clean, count)], change };
  if (ownerOf(found) === '') {
    const stock = Number(found.qty) || 1;
    // Stok lokasi berkurang; sisanya tetap menunggu ditemukan
    if (found.stack && count < stock) {
      const rest = items.map((it) => (it === found ? { ...it, qty: stock - count } : it));
      return { items: addStack(rest, found, slot, count), change };
    }
    const take = found.stack ? Math.min(count, stock) : count;
    return { items: items.map((it) => (it === found ? { ...it, equippedBy: slot, qty: take } : it)), change: { ...change, qty: take } };
  }
  return { items: addStack(items, found, slot, count), change };
}

function addStack(items, source, slot, qty) {
  const own = items.find((it) => baseId(it.id) === baseId(source.id) && ownerOf(it) === slot);
  if (own) return items.map((it) => (it === own ? { ...it, qty: Number(it.qty) + qty } : it));
  return [...items, { ...source, id: `${baseId(source.id)}~${slot}`, equippedBy: slot, qty }];
}

/** Kurangi item dari tas; tidak pernah lebih dari yang dimiliki. */
export function loseItem(items, slot, name, qty = 1) {
  const own = findItem(bagOf(items, slot), name, slot);
  if (!own) return { items, change: null };
  const count = Math.min(Number(own.qty), Math.max(1, Math.round(qty)));
  return { items: takeFrom(items, own, count), change: { slot, name: own.name, qty: -count } };
}

const takeFrom = (items, item, count) =>
  items.map((it) => (it === item ? { ...it, qty: Number(it.qty) - count } : it)).filter((it) => it.id !== item.id || Number(it.qty) > 0);

/** Beri item dari satu karakter ke rekannya. Melempar Error bila tidak mungkin. */
export function giveItem(items, from, itemId, qty = 1, toSlot = '') {
  const item = (items || []).find((it) => it.id === itemId);
  if (!item || ownerOf(item) !== from) throw new Error('Item itu tidak ada di tasmu.');
  const to = SLOTS.includes(toSlot) && toSlot !== from ? toSlot : from === 'K1' ? 'K2' : 'K1';
  const count = Math.max(1, Math.min(Number(item.qty) || 1, Math.round(qty) || 1));
  const whole = count >= Number(item.qty);
  const other = items.find((it) => it !== item && baseId(it.id) === baseId(item.id) && ownerOf(it) === to);
  // Seluruh tumpukan pindah apa adanya bila rekan belum punya barang yang sama
  const next = whole && !other ? items.map((it) => (it === item ? { ...it, equippedBy: to } : it)) : addStack(takeFrom(items, item, count), item, to, count);
  return { items: next, name: item.name, qty: count, to };
}

const resolveSlot = (raw, fallback) => {
  const v = String(raw || '').trim().toLowerCase();
  if (/^k1\b|^didi$/.test(v)) return 'K1';
  if (/^k2\b|^ara$/.test(v)) return 'K2';
  if (/^k3\b/.test(v)) return 'K3';
  return fallback;
};

/**
 * Baca perubahan tas dari balasan GM:
 *   [ITEM: K2 | +1 Ramuan Teh Melati]  [ITEM: K1 | -2 Koin Emas]
 * Bila GM lupa memakai tag, baris "📦 Perubahan: +1 X, -1 KE" dibaca sebagai cadangan.
 */
export function parseItemChanges(gmText, fallbackSlot = 'K1') {
  const text = String(gmText || '');
  const found = [];
  const push = (slot, chunk) => {
    const m = String(chunk).replace(/[*_`]/g, '').match(/([+\-−])\s*(\d+)\s*[x×]?\s*([^,;+\n]+)/);
    if (!m) return;
    const name = m[3].replace(/\([^)]*\)/g, '').replace(/[.\s]+$/, '').trim();
    if (!name || /^(hp|xp|exp)\b/i.test(name)) return;
    found.push({ slot, name, qty: (m[1] === '+' ? 1 : -1) * Number(m[2]) });
  };
  for (const m of text.matchAll(/\[ITEM:\s*([^|\]]+)\|\s*([^\]\n]+)\]/gi)) push(resolveSlot(m[1], fallbackSlot), m[2]);
  if (found.length === 0) {
    for (const line of text.split('\n').filter((l) => /📦/.test(l))) {
      for (const chunk of line.replace(/^.*?:/, '').split(/,|;/)) push(/\bara\b|\bk2\b/i.test(chunk) ? 'K2' : /\bdidi\b|\bk1\b/i.test(chunk) ? 'K1' : fallbackSlot, chunk);
    }
  }
  return found.slice(0, 8);
}

/** Terapkan daftar perubahan dan kembalikan yang benar-benar terjadi. */
export function applyItemChanges(items, changes) {
  let next = items || [];
  const applied = [];
  for (const c of changes) {
    const out = c.qty > 0 ? gainItem(next, c.slot, c.name, c.qty, c.fromId) : loseItem(next, c.slot, c.name, -c.qty);
    next = out.items;
    if (out.change) applied.push(out.change);
  }
  return { items: next, applied };
}

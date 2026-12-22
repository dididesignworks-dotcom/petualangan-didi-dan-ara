import type { ItemData, PlayerSlot } from '../src/types';

export function ownerOf(item: ItemData | null | undefined): PlayerSlot | '';
/** Isi tas satu karakter; item yang belum ditemukan tidak ikut. */
export function bagOf(items: ItemData[] | undefined, slot: PlayerSlot): ItemData[];

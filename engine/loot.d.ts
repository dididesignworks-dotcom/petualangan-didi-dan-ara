import type { ItemData } from '../src/types';

export interface ItemChange {
  slot: 'K1' | 'K2';
  name: string;
  qty: number;
  fromId?: string;
}
export function isStackable(item: ItemData | null | undefined): boolean;
export function lootHere(items: ItemData[] | undefined, locationId: string): ItemData[];
export function vetItemChanges(
  items: ItemData[] | undefined,
  changes: ItemChange[],
  opts?: { locationId?: string; coinCap?: { emas: number; perak: number }; strict?: boolean },
): { allowed: ItemChange[]; refused: (ItemChange & { why: string })[] };

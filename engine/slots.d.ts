import type { PlayerSlot } from '../src/types';

export const ALL_SLOTS: PlayerSlot[];
export function parseSlot(value: unknown, fallback?: PlayerSlot): PlayerSlot;
export function slotsOf(room: { slots?: string[]; solo?: boolean } | null | undefined): PlayerSlot[];
export function nextSlot(room: { slots?: string[]; solo?: boolean } | null | undefined, slot: PlayerSlot): PlayerSlot;

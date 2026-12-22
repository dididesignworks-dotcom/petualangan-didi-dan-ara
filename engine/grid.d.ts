import type { CombatFoe, CombatState, GridCell } from '../src/types';

export const GRID_COLS: number;
export const GRID_ROWS: number;
export interface ReachCell extends GridCell {
  cost: number;
}
export type Reach = Map<number, ReachCell & { prev: unknown }>;
export function cellName(cell: GridCell): string;
export function distance(a: GridCell, b: GridCell): number;
export function hasSight(locationId: string, a: GridCell, b: GridCell): boolean;
export function moveOptions(combat: CombatState, key: string, maxCost: number): { reach: Reach; cells: ReachCell[] };
export function teleportCells(combat: CombatState, key: string, limit?: number): ReachCell[];
export function pathTo(reach: Reach, cell: GridCell): GridCell[];
export function provokedBy(combat: CombatState, path: GridCell[]): { foe: CombatFoe; step: number }[];
export function rangeCheck(
  combat: CombatState,
  fromKey: string,
  toKey: string,
  rule: { reach?: number; range?: [number, number] }
): { ok: boolean; dist: number; long: boolean; melee: boolean; reason: '' | 'jauh' | 'terhalang' };

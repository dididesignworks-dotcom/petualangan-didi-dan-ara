import type { CharacterData } from '../src/types';

export const MAX_LEVEL: number;
export const XP_FOR_LEVEL: Record<number, number>;
export function MONSTER_XP_FALLBACK(monster: { hpMax?: number }): number;
export function levelForXp(xp: number): number;
export function pendingLevel(char: Partial<CharacterData>): number;
export function xpProgress(char: Partial<CharacterData>): { xp: number; from: number; to: number | null; pct: number };
export interface LevelChoice {
  id: string;
  title: string;
  desc: string;
  needs?: 'stat1' | 'stat2' | 'prof' | 'expertise';
}
export const STAT_LABEL: Record<string, string>;
export function levelChoices(char: Partial<CharacterData>, to: number): LevelChoice[];
export function levelUpPlan(char: Partial<CharacterData>): null | {
  to: number;
  auto: string[];
  choices: LevelChoice[];
  profOptions: { id: string; name: string }[];
  expertiseOptions: { id: string; name: string }[];
};
export function applyLevelUp(char: CharacterData, pick: { choiceId: string; stats?: string[]; skillId?: string }): { char: CharacterData; level: number; gained: string[]; choice: string };
export function addXp(char: CharacterData, amount: number): { char: CharacterData; ready: number };
export class LevelError extends Error {}

import type { CharacterData, StatBlock } from '../src/types';

export interface SkillInfo {
  id: string;
  name: string;
  stat: keyof StatBlock;
  desc: string;
}
export const STAT_NAME: Record<keyof StatBlock, string>;
export const SKILLS: SkillInfo[];
export const DAMAGE_TYPES: Record<string, string>;
export const CONDITIONS: Record<string, { name: string; desc: string }>;
export const GLOSSARY: [string, string][];
export const DC_LADDER: { dc: number; name: string }[];
export function skillById(id: string): SkillInfo | null;
export function dcName(dc: number): string;
export function skillRank(char: CharacterData, skillId: string): 0 | 1 | 2;
export function checkBonus(char: CharacterData, check: { skill?: SkillInfo | null; stat: keyof StatBlock }): number;
export function passivePerception(char: CharacterData): number;
export function saveBonus(char: CharacterData, stat: keyof StatBlock): number;
export function saveProfs(char: CharacterData): string[];
export function hasTrait(char: CharacterData, id: string): boolean;

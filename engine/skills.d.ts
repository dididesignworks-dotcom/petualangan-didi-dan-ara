import type { CharacterData, CharacterSkill, ItemData } from '../src/types';

export interface SkillRule {
  role: 'attack' | 'heal' | 'rider' | 'teleport' | 'passive' | 'utility';
  cost: 'action' | 'bonus';
  reach: number;
  range?: [number, number];
  mastery?: string | null;
  selfOnly?: boolean;
}

export function classifySkill(skill: CharacterSkill): SkillRule['role'];
export function skillRule(skill: CharacterSkill): SkillRule;
export function attackSkills(char: CharacterData): CharacterSkill[];
export function attackBonus(char: CharacterData, skill: CharacterSkill): number;
export function healNotation(skill: CharacterSkill): string | null;
export function itemHeal(item: ItemData): string | null;
export function itemIsBonus(item: ItemData): boolean;
export function hasCunningAction(char: CharacterData): boolean;

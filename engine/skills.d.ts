import type { CharacterData, CharacterSkill, ItemData, StatBlock } from '../src/types';

export type SkillRole =
  | 'attack' | 'save' | 'heal' | 'rider' | 'teleport' | 'passive' | 'utility'
  | 'rage' | 'mark' | 'inspire' | 'innate' | 'ward' | 'adrenaline' | 'surge';

export interface SkillRule {
  role: SkillRole;
  cost: 'action' | 'bonus' | 'free';
  reach: number;
  range?: [number, number];
  type: string;
  mastery?: string | null;
  selfOnly?: boolean;
  save?: keyof StatBlock;
  area?: boolean;
  half?: boolean;
  autoHit?: boolean;
}

export function classifySkill(skill: CharacterSkill): SkillRole;
export function skillRule(skill: CharacterSkill): SkillRule;
export function attackSkills(char: CharacterData): CharacterSkill[];
export function attackBonus(char: CharacterData, skill: CharacterSkill): number;
export function skillDc(char: CharacterData, skill: CharacterSkill): number;
export function healNotation(skill: CharacterSkill): string | null;
export function itemHeal(item: ItemData): string | null;
export function itemTempHp(item: ItemData): number;
export function itemIsBonus(item: ItemData, char?: CharacterData | null): boolean;
export function hasExtraAttack(char: CharacterData | null | undefined): boolean;
export function hasCunningAction(char: CharacterData): boolean;
export function isHostileSkill(skill: CharacterSkill): boolean;

import type { CharacterData, CharacterSkill, ItemData } from '../src/types';

export function classifySkill(skill: CharacterSkill): 'attack' | 'heal' | 'rider' | 'utility';
export function attackSkills(char: CharacterData): CharacterSkill[];
export function attackBonus(char: CharacterData, skill: CharacterSkill): number;
export function healNotation(skill: CharacterSkill): string | null;
export function itemHeal(item: ItemData): string | null;
